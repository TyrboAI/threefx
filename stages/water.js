// @ts-check
/** How water is shown: a sea round an island of palms, a boat and a barrel riding its waves. */
import {
  BackSide,
  BoxGeometry,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Fog,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';

import { createWater, WATER_PRESETS } from '../effects/water.js';
import { disposeAll, matte, rock } from '../player/set.js';

/** The sky the water mirrors, from its horizon up, with the sun (or the moon) low over it. */
function skyDome(low, high, sun, glow) {
  return new Mesh(
    new SphereGeometry(80, 32, 16),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uLow: { value: new Color(low) },
        uHigh: { value: new Color(high) },
        uSun: { value: sun },
        uGlow: { value: new Color(glow) },
      },
      vertexShader: `varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `uniform vec3 uLow; uniform vec3 uHigh; uniform vec3 uSun; uniform vec3 uGlow;
        varying vec3 vDir;
        void main() {
          vec3 c = mix(uLow, uHigh, smoothstep(0.0, 0.45, vDir.y));
          float d = max(dot(normalize(vDir), uSun), 0.0);
          c += uGlow * (smoothstep(0.9994, 0.9997, d) * 2.0 + pow(d, 60.0) * 0.35);
          gl_FragColor = linearToOutputTexel(vec4(c, 1.0));
        }`,
    })
  );
}

/** An island of sand, darker where the water wets it, with palms on it and rocks off its shore. */
function islandSet(night) {
  const set = new Group();
  const sand = new SphereGeometry(1, 28, 14);
  const dry = new Color(night ? '#8d8270' : '#ecd6a4');
  const wet = new Color(night ? '#4a4438' : '#a98f5e');
  const place = sand.getAttribute('position');
  const tint = [];
  for (let i = 0; i < place.count; i += 1) {
    tint.push(...wet.clone().lerp(dry, MathUtils.smoothstep(place.getY(i), 0.1, 0.35)));
  }
  sand.setAttribute('color', new Float32BufferAttribute(tint, 3));
  const island = new Mesh(
    sand,
    new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true })
  );
  island.scale.set(4.2, 1.1, 2.6);
  island.position.set(3.4, -0.35, -9);
  set.add(island);

  const trunk = matte(night ? '#3b2d22' : '#8a6a46');
  const fronds = matte(night ? '#1d3a2a' : '#3f8f4a');
  for (const [x, z, lean, h] of [
    [2.4, -8.8, 0.25, 3.2],
    [3.9, -9.4, -0.18, 2.6],
    [4.8, -8.4, 0.32, 2.2],
  ]) {
    const palm = new Group();
    for (let k = 0; k < 6; k += 1) {
      const piece = new Mesh(new CylinderGeometry(0.09, 0.12, h / 6, 7), trunk);
      piece.position.set(
        (Math.sin(lean) * (k * h)) / 6 + lean * k * k * 0.04,
        (k + 0.5) * (h / 6),
        0
      );
      piece.rotation.z = -lean * (0.5 + k * 0.15);
      palm.add(piece);
    }
    const top = new Vector3(Math.sin(lean) * h + lean * 1.4, h, 0);
    for (let k = 0; k < 7; k += 1) {
      const leaf = new Mesh(new ConeGeometry(0.22, 1.6, 4), fronds);
      leaf.scale.z = 0.25;
      leaf.position.copy(top);
      leaf.rotation.set(0, (k / 7) * Math.PI * 2, 1.9);
      leaf.rotateX(0.2);
      leaf.translateY(0.75);
      palm.add(leaf);
    }
    palm.position.set(x, 0.3, z);
    set.add(palm);
  }

  const stone = matte(night ? '#3c4250' : '#7d8189');
  for (const [x, z, size] of [
    [-4.5, -6, 0.8],
    [-3.7, -6.6, 0.45],
    [6.5, -4.5, 0.6],
  ]) {
    const piece = rock(size, stone, x);
    piece.position.set(x, size * 0.2, z);
    set.add(piece);
  }
  return set;
}

/** The things that float: a barrel on its side and a little rowing boat. */
function floaters(night) {
  const wood = matte(night ? '#4a3626' : '#9a6a3f');
  const barrel = new Mesh(new CylinderGeometry(0.32, 0.32, 0.8, 12), wood);
  barrel.rotation.z = Math.PI / 2;
  const boat = new Group();
  const hull = new Mesh(
    new SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    new MeshStandardMaterial({
      color: night ? '#5a3a2a' : '#b5523b',
      roughness: 0.9,
      flatShading: true,
      side: DoubleSide,
    })
  );
  hull.scale.set(0.55, 0.35, 1.3);
  const rim = new Mesh(new TorusGeometry(1, 0.05, 6, 24), wood);
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(0.55, 1.3, 1);
  const deck = new Mesh(new CircleGeometry(1, 20).rotateX(-Math.PI / 2), wood);
  deck.scale.set(0.5, 1, 1.22);
  deck.position.y = -0.06;
  const seat = new Mesh(new BoxGeometry(1.0, 0.06, 0.22), wood);
  boat.add(hull, rim, deck, seat);
  barrel.rotation.y = 0.6;
  boat.rotation.y = -0.5;
  return [
    { object: barrel, x: -1.6, z: 1.2, sink: 0.12, rolls: false },
    { object: boat, x: 2.1, z: -2.4, sink: -0.12, rolls: true },
  ];
}

/** A look of the water: its preset, seen from the same shore. */
const look = (/** @type {keyof typeof WATER_PRESETS} */ preset) => ({
  options: { preset },
  camera: { from: [0.5, 2.4, 8.5], at: [0, 0.4, -3], fov: 50 },
  seconds: 4,
  loop: true,
  warm: 2,
  alone: false,
  use: `import { createWater } from './water.js';

const water = createWater(scene, { preset: '${preset}' });

// every frame, with the seconds since the last one:
water.update(dt);
barrel.position.y = water.heightAt(barrel.position.x, barrel.position.z);

// where something lands in it:
water.ripple(x, z);`,
});

/** @type {import('../player/show.js').Stage} */
export default {
  id: 'water',
  title: 'Water',
  blurb:
    'A water surface that rolls with Gerstner waves, pale on the crests and deep in the troughs, mirrors the sky, glints in the sun and carries drifting foam; a tap leaves rings, and heightAt floats a boat.',
  tags: ['water'],
  looks: {
    lagoon: look('lagoon'),
    ocean: look('ocean'),
    night: look('night'),
  },
  build({ scene, camera, options, lights }) {
    // The water brings its own time of day: the night look is the dark scene, whatever the theme.
    const night = options.preset === 'night';
    const colours = WATER_PRESETS[/** @type {keyof typeof WATER_PRESETS} */ (options.preset)];
    const sun = new Vector3(-0.42, night ? 0.3 : 0.22, -0.88).normalize();
    scene.fog = new Fog(colours.horizon, 16, 44);
    camera.far = 160;
    camera.updateProjectionMatrix();
    lights.sky.color.set(night ? '#5e74a8' : '#e9f6ff');
    lights.sky.groundColor.set(night ? '#101624' : '#c9b48f');
    lights.sky.intensity = night ? 0.8 : 1.6;
    lights.sun.color.set(night ? '#bfd0ff' : '#fff2da');
    lights.sun.intensity = night ? 0.9 : 2.4;
    lights.sun.position.copy(sun).multiplyScalar(20);

    const sky = skyDome(colours.horizon, colours.sky, sun, night ? '#cfe0ff' : '#fff1d0');
    const afloat = floaters(night);
    const props = [sky, islandSet(night), ...afloat.map((f) => f.object)];
    scene.add(...props);
    const water = createWater(scene, { ...options, seed: 4, sunDirection: sun });

    let clock = 0;
    let drop = 2.4;
    return {
      update(dt) {
        clock += dt;
        // Now and then a drop strikes the water near the camera on its own.
        if (clock > drop) {
          drop += 2.2;
          water.ripple(-1 + Math.sin(clock * 3.1) * 2.5, 2 + Math.cos(clock * 1.7) * 1.5, 0.8);
        }
        water.update(dt);
        for (const { object, x, z, sink, rolls } of afloat) {
          object.position.set(x, water.heightAt(x, z) - sink, z);
          object.rotation.x = (water.heightAt(x, z - 0.6) - water.heightAt(x, z + 0.6)) * 0.8;
          if (rolls) {
            object.rotation.z = (water.heightAt(x + 0.6, z) - water.heightAt(x - 0.6, z)) * 0.8;
          }
        }
        sky.position.copy(camera.position);
      },
      // A tap on the water strikes it there.
      tap({ ground: point }) {
        if (point) water.ripple(point.x, point.z, 1);
      },
      dispose() {
        water.dispose();
        disposeAll(props);
      },
    };
  },
};
