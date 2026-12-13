// @ts-check
/** How hits are shown: blows landing on a straw training dummy in a ring of stones. */
import { CylinderGeometry, Group, Mesh, Raycaster, SphereGeometry, Vector3 } from 'three';

import { createHits } from '../effects/hit.js';
import { disposeAll, ground, matte, rock } from '../player/set.js';

/** The dummy: a straw body and head on a post, with a crossbar for arms. */
function strawDummy(/** @type {boolean} */ light) {
  const straw = matte(light ? '#d9b866' : '#9c8248');
  const wood = matte(light ? '#8a5a35' : '#5e3f27');
  const dummy = new Group();
  const post = new Mesh(new CylinderGeometry(0.06, 0.08, 2.2, 8), wood);
  post.position.y = 1.1;
  const body = new Mesh(new CylinderGeometry(0.34, 0.3, 0.95, 10), straw);
  body.position.y = 1.25;
  const head = new Mesh(new SphereGeometry(0.24, 12, 8), straw);
  head.position.y = 2.0;
  const arms = new Mesh(new CylinderGeometry(0.07, 0.07, 1.5, 8), wood);
  arms.rotation.z = Math.PI / 2;
  arms.position.y = 1.55;
  const belt = new Mesh(new CylinderGeometry(0.35, 0.35, 0.08, 10), wood);
  belt.position.y = 1.1;
  dummy.add(post, body, head, arms, belt);
  return dummy;
}

/** The ring of stones round the dummy. */
function stoneRing(/** @type {boolean} */ light) {
  const ring = new Group();
  const stone = matte(light ? '#9a958a' : '#4a4c57');
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    const piece = rock(0.22 + (i % 3) * 0.05, stone);
    piece.position.set(Math.cos(a) * 3.2, 0.08, Math.sin(a) * 3.2 - 0.5);
    ring.add(piece);
  }
  return ring;
}

/** A hit look: one preset, seen from where the blows land, for `seconds` from flash to gone. */
const hitLook = (
  /** @type {'spark' | 'magic' | 'slash'} */ preset,
  /** @type {number} */ seconds,
  /** @type {number} */ distance,
  /** @type {string} */ says
) => ({
  says,
  options: { preset },
  camera: { from: [1.2, 1.9, 4.6], at: [0, 1.25, 0], fov: 40 },
  sheet: { from: [0, 0, distance], at: [0, 0, 0], fov: 40 },
  seconds,
  loop: false,
  use: `import { createHits } from './hit.js';

const hits = createHits(scene, { preset: '${preset}' }); // a pool, made once

// where a sword meets a shield, with the shield's normal there:
hits.hit(contact.point, { normal: contact.normal });

// every frame, with the seconds since the last one:
hits.update(dt);`,
});

/** @type {import('../player/show.js').Stage} */
export default {
  id: 'hit',
  title: 'Impact hits',
  blurb:
    'The flash where a blow lands: a four pointed star, a ring, sparks thrown off the surface and a crescent cut for blades, each style a pool drawn in one call.',
  tags: ['combat'],
  looks: {
    spark: hitLook('spark', 0.5, 3.6, 'steel on steel: a flash, a star, a ring and falling sparks'),
    magic: hitLook('magic', 1.3, 3.4, 'a spell landing: a ring and motes that drift up'),
    slash: hitLook('slash', 0.4, 3.3, 'a blade: a crescent cut and a spray of sparks'),
  },
  build({ scene, camera, options, theme, clear, lights }) {
    const light = theme === 'light';
    const props = [];
    const dummy = strawDummy(light);
    if (!clear) {
      // The demo's light: brighter than the night's, so the dummy reads under the flashes.
      if (scene.fog) Object.assign(scene.fog, { near: 9, far: 26 });
      lights.sky.color.set(light ? '#ffffff' : '#56609a');
      lights.sky.intensity = light ? 2.2 : 1.7;
      lights.sun.color.set(light ? '#fff4e2' : '#c2c9ff');
      lights.sun.intensity = light ? 2.4 : 1.8;
      props.push(ground(light ? '#a9b48a' : '#23262e'), dummy, stoneRing(light));
      scene.add(...props);
    }
    const hits = createHits(scene, { ...options, seed: 5 });

    let clock = 0;
    // Each hit makes the dummy rock back a little.
    let wobble = 0;
    const strike = (
      /** @type {import('three').Vector3Like} */ point,
      /** @type {import('three').Vector3Like} */ normal = undefined
    ) => {
      hits.hit(point, { normal });
      wobble = Math.min(1, wobble + 0.5);
    };

    // Blows land on the side of the dummy the camera sees, each somewhere new but the same every run.
    let seed = 7;
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const blow = () => {
      const a = (next() - 0.5) * 1.6 + Math.atan2(camera.position.x, camera.position.z);
      const y = 1.0 + next() * 1.05;
      const r = y > 1.8 ? 0.26 : 0.34;
      const normal = new Vector3(Math.sin(a), 0.15, Math.cos(a)).normalize();
      strike(new Vector3(Math.sin(a) * r, y, Math.cos(a) * r), normal);
    };

    const caster = new Raycaster();
    const centre = new Vector3();
    return {
      update(dt) {
        clock += dt;
        hits.update(dt);
        wobble *= Math.exp(-dt * 6);
        dummy.rotation.x = -Math.sin(clock * 18) * wobble * 0.06;
      },
      // Alone, a hit lands at the middle and its sparks fly every way.
      play() {
        if (clear) strike(centre);
        else blow();
      },
      // A tap on the dummy or the ground lands a hit there, its sparks flying off the surface.
      tap({ ray }) {
        caster.ray.copy(ray);
        const [first] = caster.intersectObjects(props, true);
        if (!first) return strike(ray.closestPointToPoint(centre, new Vector3()));
        const normal = first.face?.normal.clone().transformDirection(first.object.matrixWorld);
        strike(first.point, normal);
      },
      dispose() {
        hits.dispose();
        disposeAll(clear ? [dummy] : props);
      },
    };
  },
};
