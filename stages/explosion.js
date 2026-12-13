// @ts-check
/** How an explosion is shown: a blast in a yard of crates and barrels before a low wall. */
import { BoxGeometry, CylinderGeometry, Group, Mesh, Vector3 } from 'three';

import { createExplosions } from '../effects/explosion.js';
import { disposeAll, ground, matte } from '../player/set.js';

/** The set: crates, barrels and a wall of stone blocks behind them. */
function yardSet(/** @type {boolean} */ light) {
  const set = new Group();
  const wood = matte(light ? '#a8743f' : '#6b4a2c');
  const metal = matte(light ? '#b5452f' : '#7a2a1f');
  const stone = matte(light ? '#a59c8d' : '#4a4650');
  for (const [x, z, s, r] of [
    [-3.2, -0.6, 0.9, 0.3],
    [-2.4, -1.4, 0.7, 0.8],
    [-3, -1.6, 0.6, 0.1],
    [3.1, 0.2, 0.8, 0.5],
  ]) {
    const crate = new Mesh(new BoxGeometry(s, s, s), wood);
    crate.position.set(x, s / 2, z);
    crate.rotation.y = r;
    set.add(crate);
  }
  for (const [x, z] of [
    [2.5, -1.2],
    [3.2, -1.7],
    [-1.9, 1.4],
  ]) {
    const barrel = new Mesh(new CylinderGeometry(0.32, 0.32, 0.9, 12), metal);
    barrel.position.set(x, 0.45, z);
    set.add(barrel);
  }
  for (let i = 0; i < 12; i += 1) {
    const block = new Mesh(new BoxGeometry(1.25, 0.9 + (i % 3) * 0.2, 0.6), stone);
    block.position.set(-7.2 + i * 1.3, 0.45, -4.5 - (i % 2) * 0.15);
    block.rotation.y = (i % 3) * 0.04;
    set.add(block);
  }
  return set;
}

/** @type {import('../player/show.js').Stage} */
export default {
  id: 'explosion',
  title: 'Explosion',
  blurb:
    'A blast: a flash, a rolling fireball, smoke, sparks and embers, a shockwave racing across the ground, a scorch mark, dust and bouncing debris that glows as it cools, from a fixed pool at any size.',
  tags: ['fire', 'smoke', 'combat'],
  looks: {
    explosion: {
      camera: { from: [0.6, 3, 8.6], at: [0, 1.4, 0], fov: 45 },
      sheet: { from: [0, 2.2, 7.8], at: [0, 1.75, 0], fov: 40 },
      seconds: 4.4,
      loop: false,
      use: `import { createExplosions } from './explosion.js';

const explosions = createExplosions(scene); // a pool, made once

// a barrel goes up:
explosions.explode(barrel.position, 1.2);

// every frame, with the seconds since the last one:
explosions.update(dt);`,
    },
  },
  build({ scene, theme, clear, lights }) {
    const light = theme === 'light';
    const props = [];
    if (!clear) {
      // The yard is wide, so the fog starts past its wall and the night is lit enough to read it.
      if (scene.fog) Object.assign(scene.fog, { near: 14, far: 36 });
      lights.sky.color.set(light ? '#fff8ea' : '#5b5a9a');
      lights.sky.intensity = light ? 2.2 : 1;
      lights.sun.color.set(light ? '#fff1d6' : '#b9a8ff');
      lights.sun.intensity = light ? 2.6 : 0.8;
      props.push(ground(light ? '#c9b48e' : '#2a2320'), yardSet(light));
      scene.add(...props);
    }
    // Alone it leaves no scorch mark, which would outlast the blast on a sheet.
    const explosions = createExplosions(scene, {
      seed: 11,
      // Alone its smoke is lit as by day, so a sheet holds grey smoke, not a black shape.
      ambient: light || clear ? 1 : 0.45,
      scorch: !clear,
    });
    const centre = new Vector3();
    const offset = new Vector3();
    let clock = 0;
    let shake = 0;
    const boom = (/** @type {Vector3} */ at) => {
      explosions.explode(at, 1);
      if (!clear) shake = Math.min(1, shake + 0.7);
    };
    return {
      update(dt) {
        clock += dt;
        shake *= Math.exp(-dt * 5);
        explosions.update(dt);
      },
      play() {
        boom(centre);
      },
      // A tap on the ground sets one off there.
      tap({ ground: point }) {
        if (point) boom(point);
      },
      // The camera shakes with each blast and settles.
      render(renderer, drawn, camera) {
        offset.set(Math.sin(clock * 61), Math.sin(clock * 47 + 1), 0).multiplyScalar(shake * 0.09);
        camera.position.add(offset);
        renderer.render(drawn, camera);
        camera.position.sub(offset);
      },
      dispose() {
        explosions.dispose();
        disposeAll(props);
      },
    };
  },
};
