// @ts-check
/** How fire is shown: a campfire in its ring of stones, and a torch on its post. */
import { CylinderGeometry, Group, Mesh, Vector3 } from 'three';

import { createFire } from '../effects/fire.js';
import { disposeAll, ground, matte, rock, trees } from '../player/set.js';

/** The campfire's set: a ring of stones and logs leaning in, their inner ends burnt black. */
function campfireSet(stone, wood, char) {
  const set = new Group();
  for (let i = 0; i < 11; i += 1) {
    const a = (i / 11) * Math.PI * 2;
    const piece = rock(0.17 + (i % 3) * 0.03, stone, i);
    piece.position.set(Math.cos(a) * 0.78, 0.08, Math.sin(a) * 0.78);
    set.add(piece);
  }
  const up = new Vector3(0, 1, 0);
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const outer = new Vector3(Math.cos(a) * 0.62, 0.05, Math.sin(a) * 0.62);
    const inner = new Vector3(Math.cos(a) * 0.06, 0.42, Math.sin(a) * 0.06);
    const along = inner.clone().sub(outer);
    const length = along.length();
    const log = new Group();
    const bark = new Mesh(new CylinderGeometry(0.06, 0.075, length * 0.6, 7), wood);
    bark.position.y = -length * 0.2;
    const burnt = new Mesh(new CylinderGeometry(0.045, 0.06, length * 0.4, 7), char);
    burnt.position.y = length * 0.3;
    log.add(bark, burnt);
    log.position.copy(outer).add(inner).multiplyScalar(0.5);
    log.quaternion.setFromUnitVectors(up, along.normalize());
    set.add(log);
  }
  return set;
}

/** The torch's set: a post with a charred head, three stones at its foot. */
function torchSet(stone, wood, char) {
  const set = new Group();
  const post = new Mesh(new CylinderGeometry(0.045, 0.06, 1.3, 8), wood);
  post.position.y = 0.65;
  const head = new Mesh(new CylinderGeometry(0.09, 0.06, 0.2, 8), char);
  head.position.y = 1.32;
  set.add(post, head);
  for (let i = 0; i < 3; i += 1) {
    const piece = rock(0.16, stone);
    piece.position.set(Math.cos(i * 2.1) * 0.22, 0.06, Math.sin(i * 2.1) * 0.22);
    set.add(piece);
  }
  return set;
}

/** @type {import('../player/show.js').Stage} */
export default {
  id: 'fire',
  title: 'Fire',
  blurb:
    'A campfire or a torch: flames, rising embers, smoke, a glow and a warm pool of light on the ground, one draw call beside a flickering light.',
  tags: ['fire'],
  looks: {
    campfire: {
      options: { preset: 'campfire' },
      camera: { from: [0, 1.5, 3.9], at: [0, 0.75, 0] },
      sheet: { from: [0, 1.0, 3.0], at: [0, 0.95, 0], fov: 34 },
      seconds: 2,
      loop: true,
      warm: 3,
      use: `import { createFire } from './fire.js';

const fire = createFire(scene, { preset: 'campfire' });
fire.object.position.set(2, 0, -1);

// every frame, with the seconds since the last one:
fire.update(dt);`,
    },
    torch: {
      options: { preset: 'torch' },
      camera: { from: [0.4, 1.6, 2.5], at: [0, 1.35, 0] },
      sheet: { from: [0, 0.55, 1.9], at: [0, 0.55, 0], fov: 30 },
      seconds: 1.5,
      loop: true,
      warm: 3,
      use: `import { createFire } from './fire.js';

// Add it to the torch's model, so it moves with it.
const flame = createFire(torchModel, { preset: 'torch' });
flame.object.position.y = 1.4; // the top of the torch

flame.update(dt);`,
    },
  },
  build({ scene, look, options, theme, colors, clear }) {
    const torch = look === 'torch';
    const props = [];
    if (!clear) {
      const stone = matte(theme === 'light' ? '#8d877c' : '#4a4d55');
      const set = (torch ? torchSet : campfireSet)(stone, matte('#5b3a24'), matte('#1d1512'));
      props.push(ground(colors.ground), set, trees(theme === 'light' ? '#6f7f5a' : '#141a1e'));
      scene.add(...props);
    }
    const fires = [createFire(scene, { ...options, seed: 7 })];
    fires[0].object.position.y = clear ? 0 : torch ? 1.4 : 0.05;
    return {
      update(dt) {
        for (const fire of fires) fire.update(dt);
      },
      // A tap on a fire puts it out or lights it again; a tap on the ground lights a new one.
      tap({ ground: point }) {
        if (!point) return;
        const near = fires.find(
          (f) => Math.hypot(f.object.position.x - point.x, f.object.position.z - point.z) < 0.7
        );
        if (near) return near.burning ? near.stop() : near.start();
        if (fires.length >= 5) fires.splice(1, 1)[0].dispose();
        const fire = createFire(scene, {
          preset: 'campfire',
          radius: 0.3,
          height: 1,
          flames: 40,
          smoke: 8,
          light: 5,
        });
        fire.object.position.set(point.x, 0.02, point.z);
        fires.push(fire);
      },
      dispose() {
        for (const fire of fires) fire.dispose();
        disposeAll(props);
      },
    };
  },
};
