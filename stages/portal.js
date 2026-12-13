// @ts-check
/** How the portal is shown: standing in a stone arch on a low step, broken stones around it. */
import { BoxGeometry, Group, Mesh, TorusGeometry } from 'three';

import { createPortal } from '../effects/portal.js';
import { disposeAll, ground, matte, rock } from '../player/set.js';

/** The arch's set: a step, two pillars, the arch over them and stones fallen around it. */
function archSet(stone) {
  const set = new Group();
  const step = new Mesh(new BoxGeometry(3.6, 0.2, 1.4), stone);
  step.position.y = 0.1;
  set.add(step);
  for (const side of [-1, 1]) {
    const pillar = new Mesh(new BoxGeometry(0.42, 1.75, 0.5), stone);
    pillar.position.set(side * 1.42, 1.07, 0);
    set.add(pillar);
  }
  const arch = new Mesh(new TorusGeometry(1.42, 0.22, 6, 16, Math.PI), stone);
  arch.position.set(0, 1.95, 0);
  arch.scale.set(1, 0.9, 1.15);
  set.add(arch);
  for (let i = 0; i < 9; i += 1) {
    const a = i * 2.2 + 0.5;
    const piece = rock(0.18 + (i % 3) * 0.08, stone);
    piece.position.set(Math.cos(a) * (2.6 + (i % 2)), 0.08, Math.sin(a) * 2 - 0.2);
    set.add(piece);
  }
  return set;
}

/** A look of the portal in one of its colours. */
const look = (/** @type {string} */ preset) => ({
  options: { preset },
  camera: { from: [1.6, 1.9, 6.4], at: [0, 1.55, 0] },
  sheet: { from: [0, 1.38, 6], at: [0, 1.38, 0], fov: 28 },
  seconds: 2.5,
  loop: true,
  warm: 3,
  use: `import { createPortal } from './portal.js';

const portal = createPortal(scene, { preset: '${preset}', open: false });
portal.object.position.set(0, 0, -6); // it stands on its bottom edge, facing +z
portal.open();

// every frame, with the seconds since the last one:
portal.update(dt);`,
});

/** @type {import('../player/show.js').Stage} */
export default {
  id: 'portal',
  title: 'Portal',
  blurb:
    'A swirling vortex that pulls the eye into its depth, a crackling rim, motes spiralling in and light spilled on the ground, opening from a point and snapping shut, three draw calls.',
  tags: ['magic'],
  looks: {
    arcane: { says: 'violet', ...look('arcane') },
    fel: { says: 'green', ...look('fel') },
    ice: { says: 'blue', ...look('ice') },
  },
  build({ scene, options, theme, colors, clear, lights }) {
    const props = [];
    if (!clear) {
      // The arch stands in a wider, brighter night than the player's, so its stone reads.
      if (scene.fog) Object.assign(scene.fog, { near: 10, far: 30 });
      if (theme === 'dark') {
        lights.sky.color.set('#46508a');
        lights.sky.intensity = 1.2;
        lights.sun.color.set('#b3bdf5');
        lights.sun.intensity = 1;
      }
      lights.sun.position.set(-5, 8, 6);
      props.push(ground(colors.ground), archSet(matte(theme === 'light' ? '#a8a294' : '#454a58')));
      scene.add(...props);
    }
    const portal = createPortal(scene, { ...options, width: 2.2, height: 2.85, seed: 9 });
    portal.object.position.y = clear ? 0 : 0.2;
    return {
      update(dt) {
        portal.update(dt);
      },
      // A tap shuts it, or opens it again.
      tap() {
        if (portal.isOpen) portal.close();
        else portal.open();
      },
      dispose() {
        portal.dispose();
        disposeAll(props);
      },
    };
  },
};
