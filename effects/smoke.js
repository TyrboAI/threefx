// @ts-check
/**
 * Smoke for a three.js scene: a plume rising from a chimney, a vent or a wreck, and puffs on
 * demand (something vanishing, a landing, a cannon). Each puff is shaded as a lit volume, bright on
 * the side facing the light and dark below, and the plume and every puff draw in one call.
 *
 * The plume loops on the GPU from each puff's seed and the clock; a burst writes its puffs into a
 * fixed ring of slots. A frame allocates nothing.
 *
 * From threefx (https://github.com/TyrboAI/threefx), made by Tyrbo (https://tyrbo.ai).
 * Copyright (c) 2026 TyrboAI. MIT license: this notice stays with the file.
 */
import {
  Color,
  CustomBlending,
  DataTexture,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RepeatWrapping,
  ShaderMaterial,
  Sphere,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three';

/**
 * @typedef {object} SmokeOptions
 * @property {keyof typeof SMOKE_PRESETS} [preset] `plume` (grey, the default), `steam` (white and
 *   quick) or `black` (thick and dark, from something burning). Options below override it.
 * @property {number} [puffs] Puffs in the rising plume; 0 for bursts only.
 * @property {number} [bursts] Slots for puffs from `puff()`; the oldest is reused when full.
 * @property {number} [life] Seconds a plume puff lives.
 * @property {number} [rise] Units a second the plume rises.
 * @property {number} [spread] How far the plume widens as it rises.
 * @property {[number, number]} [size] A puff's width at birth and at death.
 * @property {import('three').ColorRepresentation} [color] Colour on the lit side.
 * @property {import('three').ColorRepresentation} [shade] Colour on the dark side.
 * @property {number} [opacity] How thick it is, 0 to 1.
 * @property {[number, number, number]} [wind] Wind, in units a second, that bends the plume.
 * @property {[number, number, number]} [light] Direction the light comes from (toward it).
 * @property {number} [seed] Makes it repeatable; a random one by default.
 */

/** Starting points. Tune one in your own table: `{ ...SMOKE_PRESETS.steam, rise: 2 }`. */
export const SMOKE_PRESETS = Object.freeze({
  plume: {
    puffs: 72,
    bursts: 48,
    life: 6,
    rise: 0.75,
    spread: 0.9,
    size: /** @type {[number, number]} */ ([0.7, 3]),
    color: '#d8d4cf',
    shade: '#56524f',
    opacity: 0.75,
    wind: /** @type {[number, number, number]} */ ([0.35, 0, 0]),
    light: /** @type {[number, number, number]} */ ([-0.5, 0.8, 0.4]),
  },
  steam: {
    puffs: 64,
    bursts: 48,
    life: 2.6,
    rise: 1.4,
    spread: 0.7,
    size: /** @type {[number, number]} */ ([0.4, 1.9]),
    color: '#ffffff',
    shade: '#aebcc6',
    opacity: 0.6,
    wind: /** @type {[number, number, number]} */ ([0.2, 0, 0]),
    light: /** @type {[number, number, number]} */ ([-0.5, 0.8, 0.4]),
  },
  black: {
    puffs: 80,
    bursts: 48,
    life: 6.5,
    rise: 1,
    spread: 1.1,
    size: /** @type {[number, number]} */ ([0.9, 3.6]),
    color: '#5b5753',
    shade: '#121111',
    opacity: 0.92,
    wind: /** @type {[number, number, number]} */ ([0.45, 0, 0]),
    light: /** @type {[number, number, number]} */ ([-0.5, 0.8, 0.4]),
  },
});

/**
 * The settings smoke is made with: the preset's, then the options over them.
 * @param {SmokeOptions} [options]
 */
export function smokeSettings(options = {}) {
  const preset = SMOKE_PRESETS[options.preset ?? 'plume'];
  if (!preset) throw new Error(`smoke: no preset named "${String(options.preset)}"`);
  const own = Object.fromEntries(
    Object.entries(options).filter(([key, value]) => key !== 'preset' && value !== undefined)
  );
  return { ...preset, seed: Math.random() * 1e6, ...own };
}

/**
 * A small random number source, so a seed repeats exactly.
 * @param {number} seed
 */
function random(seed) {
  let s = Math.floor(seed) >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** @param {number} t */
const smooth = (t) => t * t * (3 - 2 * t);

/**
 * A tileable noise picture: four independent layers of soft value noise, one in each channel.
 * @param {() => number} rand
 * @param {number} [size]
 */
function noiseTexture(rand, size = 64) {
  const data = new Uint8Array(size * size * 4);
  for (let channel = 0; channel < 4; channel += 1) {
    const layers = [4, 8, 16].map((cells) => ({
      cells,
      grid: Float32Array.from({ length: cells * cells }, rand),
    }));
    for (let y = 0; y < size; y += 1)
      for (let x = 0; x < size; x += 1) {
        let value = 0;
        let weight = 0.55;
        for (const { cells, grid } of layers) {
          const gx = (x / size) * cells;
          const gy = (y / size) * cells;
          const x0 = Math.floor(gx);
          const y0 = Math.floor(gy);
          const fx = smooth(gx - x0);
          const fy = smooth(gy - y0);
          const at = (/** @type {number} */ i, /** @type {number} */ j) =>
            grid[((j % cells) * cells + (i % cells)) % grid.length] ?? 0;
          const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
          const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
          value += (top + (bottom - top) * fy) * weight;
          weight *= 0.5;
        }
        data[(y * size + x) * 4 + channel] = Math.round(Math.min(1, value / 0.9625) * 255);
      }
  }
  const texture = new DataTexture(data, size, size);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const VERTEX = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aSeed;
attribute vec4 aBurst; // where a burst puff started, and when (-1: a plume puff; long ago: a free slot)
attribute float aPower; // how hard a burst threw it
uniform float uTime;
uniform float uStart;
uniform float uStop;
uniform float uLife;
uniform float uRise;
uniform float uSpread;
uniform vec2 uSize;
uniform vec3 uWind;
uniform float uOpacity;
varying vec2 vUv;
varying float vAlpha;
varying float vAge;
varying vec2 vSpin;
varying vec4 vSeed;

float hash(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }

void main() {
  float scale = length(modelMatrix[0].xyz);
  vec3 center;
  float age;
  float width;
  float alpha;
  float turn;
  if (aBurst.w > -1.5 && aBurst.w < 0.0) {
    // A plume puff: leaves the vent, rises and widens, the wind bending it more the higher it goes.
    float life = uLife * mix(0.75, 1.15, aSeed.x);
    float phase = uTime / life + aSeed.y;
    float cycle = floor(phase);
    age = fract(phase);
    float born = (cycle - aSeed.y) * life;
    float live = step(uStart, born) * step(born, uStop);
    float r1 = hash(cycle * 7.13 + aSeed.z * 113.0);
    float r2 = hash(cycle * 3.71 + aSeed.w * 71.0);
    float seconds = age * life;
    float around = r1 * 6.2831853;
    vec2 out2 = vec2(cos(around), sin(around)) * sqrt(r2) * uSpread * (0.15 + age * 0.85);
    center = vec3(out2.x, uRise * seconds * mix(0.85, 1.15, r2), out2.y);
    center += uWind * seconds * (0.3 + age * 0.9);
    center.xz += vec2(sin(seconds * 0.9 + aSeed.z * 9.0), cos(seconds * 0.7 + aSeed.w * 9.0)) * 0.12 * seconds;
    width = mix(uSize.x, uSize.y, sqrt(age)) * mix(0.8, 1.2, r1);
    alpha = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.45, 1.0, age)) * live;
    turn = (r2 - 0.5) * 0.6;
  } else {
    // A burst puff: thrown out, slowed by the air, then drifting up as it swells and thins.
    float life = uLife * 0.55 * mix(0.7, 1.2, aSeed.x);
    float seconds = uTime - aBurst.w;
    age = seconds / life;
    float around = aSeed.y * 6.2831853;
    float up = aSeed.z * 1.2 - 0.2;
    vec3 way = normalize(vec3(cos(around), up, sin(around)));
    float speed = mix(1.5, 3.2, aSeed.w) * aPower;
    float slow = (1.0 - exp(-seconds * 3.2)) / 3.2;
    center = aBurst.xyz + way * speed * slow + vec3(0.0, uRise * 0.35 * seconds, 0.0) + uWind * seconds * 0.5;
    width = mix(uSize.x * 0.8, uSize.y * 0.6, 1.0 - pow(1.0 - clamp(age, 0.0, 1.0), 3.0)) * sqrt(aPower);
    alpha = smoothstep(0.0, 0.05, age) * (1.0 - smoothstep(0.35, 1.0, age)) * step(0.0, age) * step(age, 1.0);
    turn = (aSeed.x - 0.5) * 1.2;
  }
  float angle = aSeed.w * 6.2831853 + turn * age * 3.0;
  vSpin = vec2(cos(angle), sin(angle));
  vUv = position.xy + 0.5;
  vAlpha = alpha * uOpacity;
  vAge = clamp(age, 0.0, 1.0);
  vSeed = aSeed;
  vec4 mvPosition = modelViewMatrix * vec4(center, 1.0);
  mvPosition.xy += position.xy * width * scale * step(0.001, alpha);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
#include <fog_pars_fragment>
uniform sampler2D uNoise;
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uShade;
uniform vec3 uLight;
varying vec2 vUv;
varying float vAlpha;
varying float vAge;
varying vec2 vSpin;
varying vec4 vSeed;

void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  if (r > 1.0) discard;
  // The noise turns with the puff; the light does not, so the lit side stays toward the light.
  vec2 q = vec2(p.x * vSpin.x - p.y * vSpin.y, p.x * vSpin.y + p.y * vSpin.x);
  vec2 drift = vSeed.xy + vec2(0.0, uTime * 0.03);
  float n = texture2D(uNoise, q * 0.32 + drift).r;
  float m = texture2D(uNoise, q * 0.7 - drift.yx + vAge * 0.15).g;
  float body = (1.0 - r * r) * (0.55 + n * 0.75 + m * 0.35) - 0.42 - vAge * 0.38;
  float a = smoothstep(0.0, 0.32, body) * vAlpha;
  if (a < 0.003) discard;
  // A puff is lit like a ball whose surface the noise roughens.
  vec3 normal = normalize(vec3(p + vec2(n - 0.5, m - 0.5) * 0.9, max(0.15, 1.0 - r)));
  vec3 toLight = normalize((viewMatrix * vec4(uLight, 0.0)).xyz);
  float lit = clamp(dot(normal, toLight) * 0.6 + 0.45 + (n - 0.5) * 0.3, 0.0, 1.0);
  vec3 c = mix(uShade, uColor, lit);
  #ifdef TONE_MAPPING
    c = toneMapping(c);
  #endif
  c = linearToOutputTexel(vec4(c, 1.0)).rgb;
  gl_FragColor = vec4(c * a, a);
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor *= 1.0 - fogFactor;
  #endif
}
`;

/**
 * Makes smoke and adds it to `scene` (or any object). Place the plume with `smoke.object`.
 * @param {import('three').Object3D} scene
 * @param {SmokeOptions} [options]
 */
export function createSmoke(scene, options = {}) {
  const settings = smokeSettings(options);
  const rand = random(settings.seed);
  const plume = Math.max(0, Math.floor(settings.puffs));
  const slots = Math.max(1, Math.floor(settings.bursts));
  const total = plume + slots;
  const seeds = new Float32Array(total * 4).map(() => rand());
  // A plume puff's burst time is -1; a burst slot starts long dead.
  const bursts = new Float32Array(total * 4);
  for (let i = 0; i < total; i += 1) bursts[i * 4 + 3] = i < plume ? -1 : -1e6;

  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
  const burstAttribute = new InstancedBufferAttribute(bursts, 4);
  geometry.setAttribute('aBurst', burstAttribute);
  const powers = new Float32Array(total).fill(1);
  const powerAttribute = new InstancedBufferAttribute(powers, 1);
  geometry.setAttribute('aPower', powerAttribute);
  geometry.instanceCount = total;
  const reach = settings.rise * settings.life + settings.size[1] * 2;
  // Puffs may go anywhere a burst throws them, so nothing is culled by a box.
  geometry.boundingSphere = new Sphere(new Vector3(0, reach * 0.5, 0), reach * 2);

  const noise = noiseTexture(rand);
  const uniforms = {
    ...UniformsUtils.clone(UniformsLib.fog),
    uTime: { value: 0 },
    uStart: { value: -1e6 },
    uStop: { value: 1e9 },
    uLife: { value: settings.life },
    uRise: { value: settings.rise },
    uSpread: { value: settings.spread },
    uSize: { value: settings.size },
    uWind: { value: new Vector3(...settings.wind) },
    uOpacity: { value: settings.opacity },
    uColor: { value: new Color(settings.color) },
    uShade: { value: new Color(settings.shade) },
    uLight: { value: new Vector3(...settings.light).normalize() },
    uNoise: { value: noise },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    fog: true,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });

  const object = new Group();
  object.name = 'smoke';
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = slots === 0;
  object.add(mesh);
  scene.add(object);

  const local = new Vector3();
  let time = 0;
  let next = 0;
  let rising = plume > 0;
  return {
    /** The plume's group: place it at the chimney, or add it to a moving thing. */
    object,
    /**
     * Moves the smoke on by `dt` seconds. Call it every frame.
     * @param {number} dt
     */
    update(dt) {
      time += dt;
      uniforms.uTime.value = time;
    },
    /**
     * A burst of puffs at `at`, a point in the world: something vanishing, a landing, a shot.
     * @param {import('three').Vector3Like} at
     * @param {number} [count] Puffs in it; 10 by default.
     * @param {number} [strength] How hard they are thrown; 1 by default.
     */
    puff(at, count = 10, strength = 1) {
      object.updateWorldMatrix(true, false);
      object.worldToLocal(local.set(at.x, at.y, at.z));
      for (let n = 0; n < Math.min(count, slots); n += 1) {
        const slot = plume + next;
        next = (next + 1) % slots;
        bursts[slot * 4] = local.x;
        bursts[slot * 4 + 1] = local.y;
        bursts[slot * 4 + 2] = local.z;
        bursts[slot * 4 + 3] = time;
        powers[slot] = strength;
      }
      burstAttribute.needsUpdate = true;
      powerAttribute.needsUpdate = true;
    },
    /** Starts the plume again after `stop()`. */
    start() {
      if (rising || plume === 0) return;
      rising = true;
      uniforms.uStart.value = time;
      uniforms.uStop.value = 1e9;
    },
    /** Stops the plume: no new puffs, and the last ones rise away. */
    stop() {
      if (!rising) return;
      rising = false;
      uniforms.uStop.value = time;
    },
    /** Whether the plume is rising. */
    get rising() {
      return rising;
    },
    /** Takes it out of the scene and frees its GPU memory. */
    dispose() {
      object.removeFromParent();
      geometry.dispose();
      material.dispose();
      noise.dispose();
    },
  };
}
