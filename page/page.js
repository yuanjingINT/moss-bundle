// MOSS 声线 · 软件后台页（清单 [page] dir = "page"）
//
// 网页界面把这一页放进框里，第一次载入完交一条 MessagePort：`{miyu: 'port'}`。
// 之后照 JSON-RPC 2.0 说话：`call` 转成 package.call（`models.status`、`models.download`），
// `context` 给这个包的名字、语言和网页现在的几个颜色。
(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const rows = $('rows');
  const state = $('state');
  const note = $('note');
  const button = $('download');

  let port = null;
  let seq = 0;
  const waiting = new Map();
  let timer = 0;

  /** 158890005 → 152 MB / 1.47 GB */
  const mb = (n) => (!n ? '0 MB' : n >= 1073741824 ? `${(n / 1073741824).toFixed(2)} GB` : `${Math.round(n / 1048576)} MB`);

  function ask(method, params) {
    return new Promise((resolve, reject) => {
      if (!port) return reject(new Error('没有通道'));
      const id = ++seq;
      waiting.set(id, { resolve, reject });
      port.postMessage({ jsonrpc: '2.0', id, method, params });
    });
  }

  /** 调本包自己登记的方法 */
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

  /** 网页那边的颜色、深浅，直接用在页面上 */
  function paint(context) {
    if (!context) return;
    const c = context.colors || {};
    const root = document.documentElement;
    if (c.accent) root.style.setProperty('--accent', c.accent);
    if (c.surface) root.style.setProperty('--surface', c.surface);
    if (c.surface_2) root.style.setProperty('--surface-2', c.surface_2);
    if (c.text) root.style.setProperty('--text', c.text);
    if (c.text_soft) root.style.setProperty('--text-soft', c.text_soft);
    if (c.line) root.style.setProperty('--line', c.line);
    if (c.danger) root.style.setProperty('--danger', c.danger);
    document.documentElement.dataset.theme = context.theme === 'light' ? 'light' : 'dark';
    if (context.language) document.documentElement.lang = context.language;
  }

  function row(name, value, ok, desc) {
    const item = document.createElement('div');
    item.className = 'row';
    const text = document.createElement('div');
    text.className = 'text';
    const title = document.createElement('div');
    title.className = 'name';
    title.textContent = name;
    text.append(title);
    if (desc) {
      const sub = document.createElement('div');
      sub.className = 'path';
      sub.textContent = desc;
      text.append(sub);
    }
    const badge = document.createElement('span');
    badge.className = ok ? 'value is-ok' : 'value';
    badge.textContent = value;
    item.append(text, badge);
    return item;
  }

  /** 画一次；交回「还要接着问吗」 */
  function draw(got) {
    clearTimeout(timer);
    if (!got) {
      rows.replaceChildren();
      state.textContent = '引擎没在跑';
      note.textContent = '到「软件包」里看看这个包是不是开着；开着的话看它的输出。';
      button.disabled = true;
      return false;
    }
    const models = got.models || [];
    const dl = got.download || {};
    const missing = models.some((m) => !m.ready);
    rows.replaceChildren(...models.map((m) => row(
      m.name || m.id || '',
      m.ready ? `READY · ${mb(m.bytes)}` : (m.bytes ? mb(m.bytes) : 'MISSING'),
      !!m.ready,
      m.path || '')));

    if (dl.running) {
      state.textContent = `DOWNLOADING ${mb(dl.bytes)}`;
      note.textContent = '正在从镜像下载，约 152 MB。下完以后第一次朗读会再加载十几秒。';
      button.disabled = true;
      button.textContent = `下载中 ${mb(dl.bytes)}`;
      timer = setTimeout(load, 2000);
      return true;
    }
    state.textContent = dl.error ? 'FAILED' : (missing ? 'INCOMPLETE' : 'READY');
    note.textContent = dl.error
      ? `下载失败：${dl.error}`
      : missing ? '下好以后，「朗读 → 引擎」里就能选到 MOSS 声线。' : '';
    button.disabled = !missing;
    button.textContent = missing ? '下载声线模型' : '模型已就绪';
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
    button.disabled = true;
    button.textContent = '准备中…';
    try {
      await call('models.download', { which: 'tts' });
    } catch (err) {
      // 起不来也让下一轮状态把原因带出来
    }
    load();
  }

  button.addEventListener('click', download);

  window.addEventListener('message', (event) => {
    if (port || event.data?.miyu !== 'port' || !event.ports?.[0]) return;
    port = event.ports[0];
    port.onmessage = onMessage;
    port.start?.();
    ask('context').then(paint).catch(() => {});
    load();
  });
})();
