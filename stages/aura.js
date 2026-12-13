// @ts-check
/** How an aura is shown: under a robed figure on a stone dais, in a ring of standing stones. */
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  SphereGeometry,
} from 'three';

import { createAura } from '../effects/aura.js';
import { disposeAll, ground, matte } from '../player/set.js';

/** Seconds between the pulses the aura sends on its own. */
const BEAT = 2;
/** The top of the dais, where the figure and the aura stand. */
const DAIS = 0.16;

/** The set: a round dais and seven standing stones round it. */
function daisSet(/** @type {boolean} */ light) {
  const set = new Group();
  const stone = matte(light ? '#b4ada0' : '#3e4250');
  const dais = new Mesh(new CylinderGeometry(1.7, 1.85, DAIS, 24), stone);
  dais.position.y = DAIS / 2;
  set.add(dais);
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    const pillar = new Mesh(new BoxGeometry(0.4, 1.4 + (i % 3) * 0.35, 0.3), stone);
    pillar.position.set(Math.cos(a) * 3.4, 0.7, Math.sin(a) * 3.4 - 0.6);
    pillar.rotation.y = -a;
    set.add(pillar);
  }
  return set;
}

/** The figure: a robe, a head under a hood, and a staff with a gem that turns. */
function robedFigure(/** @type {boolean} */ light) {
  const figure = new Group();
  const robe = new Mesh(new ConeGeometry(0.34, 1.1, 10), matte(light ? '#e9e2d0' : '#cfc6b2'));
  robe.position.y = 0.71;
  const head = new Mesh(new SphereGeometry(0.17, 14, 10), matte('#e8c4a0'));
  head.position.y = 1.36;
  const hood = new Mesh(new ConeGeometry(0.22, 0.42, 10), matte(light ? '#8c6a4a' : '#6d543c'));
  hood.position.y = 1.58;
  const staff = new Mesh(new CylinderGeometry(0.025, 0.025, 1.6, 6), matte('#6b4a2e'));
  staff.position.set(0.32, 0.95, 0.05);
  const gem = new Mesh(new OctahedronGeometry(0.08), new MeshBasicMaterial({ color: '#ffffff' }));
  gem.position.set(0.32, 1.8, 0.05);
  figure.add(robe, head, hood, staff, gem);
  return { figure, gem };
}

/** An aura look: one preset, a pulse rolling out every other second. */
const auraLook = (/** @type {'heal' | 'arcane' | 'frost'} */ preset) => ({
  options: { preset },
  camera: { from: [0.3, 2.3, 5], at: [0, 1.15, 0], fov: 40 },
  sheet: { from: [0, 2.2, 3.9], at: [0, 1.3, 0], fov: 40 },
  seconds: BEAT,
  loop: true,
  // A pulse has just gone out as the turn starts, so a sheet holds one whole.
  warm: 2.45,
  use: `import { createAura } from './aura.js';

const aura = createAura(hero, { preset: '${preset}' }); // added to the hero, it follows them
aura.pulse(); // a spell lands

// every frame, with the seconds since the last one:
aura.update(dt);

// when the effect ends:
aura.hide();`,
});

/** @type {import('../player/show.js').Stage} */
export default {
  id: 'aura',
  title: 'Magic aura',
  blurb:
    'A turning circle of runes on the ground, a column of light, motes rising round it and ribbons spiralling up, with a wave that rolls out on a pulse, all moved on the GPU.',
  tags: ['magic'],
  looks: {
    heal: auraLook('heal'),
    arcane: auraLook('arcane'),
    frost: auraLook('frost'),
  },
  build({ scene, options, theme, clear, lights }) {
    const light = theme === 'light';
    const props = [];
    const { figure, gem } = robedFigure(light);
    if (!clear) {
      // The demo's light: enough at night to read the figure and the stones behind it.
      if (scene.fog) Object.assign(scene.fog, { near: 10, far: 28 });
      lights.sky.color.set(light ? '#ffffff' : '#4a5690');
      lights.sky.intensity = light ? 2.2 : 1.3;
      lights.sun.color.set(light ? '#fff6e6' : '#aebcff');
      lights.sun.intensity = light ? 2.4 : 1.2;
      props.push(ground(light ? '#a3ad8c' : '#1d222c'), daisSet(light), figure);
      scene.add(...props);
    }
    const aura = createAura(scene, { ...options, seed: 4 });
    aura.object.position.y = clear ? 0 : DAIS + 0.01;

    let clock = 0;
    let beat = 0.5;
    let tapped = -10;
    let shown = true;
    let hop = 0;
    return {
      update(dt) {
        clock += dt;
        // A pulse on every beat while nobody taps.
        if (clock >= beat) {
          beat += BEAT;
          if (clock - tapped > 3) aura.pulse();
        }
        aura.update(dt);
        // The figure hops on a tapped pulse and bobs between them; its gem turns.
        hop = Math.max(0, hop - dt * 3);
        figure.position.y = DAIS + Math.sin(hop * Math.PI) * 0.12 + Math.sin(clock * 2) * 0.02;
        gem.rotation.y += dt * 2;
      },
      // A tap sends a pulse; two quick taps hide the aura or show it again.
      tap() {
        if (clock - tapped < 0.3) {
          shown = !shown;
          if (shown) aura.show();
          else aura.hide();
        } else {
          aura.pulse();
          hop = 1;
        }
        tapped = clock;
      },
      dispose() {
        aura.dispose();
        disposeAll(clear ? [figure] : props);
      },
    };
  },
};
