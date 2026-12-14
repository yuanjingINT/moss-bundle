// @ts-check
//! 核心模型的状态与一键下载。两处共用：
//! 首页那块 `CORE MODELS`。设置页里没有它 —— 那一页在软件后台（包里的 `page/`，清单 `[page]`）。
//! 状态和下载都问本包自己的程序（`models.status`、`models.download`）。
//!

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

/** 158890005 → 152 MB / 1.47 GB @param {number} n */
export function mb(n) {
  if (!n) return '0 MB';
  return n >= 1073741824 ? `${(n / 1073741824).toFixed(2)} GB` : `${Math.round(n / 1048576)} MB`;
}

/**
 * 问一遍状态、画一次；正在下的时候 2 秒后再问。
 * @param {any} ctx @param {(got: any) => boolean} draw 交回「还要接着问吗」
 */
function poll(ctx, draw) {
  const self = ctx.id ?? 'moss-bundle';
  let timer = 0;
  const load = async () => {
    clearTimeout(timer);
    const got = await ctx.core.request('package.call', { package: self, method: 'models.status' }).catch(() => null);
    if (draw(got)) timer = setTimeout(load, 2000);
  };
  const ask = async () => {
    await ctx.core.request('package.call', { package: self, method: 'models.download' }).catch(() => null);
    load();
  };
  return { load, ask };
}

/** 一行状态的字：READY · 152 MB / MISSING @param {any} m */
const stateText = (m) => (m?.ready ? `READY · ${mb(m.bytes)}` : (m?.bytes ? mb(m.bytes) : 'MISSING'));

/**
 * 首页那块：标题 + 两行读数 + 一个按钮。
 * @param {any} ctx
 */
export function modelsBlock(ctx) {
  const rows = el('div', { class: 'moss-models-rows' });
  const note = el('p', { class: 'moss-model-note' });
  const state = el('span', { class: 'moss-diag-state' }, '—');
  const btn = el('button', { type: 'button', class: 'moss-model-btn' }, '下载模型');
  const box = el('div', { class: 'moss-models' },
    el('div', { class: 'moss-diag-head' }, el('span', {}, 'CORE MODELS'), state), rows, note, btn);

  const w = poll(ctx, (got) => {
    if (!got) {
      state.textContent = 'ENGINE OFFLINE';
      rows.replaceChildren();
      note.textContent = '引擎没在跑：到「软件包」里看看这个包是不是开着。';
      btn.disabled = true;
      return false;
    }
    const models = got.models ?? [];
    rows.replaceChildren(...models.map((/** @type {any} */ m) => el('div', { class: 'moss-diag-row' },
      el('span', { class: 'moss-diag-k' }, m.name ?? m.id ?? ''),
      el('span', { class: m.ready ? 'moss-model-v is-ok' : 'moss-model-v' }, stateText(m)))));
    const dl = got.download ?? {};
    const missing = models.some((/** @type {any} */ m) => !m.ready);
    if (dl.running) {
      state.textContent = `DOWNLOADING ${mb(dl.bytes ?? 0)}`;
      note.textContent = '正在从镜像下载声线（约 152 MB），下完以后第一次用会再加载十几秒。';
      btn.disabled = true;
      btn.textContent = `下载中 ${mb(dl.bytes ?? 0)}`;
      return true;
    }
    btn.disabled = !missing;
    btn.textContent = missing ? '下载缺失模型' : '模型已就绪';
    state.textContent = dl.error ? 'FAILED' : (missing ? 'INCOMPLETE' : 'READY');
    note.textContent = dl.error ? `下载失败：${dl.error}`
      : missing ? '声线约 152 MB，先走 hf-mirror，失败自动换 huggingface.co。' : '';
    return false;
  });
  btn.addEventListener('click', () => { btn.disabled = true; btn.textContent = '准备中…'; w.ask(); });
  w.load();
  return { el: box, load: w.load };
}
