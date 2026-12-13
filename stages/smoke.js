// @ts-check
/** How smoke is shown: a plume from a cottage's chimney, and a puff thrown up off the ground. */
import {
  BoxGeometry,
  ConeGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  Vector2,
  Vector3,
} from 'three';

import { createSmoke } from '../effects/smoke.js';
import { disposeAll, ground, matte } from '../player/set.js';

/** The top of the chimney, where the plume starts. */
const CHIMNEY = [0.25, 2.9, -0.3];
/** Where the puff look's puff goes up, on the grass before the cottage. */
const YARD = [1.9, 0.45, 1.6];

/** The set: a cottage with a chimney and a lit window, trees in an arc behind it. */
function cottageSet(/** @type {boolean} */ light) {
  const set = new Group();
  const walls = new Mesh(new BoxGeometry(2.2, 1.4, 1.7), matte(light ? '#e3d6c0' : '#7a7064'));
  walls.position.set(-0.4, 0.7, 0);
  const gable = new Shape([new Vector2(-1.05, 0), new Vector2(1.05, 0), new Vector2(0, 0.95)]);
  const roof = new Mesh(
    new ExtrudeGeometry(gable, { depth: 2.5, bevelEnabled: false })
      .translate(0, 0, -1.25)
      .rotateY(Math.PI / 2),
    matte(light ? '#b0583f' : '#5a3027')
  );
  roof.position.set(-0.4, 1.4, 0);
  const chimney = new Mesh(new BoxGeometry(0.36, 1.2, 0.36), matte(light ? '#8a8379' : '#4a4744'));
  chimney.position.set(0.25, 2.25, -0.3);
  const door = new Mesh(new BoxGeometry(0.42, 0.78, 0.05), matte('#4a3324'));
  door.position.set(-0.85, 0.39, 0.86);
  const pane = new Mesh(
    new BoxGeometry(0.45, 0.4, 0.05),
    new MeshStandardMaterial({
      color: '#2b1d10',
      emissive: '#ffb45a',
      emissiveIntensity: light ? 0.5 : 2.2,
    })
  );
  pane.position.set(0.1, 0.8, 0.86);
  set.add(walls, roof, chimney, door, pane);
  const pine = matte(light ? '#5f7a52' : '#17211f');
  for (let i = 0; i < 18; i += 1) {
    const a = Math.PI * (1.08 + (i / 17) * 0.84) + Math.sin(i * 7.3) * 0.05;
    const r = 6.5 + (i % 5) * 1.7;
    const tree = new Mesh(new ConeGeometry(0.8 + (i % 3) * 0.25, 2.8 + (i % 4) * 0.6, 7), pine);
    tree.position.set(Math.cos(a) * r, 1.4 + (i % 4) * 0.3, Math.sin(a) * r);
    set.add(tree);
  }
  return set;
}

/** A plume look: the preset rising from the chimney, seen from across the yard. */
const plume = (
  /** @type {'plume' | 'steam' | 'black'} */ preset,
  /** @type {import('../player/show.js').View} */ sheet,
  /** @type {number} */ warm
) => ({
  options: { preset },
  camera: { from: [-2.2, 2.4, 10.2], at: [1, 3.6, 0], fov: 45 },
  sheet,
  seconds: 3,
  loop: true,
  warm,
  use: `import { createSmoke } from './smoke.js';

const smoke = createSmoke(scene, { preset: '${preset}' });
smoke.object.position.set(0.3, 2.9, 0); // the top of the chimney

// every frame, with the seconds since the last one:
smoke.update(dt);`,
});

/** @type {import('../player/show.js').Stage} */
export default {
  id: 'smoke',
  title: 'Smoke',
  blurb:
    'A plume rising from a chimney, a vent or a wreck, and puffs on demand for a landing or a vanishing act, each puff shaded like a lit volume, all in one draw call.',
  tags: ['smoke'],
  looks: {
    plume: plume('plume', { from: [1.35, 2.7, 6.5], at: [1.35, 2.7, 0], fov: 40 }, 9),
    steam: {
      ...plume('steam', { from: [0.25, 2, 4.6], at: [0.25, 2, 0], fov: 40 }, 5),
      says: 'white and quick, from a kettle or a vent',
    },
    black: {
      ...plume('black', { from: [1.5, 3.3, 7.8], at: [1.5, 3.3, 0], fov: 40 }, 10),
      says: 'thick and dark, from something burning',
    },
    puff: {
      says: 'a burst on demand: a landing, a shot, something vanishing',
      options: { preset: 'plume', puffs: 0 },
      camera: { from: [0.4, 2, 8.4], at: [1.2, 1.5, 0], fov: 45 },
      sheet: { from: [0.25, 0.55, 3.6], at: [0.25, 0.55, 0], fov: 40 },
      seconds: 4,
      loop: false,
      use: `import { createSmoke } from './smoke.js';

const smoke = createSmoke(scene, { puffs: 0 }); // puffs alone, no plume

// a puff anywhere in the world, say where a crate vanished:
smoke.puff(crate.position, 12);

smoke.update(dt);`,
    },
  },
  build({ scene, look, options, theme, clear, lights }) {
    const light = theme === 'light';
    const props = [];
    if (!clear) {
      // The cottage stands far enough back that the fog and the light are set for its distance.
      if (scene.fog) Object.assign(scene.fog, { near: 12, far: 34 });
      lights.sky.color.set(light ? '#f4f8ff' : '#4a5a8a');
      lights.sky.intensity = light ? 2 : 1.3;
      lights.sun.color.set(light ? '#fff4e0' : '#a9bbe6');
      lights.sun.intensity = light ? 2.6 : 1.5;
      props.push(ground(light ? '#9aa57a' : '#1d2529'), cottageSet(light));
      scene.add(...props);
    }
    const smoke = createSmoke(scene, { ...options, seed: 3 });
    if (!clear) smoke.object.position.fromArray(CHIMNEY);
    const burst = new Vector3();
    return {
      update(dt) {
        smoke.update(dt);
      },
      play() {
        smoke.puff(clear ? burst.set(0, 0.3, 0) : burst.fromArray(YARD), 12);
      },
      // A tap on the ground puffs smoke there.
      tap({ ground: point }) {
        if (point) smoke.puff(burst.copy(point).setY(0.3), 12);
      },
      dispose() {
        smoke.dispose();
        disposeAll(props);
      },
    };
  },
};
