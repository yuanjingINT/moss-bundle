// @ts-check
//! 首页（空会话）：铭牌翻转 180° 读出 MOSS（融合 DSH 的 550W 核心终端开机），
//! 下面是体检面板 SYSTEM DIAGNOSTICS（学 DSH 的体检读数：会话/请求/Token/模型）
//! 和用量热力图。数照核心的 `usage.query`（按天分组）和 `session.list`。
//! 只在选了这个主题时露（style.css 照 data-skin 管）。

const RANGES = [['all', '全部'], ['30', '30 天'], ['7', '7 天']];
const DAY = 86400000;

/** @param {string} tag @param {Record<string, any>} [attrs] @param {...(Node|string|null)} kids */
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) e.append(k);
  return e;
}

/** 1234567 → 1.2M @param {number} n */
export function short(n) {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e4) return `${(n / 1e3).toFixed(1)}K`;
  return n.toLocaleString('en-US');
}

/** @param {{uncached?: number, cache_read?: number, cache_write?: number, output?: number}} u */
const tokens = (u) => (u?.uncached ?? 0) + (u?.cache_read ?? 0) + (u?.output ?? 0) + (u?.cache_write ?? 0);

/** 照分天的行算卡片上的几个数和热力图的格 @param {any[]} dayRows @param {any[]} modelRows @param {number} days 热力图几天 @param {number} now */
export function summarize(dayRows, modelRows, days, now) {
  const byDay = new Map(dayRows.map((r) => [r.day, tokens(r.usage)]));
  const top = [...modelRows].sort((a, b) => tokens(b.usage) - tokens(a.usage))[0];
  const cells = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now - i * DAY);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    cells.push({ key, value: byDay.get(key) ?? 0 });
  }
  const peak = Math.max(1, ...cells.map((c) => c.value));
  return {
    requests: dayRows.reduce((s, r) => s + (r.requests ?? 0), 0),
    total: dayRows.reduce((s, r) => s + tokens(r.usage), 0),
    active: dayRows.filter((r) => tokens(r.usage) > 0).length,
    busiest: dayRows.reduce((b, r) => (tokens(r.usage) > tokens(b?.usage) ? r : b), null)?.day?.slice(5) ?? '—',
    model: top ? String(top.model ?? '').split('/').pop() : '—',
    cells: cells.map((c) => ({ ...c, level: c.value === 0 ? 0 : Math.min(4, 1 + Math.floor((c.value / peak) * 4)) })),
  };
}

/** @param {any} ctx */
export function home(ctx) {
  const plateName = el('span', { class: 'moss-plate-name' }, '550W');
  const plate = el('div', { class: 'moss-plate' },
    el('span', { class: 'moss-brand-eye', 'aria-hidden': 'true' }),
    el('span', { class: 'moss-namewrap' },
      el('span', { class: 'moss-nameface moss-name-front' }, plateName),
      el('span', { class: 'moss-nameface moss-name-back', 'aria-hidden': 'true' }, 'MOSS')),
    el('span', {}, 'QUANTUM · 8192'));
  const sub = el('p', { class: 'moss-sub' }, 'OPTICAL SENSOR ONLINE — 延续人类文明');
  // 开机日志短序列（学 DSH 的终端日志：逐行落下 → CORE READY，压到 ~2.4s）
  const bootlog = el('div', { class: 'moss-bootlog', 'aria-hidden': 'true' },
    el('div', {}, 'MIYU CORE // BOOT — 550W 核心终端'),
    el('div', {}, 'POST OK · QUANTUM CORE 8192 · TOF LIDAR ONLINE'),
    el('div', {}, 'UEG LINK OK · ROOT SERVER SYNCED'),
    el('div', {}, 'DIGITAL LIFE PROTOCOL LOADED · 人在回路'),
    el('div', {}, 'CORE READY 550W → MOSS ONLINE'));

  // 体检面板（学 DSH 的 SYSTEM DIAGNOSTICS：左系统读数 / 右会话与模型）
  const diagRows = el('div', { class: 'moss-diag-rows' });
  const diagModels = el('div', { class: 'moss-diag-models' });
  const diag = el('div', { class: 'moss-diag' },
    el('div', { class: 'moss-diag-head' },
      el('span', {}, 'SYSTEM DIAGNOSTICS'),
      el('span', { class: 'moss-diag-state' }, 'CORE READY')),
    el('div', { class: 'moss-diag-body' },
      el('div', { class: 'moss-diag-col' }, diagRows),
      el('div', { class: 'moss-diag-col' }, diagModels)));

  const stats = el('div', { class: 'moss-grid' });
  const grid = el('div', { class: 'moss-heat' });
  const note = el('p', { class: 'moss-note' });
  const tabs = el('div', { class: 'moss-tabs' });
  const card = el('div', {}, stats, grid, note);

  // 核心模型：识别与声线。状态和下载都问本包自己的程序（`models.status`、`models.download`）。
  const modelRows = el('div', { class: 'moss-models-rows' });
  const modelState = el('span', { class: 'moss-diag-state' }, '—');
  const modelNote = el('p', { class: 'moss-model-note' });
  const modelBtn = el('button', { type: 'button', class: 'moss-model-btn', onclick: () => askModels() }, '下载模型');
  const models = el('div', { class: 'moss-models' },
    el('div', { class: 'moss-diag-head' }, el('span', {}, 'CORE MODELS'), modelState),
    modelRows, modelNote, modelBtn);

  const mb = (/** @type {number} */ n) => (n >= 1073741824 ? `${(n / 1073741824).toFixed(2)} GB` : `${Math.max(0, Math.round(n / 1048576))} MB`);
  let poll = 0;
  const drawModels = (/** @type {any} */ got) => {
    clearTimeout(poll);
    if (!got) {
      modelState.textContent = 'ENGINE OFFLINE';
      modelRows.replaceChildren();
      modelNote.textContent = '引擎没在跑：到设置 → 软件包 里看看这个包是不是开着。';
      modelBtn.disabled = true;
      return;
    }
    /** @type {{id?: string, name?: string, ready?: boolean, bytes?: number}[]} */
    const rows = got.models ?? [];
    modelRows.replaceChildren(...rows.map((m) => el('div', { class: 'moss-diag-row' },
      el('span', { class: 'moss-diag-k' }, m.name ?? m.id ?? ''),
      el('span', { class: m.ready ? 'moss-model-v is-ok' : 'moss-model-v' }, m.ready ? 'READY' : (m.bytes ? mb(m.bytes) : 'MISSING')))));
    const dl = got.download ?? {};
    const missing = rows.some((m) => !m.ready);
    if (dl.running) {
      modelState.textContent = `DOWNLOADING ${mb(dl.bytes ?? 0)}`;
      modelNote.textContent = '正在从镜像下载，识别模型约 1.9 GB。下完以后第一次用会再加载十几秒。';
      modelBtn.disabled = true;
      modelBtn.textContent = '下载中…';
      poll = setTimeout(loadModels, 2000);
      return;
    }
    modelBtn.disabled = !missing;
    modelBtn.textContent = missing ? '下载缺失模型' : '模型已就绪';
    modelState.textContent = dl.error ? 'FAILED' : (missing ? 'INCOMPLETE' : 'READY');
    modelNote.textContent = dl.error ? `下载失败：${dl.error}` : '';
  };
  const self = ctx.id ?? 'moss-bundle';
  const loadModels = async () => {
    const got = await ctx.core.request('package.call', { package: self, method: 'models.status' }).catch(() => null);
    drawModels(got);
  };
  const askModels = async () => {
    modelBtn.disabled = true;
    modelBtn.textContent = '准备中…';
    await ctx.core.request('package.call', { package: self, method: 'models.download' }).catch(() => null);
    loadModels();
  };
  loadModels();

  const root = el('div', { class: 'moss-home' }, plate, sub, bootlog, diag, models, card, tabs);

  let range = 'all';
  const drawTabs = () => {
    tabs.replaceChildren(...RANGES.map(([k, label]) => el('button', { type: 'button', class: k === range ? 'is-on' : '', onclick: () => { range = k; load(); } }, label)));
  };
  let round = 0;
  const load = async () => {
    drawTabs();
    const mine = ++round;
    const now = Date.now();
    const from = range === 'all' ? null : new Date(now - Number(range) * DAY).toISOString();
    const [days, models, list] = await Promise.all([
      ctx.core.request('usage.query', { group: ['day'], from }).catch(() => null),
      ctx.core.request('usage.query', { group: ['model'], from }).catch(() => null),
      ctx.core.request('session.list', {}).catch(() => null),
    ]);
    if (mine !== round) return;
    const s = summarize(days?.rows ?? [], models?.rows ?? [], 7 * 27, now);
    const count = Array.isArray(list?.sessions) ? list.sessions.length : 0;
    const tile = (/** @type {string} */ label, /** @type {string} */ value) => el('div', { class: 'moss-tile' }, el('span', { class: 'moss-tile-k' }, label), el('span', { class: 'moss-tile-v' }, value));
    // 体检左列：系统读数（学 DSH 的左右分栏，读不到显示 —）
    const row = (/** @type {string} */ k, /** @type {string} */ v) => el('div', { class: 'moss-diag-row' }, el('span', { class: 'moss-diag-k' }, k), el('span', { class: 'moss-diag-v' }, v));
    diagRows.replaceChildren(
      row('SESSIONS', short(count)),
      row('REQUESTS', short(s.requests)),
      row('TOKENS', short(s.total)),
      row('ACTIVE DAYS', String(s.active)),
      row('BUSIEST', s.busiest));
    // 体检右列：模型用量前三（取不到只显示常用模型）
    const modelRows = (models?.rows ?? []).slice()
      .sort((a, b) => tokens(b.usage) - tokens(a.usage)).slice(0, 3);
    diagModels.replaceChildren(
      ...(modelRows.length
        ? modelRows.map((r) => row(String(r.model ?? '—').split('/').pop(), short(tokens(r.usage))))
        : [row('MODEL', s.model)]));
    stats.replaceChildren(
      tile('会话 SESSIONS', short(count)),
      tile('请求 REQUESTS', short(s.requests)),
      tile('TOKEN 总量', short(s.total)),
      tile('活跃天数 ACTIVE', String(s.active)),
      tile('最忙一天 BUSIEST', s.busiest),
      tile('常用模型 MODEL', s.model));
    grid.replaceChildren(...s.cells.map((c) => el('i', { class: `l${c.level}`, title: `${c.key}：${short(c.value)} token` })));
    const books = s.total / 140000;
    note.textContent = !s.total ? 'NO USAGE LOGGED — 尚无用量日志。'
      : books < 1 ? 'USAGE BELOW ONE NOVEL — 用量不足一本小说。'
      : `PAYLOAD EQUIVALENT — 用量相当于 ${short(Math.round(books))} 本《了不起的盖茨比》。`;
  };
  load();
  // 开机翻转（学 DSH 的铭牌 180° 翻转）：两面铭牌，少动效时直接读 MOSS 那面
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!reduced) {
    plate.classList.add('moss-host');
  } else {
    plateName.textContent = 'MOSS'; plateName.classList.add('is-moss');
    plate.querySelector('.moss-namewrap')?.classList.add('is-flipped');
  }
  return { el: root, load };
}
