// @ts-check
/**
 * The page the tools drive in headless Chromium: `window.threefx` answers each ask with data URLs,
 * drawn through the same player the gallery shows.
 */
import { captureFrames, captureStill, spriteSheet } from '../player/frames.js';
import { fileName } from '../player/names.js';
import { makeRenderer } from '../player/show.js';
import { loadStages, lookAt } from '../stages/index.js';
import { contactSheet, montage } from './contact.js';

const renderer = makeRenderer();
const png = (/** @type {HTMLCanvasElement} */ canvas) => canvas.toDataURL('image/png');

const api = {
  /** Every stage's words and looks, without its code. */
  catalog: async () =>
    (await loadStages()).map(({ id, title, blurb, tags, looks }) => ({
      id,
      title,
      blurb,
      tags,
      looks,
    })),
  /** A look's address in full, the name its files carry and whether it can stand alone. */
  async look(/** @type {string} */ address) {
    const { stage, look } = await lookAt(address);
    return {
      address: `${stage.id}/${look}`,
      name: fileName(stage.id, look),
      alone: stage.looks[look].alone !== false,
    };
  },
  /** A look's sprite sheet: its picture and its data. */
  async sheet(/** @type {string} */ address, /** @type {{ size: number, fps: number }} */ how) {
    const { stage, look } = await lookAt(address);
    const { name, canvas, data } = spriteSheet(renderer, stage, look, how);
    return { name, png: png(canvas), data };
  },
  /** One moment of a look, alone (`clear`) or in its scene. */
  async still(
    /** @type {string} */ address,
    /** @type {Parameters<typeof captureStill>[3]} */ how
  ) {
    const { stage, look } = await lookAt(address);
    return png(captureStill(renderer, stage, look, how));
  },
  /**
   * Plays one turn of a look small, in a scene or alone, and says how much of the picture it drew
   * at its fullest: the share of pixels that are not clear (alone) or not the first pixel's colour.
   */
  async probe(
    /** @type {string} */ address,
    /** @type {{ theme: 'dark' | 'light', clear: boolean }} */ how
  ) {
    const { stage, look } = await lookAt(address);
    const frames = captureFrames(renderer, stage, look, { width: 96, height: 72, fps: 8, ...how });
    let fullest = 0;
    for (const frame of frames) {
      const { data } = /** @type {CanvasRenderingContext2D} */ (
        frame.getContext('2d')
      ).getImageData(0, 0, 96, 72);
      let drawn = 0;
      for (let i = 0; i < data.length; i += 4) {
        const flat = how.clear
          ? data[i + 3] === 0
          : data[i] === data[0] && data[i + 1] === data[1] && data[i + 2] === data[2];
        if (!flat) drawn += 1;
      }
      fullest = Math.max(fullest, drawn / (96 * 72));
    }
    return { frames: frames.length, fullest };
  },
  /** One turn of a look as frames, alone (`clear`) or in its scene. */
  async frames(
    /** @type {string} */ address,
    /** @type {Parameters<typeof captureFrames>[3]} */ how
  ) {
    const { stage, look } = await lookAt(address);
    return captureFrames(renderer, stage, look, how).map(png);
  },
  /** One look's turn as moments in a row: at night, by day, and alone. */
  async contact(
    /** @type {string} */ address,
    /** @type {Parameters<typeof contactSheet>[3]} */ how
  ) {
    const { stage, look } = await lookAt(address);
    return png(contactSheet(renderer, stage, look, how));
  },
  /** Many looks playing side by side, each in the scene named, as frames. */
  async montage(
    /** @type {[string, import('../player/show.js').Theme][]} */ looks,
    /** @type {Parameters<typeof montage>[2]} */ how
  ) {
    const each = looks.map(async ([address, theme]) => ({ ...(await lookAt(address)), theme }));
    return montage(renderer, await Promise.all(each), how).map(png);
  },
};

Object.assign(window, { threefx: api });
/** @typedef {typeof api} CaptureApi */
