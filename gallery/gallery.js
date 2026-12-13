// @ts-check
/**
 * The gallery's grid: every look a card, drawn live. One renderer draws them all, a card at a
 * time, and each card copies its picture, so thirty looks cost one WebGL context; only the cards
 * on screen move, and none while a look is open in the detail.
 */
import { makeRenderer, openShow } from '../player/show.js';
import { loadStages } from '../stages/index.js';
import { detailOpen, showDetail } from './detail.js';

/** A card's pixels to its CSS pixels: sharp enough on a phone, cheap enough for nine at once. */
const RATIO = Math.min(devicePixelRatio, 1.5);
/** A visitor who asked for less motion sees each card still, and moving under the pointer. */
const STILL = matchMedia('(prefers-reduced-motion: reduce)').matches;

const byId = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));

const stages = await loadStages();
const renderer = makeRenderer();

/**
 * @typedef {object} Card
 * @property {import('../player/show.js').Stage} stage
 * @property {string} look
 * @property {HTMLLIElement} item
 * @property {HTMLCanvasElement} canvas
 * @property {string} words What a search reads.
 * @property {import('../player/show.js').Show | null} show
 * @property {boolean} seen Whether it is on screen.
 * @property {boolean} drawn
 */

/** @returns {Card} */
function cardOf(
  /** @type {import('../player/show.js').Stage} */ stage,
  /** @type {string} */ look
) {
  const item = document.createElement('li');
  item.className = 'card';
  const link = document.createElement('a');
  link.href = `#${stage.id}/${look}`;
  const canvas = document.createElement('canvas');
  const name = document.createElement('div');
  name.className = 'name';
  const title = document.createElement('strong');
  title.textContent = stage.title;
  const said = document.createElement('span');
  said.textContent = look === stage.id ? '' : look;
  name.append(title, said);
  link.append(canvas, name);
  item.append(link);
  const words = [stage.title, look, stage.blurb, ...stage.tags].join(' ').toLowerCase();
  return { stage, look, item, canvas, words, show: null, seen: false, drawn: false };
}

const cards = stages.flatMap((stage) =>
  Object.keys(stage.looks).map((look) => cardOf(stage, look))
);
byId('grid').append(...cards.map((card) => card.item));
byId('count').textContent =
  `${stages.length} effects in ${cards.length} looks for three.js. One file each.`;

// The filters: a search over each card's words, and one tag at a time.
const search = /** @type {HTMLInputElement} */ (byId('search'));
let tag = '';
function filter() {
  const wanted = search.value.trim().toLowerCase();
  let shown = 0;
  for (const card of cards) {
    const keep = card.words.includes(wanted) && (tag === '' || card.stage.tags.includes(tag));
    card.item.hidden = !keep;
    if (keep) shown += 1;
  }
  byId('none').hidden = shown > 0;
}
search.addEventListener('input', filter);
for (const name of [...new Set(stages.flatMap((stage) => stage.tags))].sort()) {
  const button = document.createElement('button');
  button.textContent = name;
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    tag = tag === name ? '' : name;
    for (const other of byId('tags').children) {
      other.setAttribute('aria-pressed', String(other.textContent === tag));
    }
    filter();
  });
  byId('tags').append(button);
}

const watcher = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      const card = cards.find((c) => c.canvas === entry.target);
      if (card) card.seen = entry.isIntersecting;
    }
  },
  { rootMargin: '80px' }
);
for (const card of cards) watcher.observe(card.canvas);

/** @type {Card | undefined} */
let pointed;
for (const card of cards) {
  card.item.addEventListener('pointerenter', () => (pointed = card));
  card.item.addEventListener('pointerleave', () => (pointed = undefined));
}

/** Opens a card's show at its steady state; a still card waits partway through its turn. */
function opened(/** @type {Card} */ card) {
  const show = openShow(renderer, card.stage, card.look);
  show.update(show.look.warm ?? 0);
  if (STILL) {
    if (!show.look.loop) show.play();
    show.update(show.look.seconds / (show.look.loop ? 2 : 3));
  }
  return show;
}

let last = performance.now();
function frame(/** @type {number} */ now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (detailOpen()) return;
  let opening = false;
  for (const card of cards) {
    if (!card.seen || card.item.hidden) continue;
    if (!card.show) {
      // A new show compiles its shaders: one a frame, so the page never stalls on a screenful.
      if (opening) continue;
      opening = true;
      card.show = opened(card);
    } else if (STILL && card.drawn && card !== pointed) continue;
    else card.show.run(dt);
    const width = Math.round(card.canvas.clientWidth * RATIO);
    const height = Math.round((width * 3) / 4);
    if (width === 0) continue;
    if (card.canvas.width !== width || card.canvas.height !== height) {
      card.canvas.width = width;
      card.canvas.height = height;
    }
    card.show.render(width, height);
    /** @type {CanvasRenderingContext2D} */ (card.canvas.getContext('2d')).drawImage(
      renderer.domElement,
      0,
      0
    );
    card.drawn = true;
  }
}
requestAnimationFrame(frame);

/** The look the address bar names, `#fire/torch`, shown in the detail; none closes it. */
function route() {
  const [id, look] = decodeURIComponent(location.hash.slice(1)).split('/');
  const stage = stages.find((s) => s.id === id);
  showDetail(
    stage ? { stage, look: stage.looks[look] ? look : Object.keys(stage.looks)[0] } : null
  );
}
addEventListener('hashchange', route);
route();
