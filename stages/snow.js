// @ts-check
/** How snow is shown: a log cabin among snowy pines at dusk, a lantern by its door. */
import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  ShaderMaterial,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';

import { createSnow } from '../effects/snow.js';
import { disposeAll, ground, matte } from '../player/set.js';

/** Where the lantern hangs, which the flakes near it catch. */
const LAMP = new Vector3(0.9, 1.99, -0.5);
const LAMP_COLOR = '#ffb766';

/**
 * A mesh at a place.
 * @param {import('three').BufferGeometry} geometry @param {import('three').Material} material
 * @param {number} x @param {number} y @param {number} z
 */
function put(geometry, material, x, y, z) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  return mesh;
}

/** A sky that darkens overhead, a dome the stage keeps round the camera. */
function skyDome(/** @type {Color} */ horizon, /** @type {Color} */ overhead) {
  return new Mesh(
    new SphereGeometry(50, 24, 12),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: { uLow: { value: horizon }, uHigh: { value: overhead } },
      vertexShader: `varying float vUp;
void main() {
  vUp = normalize(position).y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
      fragmentShader: `uniform vec3 uLow;
uniform vec3 uHigh;
varying float vUp;
void main() {
  gl_FragColor = linearToOutputTexel(vec4(mix(uLow, uHigh, smoothstep(0.0, 0.5, vUp)), 1.0));
}`,
    })
  );
}

/** The cabin: log walls and gable, a roof with snow on it, a chimney, a door and lit windows. */
function cabin(snowy, /** @type {boolean} */ light) {
  const set = new Group();
  const logs = matte(light ? '#6b4a33' : '#4d3628');
  const dark = matte('#2a1d15');
  const glass = new MeshStandardMaterial({
    color: '#2a1a0c',
    emissive: '#ffb45a',
    emissiveIntensity: light ? 0.7 : 2.6,
  });
  const [cx, cz] = [-0.9, -2.4];
  set.add(put(new BoxGeometry(2.6, 1.6, 3), logs, cx, 0.8, cz));
  const gable = new Shape(
    [
      [-1.3, 0],
      [1.3, 0],
      [0, 1.1],
    ].map(([x, y]) => new Vector2(x, y))
  );
  const end = new ExtrudeGeometry(gable, { depth: 3, bevelEnabled: false });
  set.add(put(end.translate(0, 0, -1.5), logs, cx, 1.6, cz));
  const pitch = Math.atan2(1.1, 1.3);
  for (const side of [-1, 1]) {
    const slope = new Group();
    slope.add(new Mesh(new BoxGeometry(2.05, 0.1, 3.5), dark));
    slope.add(put(new BoxGeometry(2.1, 0.16, 3.6), snowy, 0, 0.12, 0));
    slope.position.set(cx + side * 0.72, 2.17, cz);
    slope.rotation.z = -side * pitch;
    set.add(slope);
  }
  set.add(
    put(new BoxGeometry(0.36, 1.1, 0.36), matte('#5b5552'), cx + 0.55, 2.6, cz - 0.7),
    put(new BoxGeometry(0.44, 0.12, 0.44), snowy, cx + 0.55, 3.18, cz - 0.7),
    put(new BoxGeometry(0.7, 1.25, 0.06), dark, cx, 0.625, cz + 1.51),
    put(new CircleGeometry(0.17, 16), glass, cx, 2.05, cz + 1.52)
  );
  for (const side of [-1, 1]) {
    set.add(put(new BoxGeometry(0.46, 0.46, 0.05), glass, cx + side * 0.85, 0.95, cz + 1.51));
  }
  return set;
}

/** The lantern on its post, its light and the haze round it. */
function lantern(/** @type {boolean} */ light) {
  const set = new Group();
  const iron = matte('#22252b');
  const flame = new MeshBasicMaterial({ color: '#ffd9a0' });
  set.add(
    put(new CylinderGeometry(0.045, 0.06, 1.9, 8), iron, LAMP.x, 0.95, LAMP.z),
    put(new BoxGeometry(0.2, 0.05, 0.2), iron, LAMP.x, 2.12, LAMP.z),
    put(new BoxGeometry(0.14, 0.2, 0.14), flame, LAMP.x, LAMP.y, LAMP.z)
  );
  const glow = new PointLight(LAMP_COLOR, light ? 1.5 : 9, 0, 2);
  glow.position.copy(LAMP);
  const halo = document.createElement('canvas');
  halo.width = halo.height = 64;
  const pen = /** @type {CanvasRenderingContext2D} */ (halo.getContext('2d'));
  const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
  fade.addColorStop(0, 'rgb(255 214 150 / 1)');
  fade.addColorStop(0.15, 'rgb(255 180 100 / 0.5)');
  fade.addColorStop(0.45, 'rgb(255 160 80 / 0.12)');
  fade.addColorStop(1, 'rgb(255 150 70 / 0)');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 64, 64);
  const map = new CanvasTexture(halo);
  map.colorSpace = SRGBColorSpace;
  const haze = new Sprite(
    new SpriteMaterial({ map, blending: AdditiveBlending, depthWrite: false, fog: false })
  );
  haze.scale.setScalar(light ? 0.8 : 2.6);
  haze.position.copy(LAMP);
  set.add(glow, haze);
  return { set, map };
}

/** Pines, each tier with snow lying on it: a ring behind the cabin and two nearer the camera. */
function pines(snowy, /** @type {boolean} */ light) {
  const set = new Group();
  const needles = matte(light ? '#33503f' : '#1a2e27');
  const trunk = matte('#3b2a1f');
  /** @param {number} h @param {number} x @param {number} z @param {boolean} stemmed */
  const pine = (h, x, z, stemmed) => {
    const tree = new Group();
    if (stemmed) tree.add(put(new CylinderGeometry(0.1, 0.14, h * 0.3, 6), trunk, 0, h * 0.15, 0));
    for (let tier = 0; tier < 3; tier += 1) {
      const radius = (0.95 - tier * 0.22) * (h / 3.4);
      const tall = h * 0.42;
      const y = h * (0.32 + tier * 0.22);
      tree.add(
        put(new ConeGeometry(radius, tall, 7), needles, 0, y, 0),
        put(new ConeGeometry(radius * 0.66, tall * 0.62, 7), snowy, 0, y + tall * 0.19, 0)
      );
    }
    tree.position.set(x, 0, z);
    return tree;
  };
  for (let i = 0; i < 20; i += 1) {
    const a = Math.PI * (0.95 + (i / 19) * 1.1) + Math.sin(i * 5.1) * 0.07;
    const r = 4.6 + (i % 5) * 1.5;
    const tree = pine(2.6 + (i % 4) * 0.8, Math.cos(a) * r, Math.sin(a) * r, true);
    tree.rotation.y = i;
    set.add(tree);
  }
  set.add(pine(3.6, -4.4, 1.2, false), pine(3.2, 4.6, -0.2, false));
  return set;
}

/** @type {import('../player/show.js').Stage} */
export default {
  id: 'snow',
  title: 'Snow',
  blurb:
    'Flakes that drift down swaying and turning, some soft and some six armed crystals, in a box that follows the camera, the near ones out of focus and gusts pushing them smoothly, one draw call.',
  tags: ['weather'],
  looks: {
    snow: {
      camera: { from: [1.1, 1.55, 5.3], at: [-0.35, 1.45, -1.2], fov: 46 },
      sheet: { from: [0, 1.6, 5.3], at: [0, 1.6, 0], fov: 40 },
      seconds: 3,
      loop: true,
      warm: 4,
      use: `import { createSnow } from './snow.js';

const snow = createSnow(scene, { follow: camera }); // on the scene, not a moved group

// every frame, with the seconds since the last one:
snow.update(dt);

snow.flakes = 1500; // a lighter fall`,
    },
  },
  build({ scene, camera, theme, clear, lights }) {
    const light = theme === 'light';
    const props = [];
    /** @type {Mesh | undefined} */
    let dome;
    /** @type {CanvasTexture | undefined} */
    let haze;
    if (!clear) {
      // A dusk of its own: the horizon's colour in the fog, a sky that darkens overhead.
      const horizon = new Color(light ? '#b8c2cc' : '#1b2640');
      /** @type {Color} */ (scene.background).copy(horizon);
      if (scene.fog) Object.assign(scene.fog, { near: 6, far: 24 }).color.copy(horizon);
      lights.sky.color.set(light ? '#eef4fa' : '#5d74ad');
      lights.sky.groundColor.set(light ? '#8c96a3' : '#1a2030');
      lights.sky.intensity = light ? 2.2 : 1.2;
      lights.sun.color.set(light ? '#ffffff' : '#9fb4ea');
      lights.sun.intensity = light ? 1.4 : 0.9;
      lights.sun.position.set(-5, 9, 4);
      const snowy = matte(light ? '#f1f4f7' : '#c4cfe4');
      dome = skyDome(horizon, new Color(light ? '#74859b' : '#070b15'));
      const lamp = lantern(light);
      haze = lamp.map;
      props.push(dome, ground(snowy.color), cabin(snowy, light), lamp.set, pines(snowy, light));
      scene.add(...props);
    }
    const snow = createSnow(scene, {
      follow: camera,
      seed: 6,
      color: light && !clear ? '#ffffff' : '#eef3ff',
      lamp: light || clear ? undefined : { position: LAMP, color: LAMP_COLOR, range: 3.5 },
      // Alone it is an overlay drawn small: fewer, nearer, larger flakes, and the ground they
      // melt on sunk out of sight.
      ...(clear && { flakes: 900, area: 10, size: [0.05, 0.17], ground: -5, height: 13 }),
    });
    let gust = 0;
    return {
      update(dt) {
        // A gust rises and dies away; the flakes drift on from where they are.
        gust = Math.max(0, gust - dt * 0.4);
        const push = Math.sin(gust * Math.PI) * 3.5;
        snow.setWind(0.5 + push, 0.15 + push * 0.2);
        snow.update(dt);
        dome?.position.copy(camera.position);
      },
      // A tap sends a gust of wind.
      tap() {
        gust = 1;
      },
      dispose() {
        snow.dispose();
        haze?.dispose();
        disposeAll(props);
      },
    };
  },
};
