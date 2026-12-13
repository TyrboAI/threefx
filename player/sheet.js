// @ts-check
/**
 * A sprite sheet's shape and its data, with no canvas in it: how many columns a run of frames is
 * laid in, where each frame sits, and the JSON an engine reads beside the picture (the layout
 * Aseprite writes, which Phaser's atlas loader and the Aseprite importers for Godot and Unity read).
 */

import { REPO } from './links.js';

/**
 * The grid `count` frames are laid in: as near a square as whole rows allow, wider than tall.
 * @param {number} count
 */
export function gridOf(count) {
  const columns = Math.ceil(Math.sqrt(count));
  return { columns, rows: Math.ceil(count / columns) };
}

/**
 * Where frame `index` sits in a sheet of `columns`.
 * @param {number} index
 * @param {{ width: number, height: number, columns: number }} sheet The frame's size and the grid.
 */
export function cellOf(index, { width, height, columns }) {
  return {
    x: (index % columns) * width,
    y: Math.floor(index / columns) * height,
    w: width,
    h: height,
  };
}

/**
 * The frames a turn of `seconds` holds at `fps`, and those a loop adds to fade its end into its
 * start.
 * @param {{ seconds: number, loop: boolean }} look
 * @param {number} fps
 */
export function frameCount(look, fps) {
  const count = Math.max(1, Math.round(look.seconds * fps));
  return { count, fade: look.loop ? Math.max(1, Math.round(count / 4)) : 0 };
}

/**
 * The sheet's data.
 * @param {string} name The sheet's name, its picture's file without `.png`.
 * @param {{ width: number, height: number, count: number, fps: number, loop: boolean }} sheet
 */
export function sheetData(name, { width, height, count, fps, loop }) {
  const { columns, rows } = gridOf(count);
  const duration = Math.round(1000 / fps);
  /** @type {Record<string, object>} */
  const frames = {};
  for (let i = 0; i < count; i += 1) {
    frames[`${name} ${i}`] = {
      frame: cellOf(i, { width, height, columns }),
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: width, h: height },
      sourceSize: { w: width, h: height },
      duration,
    };
  }
  return {
    frames,
    meta: {
      app: REPO,
      image: `${name}.png`,
      format: 'RGBA8888',
      size: { w: columns * width, h: rows * height },
      scale: '1',
      frameTags: [{ name, from: 0, to: count - 1, direction: 'forward' }],
      threefx: { fps, loop, columns, rows, frames: count },
    },
  };
}
