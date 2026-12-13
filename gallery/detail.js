// @ts-check
/**
 * The gallery's detail: one look large and live on a renderer of its own, turned by a drag and
 * played with by a tap, with its looks, its scenes (night, day, or alone on a clear ground), the
 * lines that put it in a game and its exports.
 */
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { pictureOf, spriteSheet } from '../player/frames.js';
import { fileUrl } from '../player/links.js';
import { fileName } from '../player/names.js';
import { frameCount } from '../player/sheet.js';
import { makeRenderer, openShow, REST } from '../player/show.js';
import { pngOf, save } from './save.js';

const byId = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const dialog = /** @type {HTMLDialogElement} */ (byId('detail'));
const canvas = /** @type {HTMLCanvasElement} */ (byId('live'));
const said = byId('said');
const sizes = /** @type {HTMLSelectElement} */ (byId('size'));
const rates = /** @type {HTMLSelectElement} */ (byId('fps'));

/** A sheet's frame sizes and rates on offer, and the one chosen first. */
const SIZES = { each: [64, 128, 256, 512], first: 256 };
const RATES = { each: [8, 12, 16, 24, 30], first: 16 };
/** Seconds of a loop a clip holds. */
const CLIP_SECONDS = 4;
/** The clip formats a browser may record, the best first. */
const CLIP_TYPES = ['video/webm;codecs=vp9', 'video/webm', 'video/mp4'];

for (const [select, { each, first }, unit] of /** @type {const} */ ([
  [sizes, SIZES, ' px'],
  [rates, RATES, ''],
])) {
  for (const value of each)
    select.add(new Option(`${value}${unit}`, String(value), false, value === first));
}

/** @type {import('three').WebGLRenderer | undefined} */
let renderer;
/** @type {{ stage: import('../player/show.js').Stage, look: string } | null} */
let shown = null;
/** @type {'dark' | 'light' | 'clear'} */
let scene = 'dark';
/** @type {import('../player/show.js').Show | undefined} */
let show;
/** @type {OrbitControls | undefined} */
let controls;
/** The sheet last made: its links' addresses, freed when the next is made. */
let sheetUrls = /** @type {string[]} */ ([]);
let flipTimer = 0;

/** Whether a look is open, which stills the grid. */
export const detailOpen = () => dialog.open;

/** Opens the look on the live canvas, in the scene chosen. */
function restart() {
  if (!shown) return;
  renderer ??= makeRenderer(canvas);
  show?.dispose();
  controls?.dispose();
  const clear = scene === 'clear';
  show = openShow(renderer, shown.stage, shown.look, { theme: clear ? 'dark' : scene, clear });
  show.update(show.look.warm ?? 0);
  controls = new OrbitControls(show.camera, canvas);
  controls.target.copy(show.target);
  controls.enableDamping = true;
  controls.update();
  byId('detail').querySelector('.stagebox')?.classList.toggle('clear', clear);
}

/** Writes the panel for the look shown: its words, its looks, its scenes, its lines and links. */
function describe() {
  if (!shown) return;
  const { stage, look } = shown;
  const said = stage.looks[look];
  byId('detail-title').textContent = stage.title;
  byId('blurb').textContent = said.says ? `${stage.blurb} This look: ${said.says}.` : stage.blurb;
  byId('use').textContent = said.use;
  /** @type {HTMLAnchorElement} */ (byId('source')).href = fileUrl(`effects/${stage.id}.js`);
  /** @type {HTMLAnchorElement} */ (byId('options')).href = fileUrl(`effects/${stage.id}.md`);
  byId('looks').replaceChildren(
    ...Object.keys(stage.looks).map((name) => {
      const link = document.createElement('a');
      link.className = 'button';
      link.href = `#${stage.id}/${name}`;
      link.textContent = name;
      if (name === look) link.setAttribute('aria-current', 'true');
      return link;
    })
  );
  const alone = said.alone !== false;
  if (!alone && scene === 'clear') scene = 'dark';
  for (const button of dialog.querySelectorAll('[data-scene]')) {
    const name = /** @type {HTMLElement} */ (button).dataset.scene;
    button.setAttribute('aria-pressed', String(name === scene));
    /** @type {HTMLButtonElement} */ (button).disabled = name === 'clear' && !alone;
  }
  /** @type {HTMLButtonElement} */ (byId('sheet')).disabled = !alone;
  say(alone ? '' : 'A whole-scene look has no sprite sheet: export a clip or a still.');
  byId('made').hidden = true;
}

function say(/** @type {string} */ words) {
  said.textContent = words;
}

/**
 * Shows a look in the detail, or closes it.
 * @param {{ stage: import('../player/show.js').Stage, look: string } | null} wanted
 */
export function showDetail(wanted) {
  shown = wanted;
  if (!wanted) {
    if (dialog.open) dialog.close();
    return;
  }
  if (!dialog.open) dialog.showModal();
  describe();
  restart();
}

dialog.addEventListener('close', () => {
  show?.dispose();
  controls?.dispose();
  show = undefined;
  clearInterval(flipTimer);
  // Closed by the Escape key, the address still names the look: clear it without a jump.
  if (location.hash.length > 1) history.pushState('', '', location.pathname + location.search);
});

for (const button of dialog.querySelectorAll('[data-scene]')) {
  button.addEventListener('click', () => {
    scene = /** @type {typeof scene} */ (/** @type {HTMLElement} */ (button).dataset.scene);
    describe();
    restart();
  });
}

// A press that does not drag is a tap on the effect.
let pressed = /** @type {{ x: number, y: number } | null} */ (null);
canvas.addEventListener('pointerdown', (e) => (pressed = { x: e.clientX, y: e.clientY }));
canvas.addEventListener('pointerup', (e) => {
  if (!pressed || Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 8) return;
  const box = canvas.getBoundingClientRect();
  show?.tap((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
});

/** Draws the live frame at the canvas's size on screen. */
function draw() {
  if (!show) return;
  const ratio = Math.min(devicePixelRatio, 2);
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  if (width > 0 && height > 0) show.render(width, height);
}

let last = performance.now();
function frame(/** @type {number} */ now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (!show) return;
  show.run(dt);
  controls?.update();
  draw();
}
requestAnimationFrame(frame);

byId('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText(byId('use').textContent ?? '');
  say('Copied.');
});

/** Plays a sheet's frames on the small canvas, as an engine would. */
function flip(/** @type {HTMLCanvasElement} */ sheet, /** @type {any} */ data) {
  const flipbook = /** @type {HTMLCanvasElement} */ (byId('flip'));
  const frames = Object.values(data.frames).map((/** @type {any} */ f) => f.frame);
  flipbook.width = frames[0].w;
  flipbook.height = frames[0].h;
  const context = /** @type {CanvasRenderingContext2D} */ (flipbook.getContext('2d'));
  let at = 0;
  clearInterval(flipTimer);
  flipTimer = setInterval(() => {
    const cell = frames[at % frames.length];
    context.clearRect(0, 0, cell.w, cell.h);
    context.drawImage(sheet, cell.x, cell.y, cell.w, cell.h, 0, 0, cell.w, cell.h);
    at += 1;
  }, 1000 / data.meta.threefx.fps);
}

byId('sheet').addEventListener('click', async () => {
  if (!shown || !renderer) return;
  const { stage, look } = shown;
  const size = Number(sizes.value);
  const fps = Number(rates.value);
  say(`Drawing ${frameCount(stage.looks[look], fps).count} frames…`);
  await new Promise((painted) => setTimeout(painted, 30));
  const sheet = spriteSheet(renderer, stage, look, {
    size,
    fps,
    theme: scene === 'light' ? 'light' : 'dark',
  });
  for (const url of sheetUrls) URL.revokeObjectURL(url);
  const data = new Blob([`${JSON.stringify(sheet.data, null, 2)}\n`], { type: 'application/json' });
  sheetUrls = [URL.createObjectURL(await pngOf(sheet.canvas)), URL.createObjectURL(data)];
  for (const [id, url, ending] of /** @type {const} */ ([
    ['sheet-png', sheetUrls[0], 'png'],
    ['sheet-json', sheetUrls[1], 'json'],
  ])) {
    const link = /** @type {HTMLAnchorElement} */ (byId(id));
    link.href = url;
    link.download = `${sheet.name}.${ending}`;
  }
  byId('made').hidden = false;
  flip(sheet.canvas, sheet.data);
  const { frames, columns, rows } = sheet.data.meta.threefx;
  say(
    `${frames} frames of ${size} px, ${columns} by ${rows}, transparent. The JSON says where each sits.`
  );
});

byId('still').addEventListener('click', async () => {
  if (!shown || !renderer || !show) return;
  draw();
  save(await pngOf(pictureOf(renderer)), `${fileName(shown.stage.id, shown.look)}.png`);
  say('Saved the frame as you see it.');
});

byId('clip').addEventListener('click', () => {
  if (!shown || !show) return;
  const type = CLIP_TYPES.find((t) => globalThis.MediaRecorder?.isTypeSupported(t));
  if (!type) return say('This browser records no video. The command line does: see the README.');
  const { look } = show;
  const seconds = look.loop ? CLIP_SECONDS : look.seconds + REST;
  const name = `${fileName(shown.stage.id, shown.look)}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
  const recorder = new MediaRecorder(canvas.captureStream(30), {
    mimeType: type,
    videoBitsPerSecond: 8_000_000,
  });
  /** @type {Blob[]} */
  const parts = [];
  recorder.addEventListener('dataavailable', (e) => parts.push(e.data));
  recorder.addEventListener('stop', () => {
    save(new Blob(parts, { type }), name);
    say(`Saved ${seconds.toFixed(1)} seconds as you saw them.`);
  });
  if (!look.loop) show.play();
  recorder.start();
  say(`Recording ${seconds.toFixed(1)} seconds…`);
  setTimeout(() => recorder.stop(), seconds * 1000);
});
