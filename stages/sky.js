// @ts-check
/** How the sky is shown: over rolling hills, a lake, pines and a windmill, at three times of day. */
import {
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Fog,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
} from 'three';

import { createSky, SKY_PRESETS } from '../effects/sky.js';
import { disposeAll } from '../player/set.js';

/** A brisk wind, so the clouds are seen to drift. */
const WIND = /** @type {[number, number]} */ ([0.012, 0.004]);
/** How bright the sun's light and the sky's are at each. */
const LIGHT = { day: [2.6, 1.3], sunset: [1.6, 1.3], night: [0.5, 0.6] };

/** The land's height at a place: rolling hills, dug out where the lake lies. */
const heightOf = (/** @type {number} */ x, /** @type {number} */ z) =>
  Math.sin(x * 0.06) * 2.4 +
  Math.cos(z * 0.05 + x * 0.02) * 2 +
  Math.sin((x + z) * 0.13) * 0.6 -
  Math.max(0, 1 - Math.hypot(x + 10, z + 22) / 14) * 4;

/** The land: hills greener in the hollows, a lake, pines, and a windmill on the near rise. */
function landSet() {
  const set = new Group();
  const hills = new PlaneGeometry(240, 240, 120, 120).rotateX(-Math.PI / 2);
  const place = hills.getAttribute('position');
  const low = new Color('#4f7d3a');
  const high = new Color('#9db35a');
  const tint = [];
  for (let i = 0; i < place.count; i += 1) {
    const y = heightOf(place.getX(i), place.getZ(i));
    place.setY(i, y);
    tint.push(...low.clone().lerp(high, MathUtils.smoothstep(y, -1, 3.5)));
  }
  hills.setAttribute('color', new Float32BufferAttribute(tint, 3));
  hills.computeVertexNormals();
  set.add(
    new Mesh(
      hills,
      new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })
    )
  );

  const lake = new Mesh(
    new CircleGeometry(12, 40).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ color: '#3f6f9a', roughness: 0.15, metalness: 0.2 })
  );
  lake.position.set(-10, -1.1, -22);
  set.add(lake);

  const needles = new MeshStandardMaterial({ color: '#2f5a37', flatShading: true });
  for (let i = 0; i < 70; i += 1) {
    const x = Math.sin(i * 12.9898) * 70;
    const z = -10 - ((i * 37) % 70);
    if (Math.hypot(x + 10, z + 22) < 14) continue;
    const h = 2.4 + (i % 5) * 0.5;
    const tree = new Mesh(new ConeGeometry(h * 0.32, h, 6), needles);
    tree.position.set(x, heightOf(x, z) + h / 2, z);
    set.add(tree);
  }

  const mill = new Group();
  const tower = new Mesh(
    new CylinderGeometry(0.9, 1.4, 6, 8),
    new MeshStandardMaterial({ color: '#5a4030', flatShading: true })
  );
  tower.position.y = 3;
  const cap = new Mesh(
    new ConeGeometry(1.25, 1.6, 8),
    new MeshStandardMaterial({ color: '#7a3a2a', flatShading: true })
  );
  cap.position.y = 6.8;
  const sails = new Group();
  const cloth = new MeshStandardMaterial({ color: '#e9dfc9', flatShading: true });
  for (let k = 0; k < 4; k += 1) {
    const sail = new Mesh(new BoxGeometry(0.5, 3.6, 0.06), cloth);
    sail.position.y = 1.9;
    const arm = new Group();
    arm.rotation.z = (k * Math.PI) / 2;
    arm.add(sail);
    sails.add(arm);
  }
  sails.position.set(0, 6, 1.05);
  mill.add(tower, cap, sails);
  mill.position.set(8, heightOf(8, -6) - 0.2, -6);
  mill.rotation.y = -0.5;
  set.add(mill);
  return { set, lake, sails };
}

/** A look of the sky: a time of day over the same land. */
const look = (/** @type {keyof typeof SKY_PRESETS} */ preset) => ({
  options: { preset },
  camera: { from: [0, 3.2, 14], at: [0, 5, 0], fov: 55 },
  seconds: 4,
  loop: true,
  warm: 2,
  alone: false,
  use: `import { createSky } from './sky.js';

const sky = createSky(scene, { preset: '${preset}' });

// aim your light with the sky's sun:
light.position.copy(sky.sun.direction).multiplyScalar(50);
light.color.copy(sky.sun.color);

// every frame, with the seconds since the last one:
sky.update(dt);`,
});

/** @type {import('../player/show.js').Stage} */
export default {
  id: 'sky',
  title: 'Sky',
  blurb:
    'A gradient sky from the horizon up with a sun and its glow, drifting cartoon clouds lit from the sun, and at night twinkling stars and a moon: one draw call behind everything.',
  tags: ['sky', 'weather'],
  looks: {
    day: look('day'),
    sunset: look('sunset'),
    night: look('night'),
  },
  build({ scene, camera, options, lights }) {
    // The sky brings its own time of day, whatever the theme: the light and the fog follow it.
    const preset = /** @type {keyof typeof SKY_PRESETS} */ (options.preset);
    const sky = createSky(scene, { preset, seed: 11, wind: WIND });
    const fog = new Fog('#ffffff', 30, 110);
    scene.fog = fog;
    camera.far = 400;
    camera.updateProjectionMatrix();
    const { set, lake, sails } = landSet();
    scene.add(set);
    const match = () => {
      const colours = SKY_PRESETS[preset];
      const [sunlight, ambient] = LIGHT[preset];
      lights.sun.position.copy(sky.sun.direction).multiplyScalar(50);
      lights.sun.color.copy(sky.sun.color);
      lights.sun.intensity = sunlight;
      lights.sky.color.set(colours.zenith).lerp(new Color('#ffffff'), 0.4);
      lights.sky.groundColor.set(colours.ground);
      lights.sky.intensity = ambient;
      fog.color.set(colours.horizon);
      lake.material.color.set(colours.zenith).lerp(new Color(colours.horizon), 0.5);
    };
    match();
    return {
      update(dt) {
        sky.update(dt);
        sails.rotation.z -= dt * 0.8;
      },
      dispose() {
        sky.dispose();
        disposeAll([set]);
      },
    };
  },
};
