// MOSS 声线 · 软件后台页（清单 [page] dir = "page"）
//
// 网页界面把这一页放进框里，第一次载入完交一条 MessagePort：`{miyu: 'port'}`。
// 之后照 JSON-RPC 2.0 说话：`call` 转成 package.call（models.status / models.download），
// `settings.get` / `settings.set` 读写本包的设置项，`context` 给包名、语言和网页现在的颜色。
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const ui = { state: $('state'), path: $('path'), status: $('status'), meta: $('meta'), note: $('note'),
    download: $('download'), refresh: $('refresh'), device: $('device'), pathInput: $('pathInput'),
    remove: $('remove') };

  let port = null;
  let seq = 0;
  let pkg = 'moss-bundle';
  const waiting = new Map();
  let timer = 0;

  const mb = (n) => (!n ? '0 MB' : n >= 1073741824 ? `${(n / 1073741824).toFixed(2)} GB` : `${Math.round(n / 1048576)} MB`);

  function ask(method, params) {
    return new Promise((resolve, reject) => {
      if (!port) return reject(new Error('没有通道'));
      const id = ++seq;
      waiting.set(id, { resolve, reject });
      port.postMessage({ jsonrpc: '2.0', id, method, params });
    });
  }

  const call = (method, params) => ask('call', { method, ...(params ? { params } : {}) });

  function onMessage(event) {
    const msg = event.data;
    if (!msg || msg.jsonrpc !== '2.0' || msg.id == null) return;
    const slot = waiting.get(msg.id);
    if (!slot) return;
    waiting.delete(msg.id);
    if (msg.error) slot.reject(Object.assign(new Error(msg.error.message || '出错了'), { data: msg.error.data }));
    else slot.resolve(msg.result);
  }

  /** 网页那边的颜色和深浅，直接用在这一页上 */
  function paint(context) {
    if (!context) return;
    if (context.package) pkg = context.package;
    const c = context.colors || {};
    const root = document.documentElement;
    const map = { accent: '--accent', surface: '--surface', surface_2: '--surface-2', text: '--text', text_soft: '--text-soft', line: '--line', danger: '--danger' };
    for (const [name, prop] of Object.entries(map)) if (c[name]) root.style.setProperty(prop, c[name]);
    root.dataset.theme = context.theme === 'light' ? 'light' : 'dark';
    if (context.language) document.documentElement.lang = context.language;
  }

  function show(state, big, meta, note) {
    ui.state.textContent = state;
    ui.state.dataset.tone = state === 'READY' ? 'ok' : state === 'FAILED' ? 'bad' : 'idle';
    ui.status.textContent = big;
    ui.status.dataset.tone = state === 'READY' ? 'ok' : state === 'FAILED' ? 'bad' : 'idle';
    ui.meta.textContent = meta || '';
    ui.note.textContent = note || '';
  }

  /** 画一次；交回「还要接着问吗」 */
  function draw(got) {
    clearTimeout(timer);
    if (!got) {
      show('OFFLINE', '引擎没在跑', '', '到「软件包」里看看这个包是不是开着；开着的话看它的输出。');
      ui.download.disabled = true;
      return false;
    }
    const model = (got.models || [])[0] || {};
    const dl = got.download || {};
    ui.path.textContent = model.path || '—';

    if (dl.running) {
      show('DOWNLOADING', mb(dl.bytes), '正在从镜像下载', '约 152 MB。下完以后第一次朗读会再加载十几秒。');
      ui.download.disabled = true;
      ui.download.textContent = `下载中 ${mb(dl.bytes)}`;
      ui.remove.disabled = true;
      timer = setTimeout(load, 2000);
      return true;
    }

    if (model.ready) {
      show('READY', mb(model.bytes), 'moss.pth · config.json', '「朗读 → 引擎」里选 MOSS 声线就能用。');
      ui.download.disabled = true;
      ui.download.textContent = '模型已就绪';
      ui.remove.disabled = false;
    } else if (dl.error) {
      show('FAILED', '下载失败', '', dl.error);
      ui.download.disabled = false;
      ui.download.textContent = '重试下载';
      ui.remove.disabled = true;
    } else {
      show('INCOMPLETE', '还没有声线模型', model.bytes ? mb(model.bytes) : '缺失', '点下面的按钮从镜像下载，约 152 MB。');
      ui.download.disabled = false;
      ui.download.textContent = '下载声线模型';
      ui.remove.disabled = true;
    }
    return false;
  }

  async function load() {
    try {
      draw(await call('models.status'));
    } catch (err) {
      draw(null);
    }
  }

  async function download() {
    ui.download.disabled = true;
    ui.download.textContent = '准备中…';
    try {
      await call('models.download', { which: 'tts' });
    } catch (err) { /* 下一轮状态会把原因带出来 */ }
    load();
  }

  /** 设置项：这一页自己读写（清单里两项是 hidden，设置页不再单列） */
  async function loadSettings() {
    try {
      const got = await ask('settings.get');
      const values = got?.values || {};
      if (values[`${pkg}.device`]) ui.device.value = values[`${pkg}.device`];
      const dir = values[`${pkg}.tts_model`];
      if (dir && !ui.pathInput.value) ui.pathInput.value = dir;
    } catch (err) { /* 旧核心没有 settings.get 也不影响模型那块 */ }
  }

  async function saveDevice() {
    try {
      await ask('settings.set', { changes: [{ key: `${pkg}.device`, value: ui.device.value }] });
    } catch (err) {
      ui.note.textContent = `设备没存上：${err.message}`;
    }
  }

  ui.download.addEventListener('click', download);

  // 后台页在 sandbox 框里（allow-scripts，没有 allow-modals），window.confirm 会被静默吞掉。
  // 所以确认改成两步点：第一次点按钮变「确认卸载？」，5 秒内再点一次才真删。
  let armed = false;
  let armTimer = 0;

  function disarm() {
    armed = false;
    clearTimeout(armTimer);
    ui.remove.classList.remove('is-armed');
    ui.remove.textContent = '卸载模型';
  }

  async function removeModel() {
    if (!armed) {
      armed = true;
      ui.remove.classList.add('is-armed');
      ui.remove.textContent = '确认卸载？';
      ui.note.textContent = '只删 moss.pth 和 config.json，不动这个包。下次要说得重新下 152 MB。5 秒内再点一次确认。';
      armTimer = setTimeout(disarm, 5000);
      return;
    }
    disarm();
    ui.remove.disabled = true;
    let outcome = null;
    try {
      const got = await call('models.remove');
      outcome = got?.removed ? `已删除，释放 ${mb(got.freed || 0)}` : '没删成：目录里没有找到声线模型。';
    } catch (err) {
      outcome = `卸载失败：${err.message}`;
    }
    load();
    // load() 会重画状态行，画完再把结果写上去，不然会被盖掉
    setTimeout(() => { ui.note.textContent = outcome; }, 60);
  }

  ui.remove.addEventListener('click', removeModel);
  ui.refresh.addEventListener('click', load);
  ui.device.addEventListener('change', saveDevice);

  async function savePath() {
    const value = ui.pathInput.value.trim();
    if (!value) return;
    try {
      await ask('settings.set', { changes: [{ key: `${pkg}.tts_model`, value }] });
      load();
    } catch (err) {
      ui.note.textContent = `目录没存上：${err.message}`;
    }
  }

  ui.pathInput.addEventListener('change', savePath);
  ui.pathInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') savePath(); });

  window.addEventListener('message', (event) => {
    if (port || event.data?.miyu !== 'port' || !event.ports?.[0]) return;
    port = event.ports[0];
    port.onmessage = onMessage;
    port.start?.();
    ask('context').then(paint).catch(() => {});
    loadSettings();
    load();
  });
})();
