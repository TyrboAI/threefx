// @ts-check
/**
 * Pictures made of many captures, for looking at an effect rather than shipping it: a contact
 * sheet (one look's turn as moments in a row, at night, by day and alone) and a montage (many
 * looks playing side by side).
 */
import { captureFrames } from '../player/frames.js';
import { REST } from '../player/show.js';

/** A clear ground shown as a checkerboard, so what is clear reads as clear. */
function checker(/** @type {CanvasRenderingContext2D} */ context, x, y, width, height) {
  const tile = 16;
  for (let j = 0; j * tile < height; j += 1) {
    for (let i = 0; i * tile < width; i += 1) {
      context.fillStyle = (i + j) % 2 === 0 ? '#1b2030' : '#232a3d';
      context.fillRect(
        x + i * tile,
        y + j * tile,
        Math.min(tile, width - i * tile),
        Math.min(tile, height - j * tile)
      );
    }
  }
}

/**
 * One look's turn as `moments` pictures a row: its scene at night, by day, and alone where it
 * stands alone. Each picture says its second.
 * @param {import('three').WebGLRenderer} renderer
 * @param {import('../player/show.js').Stage} stage
 * @param {string} look
 * @param {{ moments: number, width: number, height: number }} how
 */
export function contactSheet(renderer, stage, look, { moments, width, height }) {
  const said = stage.looks[look];
  const fps = moments / said.seconds;
  const rows = /** @type {const} */ ([
    { name: 'night', theme: 'dark', clear: false },
    { name: 'day', theme: 'light', clear: false },
    ...(said.alone === false ? [] : [{ name: 'alone', theme: 'dark', clear: true }]),
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = moments * width;
  canvas.height = rows.length * height;
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  context.font = '12px ui-monospace, monospace';
  context.textBaseline = 'top';
  rows.forEach((row, j) => {
    const frames = captureFrames(renderer, stage, look, { width, height, fps, ...row });
    frames.slice(0, moments).forEach((frame, i) => {
      const x = i * width;
      const y = j * height;
      if (row.clear) checker(context, x, y, width, height);
      context.drawImage(frame, x, y);
      const label = `${row.name} ${(i / fps).toFixed(2)}s`;
      context.fillStyle = 'rgb(0 0 0 / 0.55)';
      context.fillRect(x, y, context.measureText(label).width + 10, 18);
      context.fillStyle = '#fff';
      context.fillText(label, x + 5, y + 3);
    });
  });
  return canvas;
}

/**
 * Many looks playing side by side, as frames: each cell plays its look's turn again and again,
 * a one-shot resting between.
 * @param {import('three').WebGLRenderer} renderer
 * @param {{ stage: import('../player/show.js').Stage, look: string,
 *   theme: import('../player/show.js').Theme }[]} looks
 * @param {{ columns: number, width: number, height: number, fps: number, seconds: number,
 *   gap: number }} how Each cell's size, the montage's length and the pixels between cells.
 */
export function montage(renderer, looks, { columns, width, height, fps, seconds, gap }) {
  const turns = looks.map(({ stage, look, theme }) => {
    const frames = captureFrames(renderer, stage, look, { width, height, fps, theme });
    const rest = stage.looks[look].loop ? 0 : Math.round(REST * fps);
    return { frames, length: frames.length + rest };
  });
  const rows = Math.ceil(looks.length / columns);
  const out = [];
  for (let f = 0; f < Math.round(seconds * fps); f += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = columns * width + (columns + 1) * gap;
    canvas.height = rows * height + (rows + 1) * gap;
    const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
    context.fillStyle = '#0b0d14';
    context.fillRect(0, 0, canvas.width, canvas.height);
    turns.forEach(({ frames, length }, k) => {
      const at = f % length;
      const frame = frames[Math.min(at, frames.length - 1)];
      context.drawImage(
        frame,
        gap + (k % columns) * (width + gap),
        gap + Math.floor(k / columns) * (height + gap)
      );
    });
    out.push(canvas);
  }
  return out;
}
