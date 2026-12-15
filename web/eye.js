// @ts-check
//! MOSS 之眼（550W 光学传感器）：照宇视枪球摄像机改制的实物道具程序绘制——
//! 竖版金属机身、顶部吊座、左上侧舱三颗红 LED、中央大镜头（多层镜筒 + 红虹膜）、
//! 下半区散热窗与双接口、底部状态条。五态靠虹膜亮度/位移与 LED 流水区分。
//! 帧图在 mascot/：一张一个动画，一行 8 帧，每帧 76×112（cell=1）。
//! 挂进网页的 `mascot.characters`，播放器是 sprite.js（官方共享那份）。

import { character } from './sprite.js';

/** 动画表：name → {frames, box, still, loop?}（box 为帧在整图里的 [x,y,w,h]，单位格） */
const SHEETS = {
  'idle': { frames: 24, box: [0, 0, 76, 112], still: 0 },
  'idle-look': { frames: 16, box: [0, 0, 76, 112], still: 0 },
  'thinking': { frames: 16, box: [0, 0, 76, 112], still: 8 },
  'typing': { frames: 8, box: [0, 0, 76, 112], still: 0 },
  'building': { frames: 8, box: [0, 0, 76, 112], still: 0 },
  'conducting': { frames: 16, box: [0, 0, 76, 112], still: 0 },
  'notification': { frames: 8, box: [0, 0, 76, 112], still: 0 },
  'compacting': { frames: 16, box: [0, 0, 76, 112], still: 0 },
  'happy': { frames: 8, box: [0, 0, 76, 112], still: 3 },
  'error': { frames: 8, box: [0, 0, 76, 112], still: 4 },
  'sleeping': { frames: 8, box: [0, 0, 76, 112], still: 0 },
  'waking': { frames: 8, box: [0, 0, 76, 112], still: 7 },
  'drag': { frames: 8, box: [0, 0, 76, 112], still: 0 },
};
for (const n of ['idle-look', 'happy', 'error', 'waking', 'notification']) if (SHEETS[n]) SHEETS[n].loop = false;

/** @param {any} ctx */
export function mascot(ctx) {
  /** @param {string} dir 帧图目录（深色 `mascot/`、浅色 `mascot-light/`） */
  const spec = (dir) => ({
    id: 'moss-eye', grid: [76, 112], cell: 1, ms: 110, ink: false,
    base: new URL(`${dir}/`, import.meta.url), sheets: SHEETS,
    map: { idle: 'idle', thinking: 'thinking', writing: 'typing', tool: 'building', subagent: 'conducting', waiting: 'notification', compacting: 'compacting', done: 'happy', error: 'error', interrupted: 'error' },
    extras: ['idle-look', 'conducting'],
    react: { left: 'idle-look', right: 'idle-look', tickle: 'notification' },
    right: 16,
  });
  let undo = null;
  let shown = '';
  const mount = () => {
    // 浅色主题下机身换成冷白那套（mascot-light/），深色用原来的暖灰机身
    const want = document.documentElement.dataset.scheme === 'light' ? 'mascot-light' : 'mascot';
    if (want === shown) return;
    shown = want;
    undo?.();
    undo = ctx.slots.mount('mascot.characters', { id: 'moss-eye', name: ctx.text('mascot'), render: character(spec(want)) });
  };
  mount();
  ctx.on('theme.changed', mount);
  ctx.effect(() => () => undo?.());
}
