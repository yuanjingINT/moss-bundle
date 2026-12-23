// @ts-check
//! 「领航员 · MOSS / 550W」：一套配色方案（挂进 `theme.palettes`）加一个主题（挂进 `skin.packs`），两样分开选、能随便搭。
//! 视觉语言照《流浪地球2》制作手记的公开拆解（深灰、正交细线、红/中黄/亮白、思源黑体 + Rajdhani）：
//! 零圆角、无阴影无模糊、细线分组框；橙是主色管选中与告警，红只给告警与那只眼睛。
//! 吉祥物「之眼」按宇视枪球摄像机改制的实物道具程序绘制（竖版机身、侧舱三 LED、大镜头红虹膜）。

import { home } from './home.js';
import { mascot } from './eye.js';
import { brand, account } from './brand.js';
import { perm } from './perm.js';
import { modelsBlock } from './models.js';

/** 弹层、卡片、输入框的细线（正交 1px，不用任何大圆角） */
const HAIR = '1px solid var(--line)';

/** 浅/深两份的变量值写在 token 里（valuesOf 照明暗取）；只用 styles/tokens.css 表里有的名字，外加 --skin- 辅助变量 */
const both = (/** @type {string} */ light, /** @type {string} */ dark) => ({ light, dark });

export const tokens = {
  // 正文一列：指挥台密度收窄到 680px（原 Claude 主题口径 620px，MOSS 信息密度更高，放宽一档）
  '--chat-w': '680px',
  // 材质开关：全直角、零模糊（spring 口径 --round/--blur 都是倍数：0 是全关）
  '--round': '0',
  '--blur': '0',
  '--font-ui': '"MOSS Rajdhani", "Source Han Sans SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", var(--sans)',
  '--font-read': '"Source Han Sans SC", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", var(--sans)',
  '--font-mono': '"JetBrains Mono", "Share Tech Mono", ui-monospace, "Cascadia Mono", Consolas, monospace',
  '--font-code': '"JetBrains Mono", "Share Tech Mono", ui-monospace, "Cascadia Mono", Consolas, monospace',
  '--brand-font': '"MOSS Rajdhani", "Source Han Sans SC", "Noto Sans SC", sans-serif',
  '--brand-size': '13px',
  // 大块的区域：左栏右边一道 1px 线；分隔线 1px
  '--side-edge': 'inset -1px 0 0 var(--line)',
  '--divider': '1px solid var(--line)',
  '--focus-ring': '2px solid var(--accent)',
  '--scrollbar-color': 'color-mix(in srgb, var(--text) 28%, transparent) transparent',
  '--scrollbar-width': 'thin',
  // 回答：正文略收紧行高，标题窄体大写宽距（皮肤 CSS 里再管）；收尾一行等宽小字
  '--turn-end-font': 'calc(11px * var(--text-scale))/1.5 var(--font-mono)',
  '--turn-end-fg': 'var(--text-soft)',
  '--md-size': 'calc(14px * var(--text-scale))',
  '--md-line': '1.65',
  '--md-h2-size': 'calc(15px * var(--text-scale))',
  '--md-h3-size': 'calc(14px * var(--text-scale))',
  '--md-h4-size': 'calc(13px * var(--text-scale))',
  '--md-h-weight': '700',
  '--md-code-bg': 'color-mix(in srgb, var(--text) 6%, transparent)',
  '--md-code-fg': 'var(--t-md-code)',
  '--md-code-radius': '0',
  '--md-code-pad': '2px 6px',
  '--md-link': 'var(--link)',
  '--md-link-line': 'color-mix(in srgb, var(--link) 70%, transparent)',
  '--md-list-gap': '4px',
  '--md-list-indent': '20px',
  '--md-marker': 'var(--accent)',
  '--md-quote-border': '3px solid var(--line-strong)',
  '--md-quote-bg': 'var(--surface-2)',
  '--md-quote-fg': 'var(--text-soft)',
  '--md-quote-radius': '0',
  '--md-hr': 'var(--line)',
  '--md-gap': '14px',
  '--md-table-size': 'calc(13px * var(--text-scale))',
  '--md-th-bg': 'var(--surface-2)',
  '--md-th-fg': 'var(--text)',
  '--md-th-line': '1px solid var(--line-strong)',
  '--md-td-line': '1px solid var(--line)',
  '--md-toolbar-fg': 'var(--text-soft)',
  // 时间线：等宽小字灰行；点开的细节框正交细框
  '--timeline-font': '400 calc(12px * var(--text-scale))/1.55 var(--font-mono)',
  '--timeline-fg': 'var(--text-soft)',
  '--timeline-think': 'var(--text-soft)',
  '--timeline-hi': 'var(--text)',
  '--timeline-rail': 'var(--line-strong)',
  '--timeline-body-bg': 'var(--surface-1)',
  '--timeline-body-radius': '0',
  '--timeline-body-line': '1px solid var(--line)',
  '--timeline-indent': '18px',
  '--timeline-col': '20px',
  '--timeline-diff-add': both('color-mix(in srgb, var(--diff-add) 14%, transparent)', 'color-mix(in srgb, var(--diff-add) 14%, transparent)'),
  '--timeline-diff-del': both('color-mix(in srgb, var(--diff-del) 14%, transparent)', 'color-mix(in srgb, var(--diff-del) 14%, transparent)'),
  '--note-font': '400 calc(12px * var(--text-scale))/1.55 var(--font-mono)',
  '--note-fg': 'var(--text-soft)',
  // 动效：干脆减速（进场 cubic-bezier(0.2,0,0,1)），时长收到 80/120/180/240 这一档
  '--ease-out': 'cubic-bezier(0.2, 0, 0, 1)',
  '--ease-in': 'cubic-bezier(0.4, 0, 1, 1)',
  '--motion-in': '180ms',
  '--motion-out': '120ms',
  '--motion-pane': '240ms',
  '--motion-collapse': '180ms',
  '--motion-slide': '180ms',
  '--icon-stroke': '1.5',
  // 输入框：直角、正交单行；聚焦只亮边
  '--composer-radius': '0',
  '--composer-border': HAIR,
  '--composer-bg': 'var(--surface-1)',
  '--composer-elev': 'none',
  '--composer-elev-focus': 'inset 0 0 0 1px var(--line-strong)',
  '--composer-pad-top': '9px',
  '--composer-pad-x': '12px',
  '--composer-font': 'calc(15px * var(--text-scale))/1.5 var(--font-read)',
  // 发送钮：直角方框，静止灰、可用时红（主色）、运行中图标也红（皮肤 CSS 管细节）
  '--send-bg': 'transparent',
  '--send-border': '1px solid var(--line)',
  '--send-fg': 'var(--text-soft)',
  '--send-radius': '2px',
  '--send-hover': 'color-mix(in srgb, var(--accent) 14%, transparent)',
  '--send-bg-disabled': 'transparent',
  '--send-fg-disabled': 'var(--text-faint)',
  // 你的话：直角块
  '--bubble-bg': 'var(--surface-2)',
  '--bubble-border': HAIR,
  '--bubble-radius': '0',
  '--bubble-pad': '8px 12px',
  '--bubble-elev': 'none',
  // 卡片、代码块、浮层、弹窗：全部正交、无影、无模糊
  '--card-bg': 'var(--surface-1)',
  '--card-border': HAIR,
  '--card-radius': '0',
  '--card-elev': 'none',
  '--card-elev-hover': 'none',
  '--card-hover': 'var(--surface-2)',
  '--codeblock-bg': 'var(--code-bg)',
  '--codeblock-border': HAIR,
  '--codeblock-radius': '0',
  '--codeblock-elev': 'none',
  '--float-bg': 'var(--surface-1)',
  '--float-border': HAIR,
  '--float-radius': '0',
  '--float-elev': 'none',
  '--float-blur': '0',
  '--modal-bg': 'var(--surface-1)',
  '--modal-border': HAIR,
  '--modal-radius': '0',
  '--modal-elev': 'none',
  '--modal-blur': '0',
  '--veil-bg': 'var(--scrim)',
  '--veil-blur': '0',
  // 能选的一行：直角，选中靠左侧橙竖线（皮肤 CSS）
  '--item-radius': '0',
  '--item-bg': 'transparent',
  '--item-border': '1px solid transparent',
  '--item-fg': 'var(--text)',
  '--item-hover': 'color-mix(in srgb, var(--text) 6%, transparent)',
  '--item-fg-hover': 'var(--text)',
  '--item-active': 'var(--sidebar-active)',
  '--item-elev-hover': 'none',
  '--item-elev-active': 'none',
  '--item-fg-active': 'var(--text)',
  // 按钮簇
  '--ghost-bg': 'transparent',
  '--ghost-border': '1px solid transparent',
  '--ghost-fg': 'var(--text-soft)',
  '--ghost-fg-hover': 'var(--text)',
  '--ghost-hover': 'color-mix(in srgb, var(--text) 6%, transparent)',
  '--ghost-radius': '2px',
  '--btn-bg': 'transparent',
  '--btn-border': HAIR,
  '--btn-radius': '2px',
  '--btn-elev': 'none',
  '--btn-elev-hover': 'none',
  '--btn-fg': 'var(--text)',
  '--btn-hover': 'var(--surface-2)',
  '--btn-fg-hover': 'var(--text)',
  '--btn-primary-bg': 'var(--accent)',
  '--btn-primary-border': '1px solid var(--accent)',
  '--btn-primary-fg': 'var(--on-primary)',
  '--btn-primary-radius': '2px',
  '--btn-primary-hover': 'color-mix(in srgb, var(--accent) 86%, var(--text))',
  '--btn-primary-bg-disabled': 'var(--surface-3)',
  '--btn-primary-fg-disabled': 'var(--text-faint)',
  '--field-bg': 'var(--surface-1)',
  '--field-bg-focus': 'var(--surface-1)',
  '--field-border': HAIR,
  '--field-radius': '0',
  '--field-elev': 'none',
  '--field-elev-focus': 'inset 0 0 0 1px var(--line-strong)',
  '--field-fg': 'var(--text)',
  '--field-hover': 'var(--surface-2)',
  '--chip-bg': 'var(--surface-2)',
  '--chip-border': HAIR,
  '--chip-radius': '2px',
  '--chip-fg': 'var(--text)',
  '--chip-fg-hover': 'var(--text)',
  '--chip-hover': 'var(--surface-3)',
  '--chip-active': 'var(--accent-soft)',
  '--chip-fg-active': 'var(--text)',
  '--switch-bg': 'var(--surface-3)',
  '--switch-active': 'var(--accent)',
  '--switch-border': HAIR,
  '--switch-radius': '2px',
  '--knob-bg': 'var(--text)',
  '--knob-radius': '0',
  '--knob-elev': 'none',
  '--seg-bg': 'var(--surface-2)',
  '--seg-radius': '0',
  '--seg-thumb-bg': 'var(--surface-1)',
  '--seg-thumb-radius': '0',
  '--seg-thumb-elev': 'inset 0 0 0 1px var(--line-strong)',
  '--avatar-size': '26px',
  '--avatar-radius': '0',
  '--avatar-border': '1px solid var(--line-strong)',
  // 左栏底：深一档（palette 的 sidebar_bg）；舞台底跟页面底一致，不另起蓝绿
  '--side-bg': 'var(--sidebar-bg)',
  '--side-elev': 'none',
  '--side-width': '264px',
  '--page-bg': 'var(--surface)',
  '--stage-bg': 'var(--surface)',
  '--skin-moss-chamfer': '8px',
};

/**
 * 用上这套主题，就把朗读的引擎换成 MOSS 声线（本包自带的 tts.engine）。
 *
 * 只在这个浏览器第一次用这套主题时做一次：切过之后你在「朗读」里换回别的声音，它不再动。
 * 引擎已经是别的社区引擎（例如哔哔啵啵）时也不动，那是你自己挑的。
 * "" 和内置的三家（minimax、mimo、openai）算没有挑过。
 */
const BUILTIN_VOICES = new Set(['', 'minimax', 'mimo', 'openai']);

/** @param {any} ctx */
function adoptVoice(ctx) {
  const FLAG = 'moss.voice.adopted';
  if (ctx.storage.get(FLAG, false)) return;
  ctx.core.request('config.get', { keys: ['say.engine'] }).then((/** @type {any} */ got) => {
    const now = got?.items?.['say.engine']?.value;
    if (now === 'moss-bundle') { ctx.storage.set(FLAG, true); return undefined; }
    if (typeof now === 'string' && !BUILTIN_VOICES.has(now)) return undefined;
    return ctx.core.request('config.set', { changes: [{ key: 'say.engine', value: 'moss-bundle' }] })
      .then(() => { ctx.storage.set(FLAG, true); console.info('领航员 MOSS：朗读的引擎已切到 MOSS 声线'); })
      .catch((/** @type {any} */ err) => console.warn('领航员 MOSS：没能切换朗读的引擎', err));
  }).catch((/** @type {any} */ err) => console.warn('领航员 MOSS：读不到朗读的设置', err));
}

/** @param {any} ctx */
export function apply(ctx) {
  let palette = null;
  let unPalette = null;
  const syncPalette = () => {
    const on = ctx.skin?.current?.() === 'moss' && palette;
    if (!!unPalette === !!on) return;
    if (unPalette) { unPalette(); unPalette = null; return; }
    unPalette = ctx.slots.mount('theme.palettes', { id: 'navigator', name: ctx.text('palette'), order: 30,
      render: (/** @type {'light'|'dark'} */ scheme) => palette[scheme] });
  };
  fetch(new URL('palette.json', import.meta.url)).then((r) => r.json()).then((got) => {
    palette = got;
    syncPalette();
  }).catch((err) => console.warn('领航员 MOSS：读不到配色', err));
  ctx.on('skin.changed', syncPalette);
  ctx.effect(() => () => unPalette?.());
  ctx.slots.mount('skin.packs', { id: 'moss', name: ctx.text('name'), order: 30, tokens, palette: 'navigator', character: 'moss-eye',
    css: new URL('skin.css', import.meta.url).href,
    // miyu-web#107：登录那几屏在包加载前画，这份样式由 skin 包取一次、记在这台浏览器里，下次登录照它画
    signin: new URL('signin.css', import.meta.url).href });
  // 模型那一页在软件后台里（清单的 [page]），不在设置页；首页那块仍在（modelsBlock）。
  const page = home(ctx);
  mascot(ctx);
  const mark = brand();
  const me = account(ctx);
  const level = perm(() => document.querySelector('.footer-level'));
  ctx.on('view.changed', () => queueMicrotask(level.draw));
  /** @type {(() => void)[]} */
  let mounted = [];
  const sync = () => {
    const on = ctx.skin?.current?.() === 'moss';
    if (on === mounted.length > 0) return;
    for (const undo of mounted) undo();
    mounted = on ? [
      ctx.slots.mount('stage.home', { id: 'moss-home', order: 0, render: () => page.el }),
      ctx.slots.mount('sidebar.brand', { id: 'moss-brand', render: () => mark }),
      ctx.slots.mount('sidebar.actions', { id: 'moss-account', order: -10, render: () => me.el }),
      ctx.slots.mount('composer.footer', { id: 'moss-perm', order: -10, render: () => level.el }),
    ] : [];
    if (on) { page.load(); me.load(); level.draw(); adoptVoice(ctx); }
  };
  sync();
  ctx.on('skin.changed', sync);
  ctx.effect(() => () => { for (const undo of mounted) undo(); });
}
