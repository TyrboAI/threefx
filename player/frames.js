// @ts-check
/**
 * One turn of a look as frames, and those frames as a sprite sheet: the one place an effect is
 * captured. Time is stepped, never read from a clock, so the same look gives the same frames on
 * any machine however slow it draws.
 */
import { fileName } from './names.js';
import { cellOf, frameCount, gridOf, sheetData } from './sheet.js';
import { openShow } from './show.js';

/** The alpha (of 255) under which a pixel is left clear: too faint to see, and costly in a PNG. */
const FAINT = 4;

/**
 * What the renderer just drew, as a canvas. The renderer holds colour multiplied by its alpha, and
 * a glow adds more light than its alpha covers, which no picture file can hold: each pixel's alpha
 * is raised to its brightest colour, so a glow drawn the plain way (over what is behind) still
 * lights it.
 * @param {import('three').WebGLRenderer} renderer
 */
export function pictureOf(renderer) {
  const gl = renderer.getContext();
  const width = gl.drawingBufferWidth;
  const height = gl.drawingBufferHeight;
  const drawn = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, drawn);
  const image = new ImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    // The renderer's rows run bottom up, a picture's top down.
    let from = (height - 1 - y) * width * 4;
    let to = y * width * 4;
    for (let x = 0; x < width; x += 1, from += 4, to += 4) {
      const alpha = Math.max(drawn[from], drawn[from + 1], drawn[from + 2], drawn[from + 3]);
      if (alpha < FAINT) continue;
      const scale = 255 / alpha;
      image.data[to] = drawn[from] * scale;
      image.data[to + 1] = drawn[from + 1] * scale;
      image.data[to + 2] = drawn[from + 2] * scale;
      image.data[to + 3] = alpha;
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d')).putImageData(image, 0, 0);
  return canvas;
}

/**
 * Fades the frames past `count` into the first ones, so the last frame leads into the first.
 * @param {HTMLCanvasElement[]} frames `count` frames and the `fade` that follow them.
 * @param {number} count
 */
function closedLoop(frames, count) {
  const fade = frames.length - count;
  for (let i = 0; i < fade; i += 1) {
    const share = (i + 1) / (fade + 1);
    const head = document.createElement('canvas');
    head.width = frames[i].width;
    head.height = frames[i].height;
    /** @type {CanvasRenderingContext2D} */ (head.getContext('2d')).drawImage(frames[i], 0, 0);
    const context = /** @type {CanvasRenderingContext2D} */ (frames[i].getContext('2d'));
    // A canvas holds colour multiplied by its alpha, so the two shares add up to a true mix.
    context.globalCompositeOperation = 'copy';
    context.globalAlpha = 1 - share;
    context.drawImage(frames[count + i], 0, 0);
    context.globalCompositeOperation = 'lighter';
    context.globalAlpha = share;
    context.drawImage(head, 0, 0);
  }
  return frames.slice(0, count);
}

/**
 * One turn of a look, a frame every 1/`fps` seconds. A loop is closed (its end fades into its
 * start); a one-shot starts as it is set off.
 * @param {import('three').WebGLRenderer} renderer
 * @param {import('./show.js').Stage} stage
 * @param {string} lookName
 * @param {{ width: number, height: number, fps: number, theme?: import('./show.js').Theme,
 *   clear?: boolean }} how
 */
export function captureFrames(renderer, stage, lookName, { width, height, fps, theme, clear }) {
  const show = openShow(renderer, stage, lookName, { theme, clear });
  const { count, fade } = frameCount(show.look, fps);
  show.update(show.look.warm ?? 0);
  if (!show.look.loop) show.play();
  const frames = [];
  for (let i = 0; i < count + fade; i += 1) {
    if (i > 0) show.update(1 / fps);
    show.render(width, height);
    frames.push(pictureOf(renderer));
  }
  show.dispose();
  return closedLoop(frames, count);
}

/**
 * One moment of a look: `at` seconds into its turn (after a loop's warm-up, or a one-shot's start).
 * @param {import('three').WebGLRenderer} renderer
 * @param {import('./show.js').Stage} stage
 * @param {string} lookName
 * @param {{ width: number, height: number, at?: number, theme?: import('./show.js').Theme,
 *   clear?: boolean }} how `at` is the middle of a loop's turn, a third into a one-shot's, unless said.
 */
export function captureStill(renderer, stage, lookName, { width, height, at, theme, clear }) {
  const show = openShow(renderer, stage, lookName, { theme, clear });
  const { seconds, loop, warm = 0 } = show.look;
  show.update(warm);
  if (!loop) show.play();
  show.update(at ?? (loop ? seconds / 2 : seconds / 3));
  show.render(width, height);
  const still = pictureOf(renderer);
  show.dispose();
  return still;
}

/**
 * The frames laid in a grid, the first at the top left.
 * @param {HTMLCanvasElement[]} frames
 */
export function sheetOf(frames) {
  const { width, height } = frames[0];
  const { columns, rows } = gridOf(frames.length);
  const canvas = document.createElement('canvas');
  canvas.width = columns * width;
  canvas.height = rows * height;
  const context = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  frames.forEach((frame, i) => {
    const cell = cellOf(i, { width, height, columns });
    context.drawImage(frame, cell.x, cell.y);
  });
  return canvas;
}

/**
 * A look alone on a clear ground as a sprite sheet: its picture and its data.
 * @param {import('three').WebGLRenderer} renderer
 * @param {import('./show.js').Stage} stage
 * @param {string} lookName
 * @param {{ size: number, fps: number, theme?: import('./show.js').Theme }} how
 */
export function spriteSheet(renderer, stage, lookName, { size, fps, theme }) {
  const frames = captureFrames(renderer, stage, lookName, {
    width: size,
    height: size,
    fps,
    theme,
    clear: true,
  });
  const name = fileName(stage.id, lookName);
  const loop = stage.looks[lookName].loop;
  return {
    name,
    canvas: sheetOf(frames),
    data: sheetData(name, { width: size, height: size, count: frames.length, fps, loop }),
  };
}
