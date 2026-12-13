/**
 * Exports looks for any engine: a sprite sheet (a transparent PNG of one turn's frames in a grid,
 * with the JSON an engine reads beside it), a still, or a clip of the look in its scene.
 *
 *   node tools/export.mjs fire/torch --sheet
 *   node tools/export.mjs explosion --still --at 0.4 --theme light
 *   node tools/export.mjs portal/fel --clip mp4
 *   node tools/export.mjs --all --sheet --out sheets
 *
 * A look is `<effect>/<look>`; an effect alone is its first look. `--all` is every look (with
 * `--sheet`, every look that can stand alone). A clip needs ffmpeg on the PATH.
 */
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { bytesOf, withCapture } from './browser.mjs';

/** The formats a clip is written in, and ffmpeg's settings for each. */
export const CLIPS = {
  mp4: ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart'],
  webm: ['-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p', '-crf', '32', '-b:v', '0'],
  gif: [
    '-filter_complex',
    'split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
  ],
};

/**
 * What the command line asks for, with every default filled in.
 * @param {string[]} argv
 */
export function parseAsk(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      all: { type: 'boolean', default: false },
      sheet: { type: 'boolean', default: false },
      still: { type: 'boolean', default: false },
      clip: { type: 'string' },
      size: { type: 'string', default: '256' },
      fps: { type: 'string' },
      width: { type: 'string', default: '960' },
      height: { type: 'string', default: '720' },
      at: { type: 'string' },
      theme: { type: 'string', default: 'dark' },
      clear: { type: 'boolean', default: false },
      out: { type: 'string', default: 'out' },
    },
  });
  if (values.clip !== undefined && !(values.clip in CLIPS)) {
    throw new Error(`a clip is one of ${Object.keys(CLIPS).join(', ')}, not ${values.clip}`);
  }
  if (values.theme !== 'dark' && values.theme !== 'light') {
    throw new Error(`a theme is dark or light, not ${values.theme}`);
  }
  if (!values.sheet && !values.still && values.clip === undefined) {
    throw new Error('say what to export: --sheet, --still or --clip <mp4|webm|gif>');
  }
  if (!values.all && positionals.length === 0) throw new Error('name a look, or --all');
  return {
    addresses: positionals,
    all: values.all,
    sheet: values.sheet,
    still: values.still,
    clip: /** @type {keyof typeof CLIPS | undefined} */ (values.clip),
    size: Number(values.size),
    fps: values.fps === undefined ? undefined : Number(values.fps),
    width: Number(values.width),
    height: Number(values.height),
    at: values.at === undefined ? undefined : Number(values.at),
    theme: /** @type {'dark' | 'light'} */ (values.theme),
    clear: values.clear,
    out: resolve(values.out),
  };
}

/** A sheet's frames a second, and a clip's. */
export const SHEET_FPS = 16;
export const CLIP_FPS = 30;

/**
 * Writes `frames` (PNG bytes, in order) as one clip through ffmpeg, the one place it is run.
 * @param {Buffer[]} frames
 * @param {{ fps: number, format: keyof typeof CLIPS, file: string }} how
 */
export function writeClip(frames, { fps, format, file }) {
  return new Promise((done, failed) => {
    const ffmpeg = spawn(
      'ffmpeg',
      ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-']
        .concat(CLIPS[format])
        .concat(file),
      { stdio: ['pipe', 'inherit', 'inherit'] }
    );
    ffmpeg.on('error', () => failed(new Error('a clip needs ffmpeg on the PATH')));
    ffmpeg.on('close', (code) => (code === 0 ? done(file) : failed(new Error(`ffmpeg ${code}`))));
    for (const frame of frames) ffmpeg.stdin.write(frame);
    ffmpeg.stdin.end();
  });
}

/**
 * The looks an ask names: each named one, or every look of the catalog.
 * @param {(name: string, ...args: unknown[]) => Promise<any>} ask
 * @param {{ addresses: string[], all: boolean }} wanted
 * @returns {Promise<{ address: string, name: string, alone: boolean }[]>}
 */
export async function looksOf(ask, { addresses, all }) {
  if (!all) return Promise.all(addresses.map((address) => ask('look', address)));
  const catalog = await ask('catalog');
  return Promise.all(
    catalog.flatMap((/** @type {any} */ stage) =>
      Object.keys(stage.looks).map((look) => ask('look', `${stage.id}/${look}`))
    )
  );
}

/** Runs one ask, writing its files; returns their paths. */
export async function exportLooks(/** @type {ReturnType<typeof parseAsk>} */ wanted) {
  await mkdir(wanted.out, { recursive: true });
  return withCapture(async (ask, errors) => {
    const chosen = await looksOf(ask, wanted);
    /** @type {string[]} */
    const written = [];
    const write = async (/** @type {string} */ name, /** @type {string | Buffer} */ bytes) => {
      const file = join(wanted.out, name);
      await writeFile(file, bytes);
      written.push(file);
    };
    for (const look of chosen) {
      if (wanted.sheet && (look.alone || !wanted.all)) {
        const sheet = await ask('sheet', look.address, {
          size: wanted.size,
          fps: wanted.fps ?? SHEET_FPS,
          theme: wanted.theme,
        });
        await write(`${sheet.name}.png`, bytesOf(sheet.png));
        await write(`${sheet.name}.json`, `${JSON.stringify(sheet.data, null, 2)}\n`);
      }
      const scene = {
        width: wanted.width,
        height: wanted.height,
        theme: wanted.theme,
        clear: wanted.clear,
      };
      if (wanted.still) {
        const still = await ask('still', look.address, { ...scene, at: wanted.at });
        await write(`${look.name}-still.png`, bytesOf(still));
      }
      if (wanted.clip) {
        const fps = wanted.fps ?? CLIP_FPS;
        const frames = await ask('frames', look.address, { ...scene, fps });
        const file = join(wanted.out, `${look.name}.${wanted.clip}`);
        await writeClip(frames.map(bytesOf), { fps, format: wanted.clip, file });
        written.push(file);
      }
      if (errors.length > 0) throw new Error(`${look.address} logged: ${errors.join('; ')}`);
    }
    return written;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    for (const file of await exportLooks(parseAsk(process.argv.slice(2)))) console.log(file);
  } catch (error) {
    console.error(/** @type {Error} */ (error).message);
    process.exit(1);
  }
}
