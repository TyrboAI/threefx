// @ts-check
/**
 * Fire for a three.js scene: a campfire or a torch. Its flames, embers, smoke, glow and the warm
 * pool on the ground are one mesh drawn in one call, beside an optional flickering light.
 *
 * Every particle loops on the GPU: its place, size and colour come from its own seed and the clock,
 * so a frame costs one number sent to the GPU and allocates nothing, however many fires burn.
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
  PointLight,
  RepeatWrapping,
  ShaderMaterial,
  Sphere,
  UniformsLib,
  UniformsUtils,
  Vector3,
} from 'three';

/**
 * @typedef {object} FireOptions
 * @property {keyof typeof FIRE_PRESETS} [preset] The shape to start from: `campfire` (wide, the
 *   default) or `torch` (tall and narrow). Any option below overrides the preset's.
 * @property {number} [radius] Width of the fire's base, in world units.
 * @property {number} [height] How high the flames reach.
 * @property {number} [flames] Flame particles; more is fuller and costs more fill.
 * @property {number} [embers] Embers rising from it.
 * @property {number} [smoke] Smoke puffs above it; 0 for none.
 * @property {number} [life] Seconds a flame lives; shorter is livelier.
 * @property {import('three').ColorRepresentation} [core] Colour at the hot base.
 * @property {import('three').ColorRepresentation} [flame] Colour of the body.
 * @property {import('three').ColorRepresentation} [tip] Colour at the tips.
 * @property {import('three').ColorRepresentation} [smokeColor] Colour of the smoke.
 * @property {number} [brightness] How much light the flames add; 1 by default.
 * @property {[number, number, number]} [wind] Which way and how far the flames lean, in units.
 * @property {number} [light] Intensity of the flickering point light; 0 for none.
 * @property {number} [seed] Makes the flicker repeatable; a random one by default.
 */

/** Starting points. Tune one in your own table: `{ ...FIRE_PRESETS.torch, height: 0.8 }`. */
export const FIRE_PRESETS = Object.freeze({
  campfire: {
    radius: 0.42,
    height: 1.35,
    flames: 64,
    embers: 40,
    smoke: 14,
    life: 0.95,
    core: '#fff1c2',
    flame: '#ff8a2a',
    tip: '#d4280c',
    smokeColor: '#2b2622',
    brightness: 1,
    wind: /** @type {[number, number, number]} */ ([0, 0, 0]),
    light: 9,
  },
  torch: {
    radius: 0.13,
    height: 0.62,
    flames: 30,
    embers: 12,
    smoke: 10,
    life: 0.62,
    core: '#fff4cf',
    flame: '#ff9a36',
    tip: '#e0401a',
    smokeColor: '#2b2622',
    brightness: 1,
    wind: /** @type {[number, number, number]} */ ([0, 0, 0]),
    light: 3,
  },
});

/**
 * The settings a fire is made with: the preset's, then the options over them.
 * @param {FireOptions} [options]
 */
export function fireSettings(options = {}) {
  const preset = FIRE_PRESETS[options.preset ?? 'campfire'];
  if (!preset) throw new Error(`fire: no preset named "${String(options.preset)}"`);
  const own = Object.fromEntries(
    Object.entries(options).filter(([key, value]) => key !== 'preset' && value !== undefined)
  );
  return { ...preset, seed: Math.random() * 1e6, ...own };
}

/**
 * A small random number source, so a seed repeats a fire exactly.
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

/**
 * A tileable noise picture: four independent layers of soft value noise, one in each channel.
 * @param {() => number} rand
 * @param {number} [size]
 */
export function noiseTexture(rand, size = 64) {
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

/** @param {number} t */
const smooth = (t) => t * t * (3 - 2 * t);

const VERTEX = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aSeed;
attribute float aKind;
uniform float uTime;
uniform float uStart;
uniform float uStop;
uniform float uRadius;
uniform float uHeight;
uniform float uLife;
uniform float uBright;
uniform vec3 uWind;
uniform vec3 uCore;
uniform vec3 uFlame;
uniform vec3 uTip;
uniform vec3 uSmoke;
varying vec2 vUv;
varying vec4 vColor;
varying float vCover;
varying float vKind;
varying vec3 vNoise;

float hash(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }

void main() {
  float t = uTime;
  float scale = length(modelMatrix[0].xyz);
  float on = clamp((t - uStart) / 0.6, 0.0, 1.0) * (1.0 - clamp((t - uStop) / 0.9, 0.0, 1.0));
  vec3 center = vec3(0.0);
  vec2 size = vec2(0.0);
  float angle = 0.0;
  bool onGround = false;
  vUv = position.xy + 0.5;
  vColor = vec4(0.0);
  vCover = 0.0;
  vKind = aKind;
  vNoise = vec3(0.0);

  if (aKind < 0.5) {
    // The warm pool of light on the ground around the fire.
    float flicker = 0.88 + 0.12 * sin(t * 9.1) * sin(t * 5.3 + 1.7);
    onGround = true;
    size = vec2(uRadius * 7.5 + uHeight * 1.2);
    center = vec3(0.0, 0.015 * uHeight, 0.0);
    vColor = vec4(uFlame * 0.45 * uBright * flicker, on);
  } else if (aKind < 1.5) {
    // Smoke: puffs that leave above the flames, swell, drift and thin out.
    float life = uLife * mix(3.0, 4.2, aSeed.x);
    float phase = t / life + aSeed.y;
    float cycle = floor(phase);
    float age = fract(phase);
    float born = (cycle - aSeed.y) * life;
    float live = step(uStart, born) * step(born, uStop);
    float r1 = hash(cycle * 7.13 + aSeed.z * 113.0);
    float r2 = hash(cycle * 3.71 + aSeed.w * 71.0);
    center = vec3((r1 - 0.5) * uRadius, uHeight * (0.8 + age * 2.2), (r2 - 0.5) * uRadius);
    center.xz += uWind.xz * age * age * 3.0;
    center.xz += vec2(sin(age * 4.0 + aSeed.z * 6.28), cos(age * 3.0 + aSeed.w * 6.28)) * uRadius * 0.4 * age;
    size = vec2(uRadius * mix(1.1, 3.4, age) + uHeight * 0.2);
    angle = aSeed.z * 6.28 + age * (aSeed.w - 0.5) * 2.5;
    float fade = smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(0.4, 1.0, age));
    vColor = vec4(mix(uSmoke * 1.5 + uFlame * 0.05, uSmoke, age), fade * 0.5 * live);
    vCover = 1.0;
    vNoise = vec3(aSeed.zw + cycle * 0.31, age);
  } else if (aKind < 2.5) {
    // The glow around the flames, a soft halo that breathes with them.
    float flicker = 0.82 + 0.18 * sin(t * 11.0 + aSeed.x * 6.28) * sin(t * 6.7 + aSeed.y);
    center = vec3(0.0, uHeight * (0.28 + aSeed.x * 0.12), 0.0);
    size = vec2(uHeight * mix(1.5, 2.4, aSeed.y) + uRadius * 2.0);
    vColor = vec4(mix(uFlame, uCore, 0.25) * 0.14 * uBright * flicker, on);
  } else if (aKind < 3.5) {
    // A flame: born wide and white-hot at the base, rising, narrowing and reddening to its tip.
    float life = uLife * mix(0.6, 1.0, aSeed.x);
    float phase = t / life + aSeed.y;
    float cycle = floor(phase);
    float age = fract(phase);
    float born = (cycle - aSeed.y) * life;
    float live = step(uStart, born) * step(born, uStop);
    float r1 = hash(cycle * 5.31 + aSeed.z * 97.0);
    float r2 = hash(cycle * 9.17 + aSeed.w * 57.0);
    float r3 = hash(cycle * 1.93 + aSeed.x * 31.0);
    float around = r1 * 6.2831853;
    float reach = sqrt(r2) * uRadius;
    vec2 start = vec2(cos(around), sin(around)) * reach;
    float rise = uHeight * mix(0.7, 1.1, r3) * (age * 0.5 + age * age * 0.5);
    center = vec3(start.x * (1.0 - age * 0.8), rise + uRadius * 0.12, start.y * (1.0 - age * 0.8));
    center.x += sin(t * 3.3 + aSeed.w * 30.0 + age * 5.0) * uRadius * 0.2 * age;
    center.z += cos(t * 2.9 + aSeed.z * 30.0 + age * 4.0) * uRadius * 0.2 * age;
    center += uWind * age * age;
    float width = uRadius * mix(1.05, 0.4, age) * mix(0.75, 1.25, r3) * smoothstep(0.0, 0.18, age);
    width *= mix(1.0, 0.75, reach / max(uRadius, 1e-4));
    size = vec2(width, width * 1.6);
    angle = (r1 - 0.5) * 0.4 - uWind.x * age * 0.5;
    float heat = clamp(age * 1.25 + (r3 - 0.5) * 0.3, 0.0, 1.0);
    vec3 col = heat < 0.3 ? mix(uCore, uFlame, heat / 0.3) : mix(uFlame, uTip, (heat - 0.3) / 0.7);
    float fade = smoothstep(0.0, 0.1, age) * (1.0 - smoothstep(0.35, 0.95, age));
    vColor = vec4(col * uBright * (1.15 - age * 0.35), fade * live);
    vCover = 0.7 - age * 0.3;
    vNoise = vec3(aSeed.zw + cycle * 0.37, age);
  } else {
    // An ember: a hot spark that rises far above the flames, wandering and winking out.
    float life = mix(1.4, 2.8, aSeed.x);
    float phase = t / life + aSeed.y;
    float cycle = floor(phase);
    float age = fract(phase);
    float born = (cycle - aSeed.y) * life;
    float live = step(uStart, born) * step(born, uStop);
    float r1 = hash(cycle * 4.21 + aSeed.z * 61.0);
    float r2 = hash(cycle * 8.77 + aSeed.w * 43.0);
    float around = r1 * 6.2831853;
    vec2 start = vec2(cos(around), sin(around)) * sqrt(r2) * uRadius * 0.7;
    center = vec3(start.x, uHeight * (0.25 + age * mix(1.6, 2.8, aSeed.w)), start.y);
    center.x += sin(age * 9.0 + aSeed.z * 40.0) * uRadius * 0.55 * age;
    center.z += cos(age * 7.0 + aSeed.w * 40.0) * uRadius * 0.55 * age;
    center += uWind * age * 1.5;
    float twinkle = 0.55 + 0.45 * sin(t * 23.0 + aSeed.z * 60.0);
    size = vec2((uRadius * 0.08 + uHeight * 0.02) * mix(0.6, 1.2, aSeed.z) * (1.0 - age * 0.5));
    vColor = vec4(mix(uCore, uFlame, age * 0.8) * uBright * 2.2, (1.0 - smoothstep(0.55, 1.0, age)) * twinkle * live);
  }

  vec4 mvPosition;
  if (onGround) {
    // Flat on the ground, wound to face up.
    mvPosition = modelViewMatrix * vec4(center + vec3(position.x * size.x, 0.0, -position.y * size.y), 1.0);
  } else {
    mvPosition = modelViewMatrix * vec4(center, 1.0);
    vec2 corner = position.xy * size * scale;
    float c = cos(angle);
    float s = sin(angle);
    mvPosition.xy += vec2(corner.x * c - corner.y * s, corner.x * s + corner.y * c);
  }
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
#include <fog_pars_fragment>
uniform sampler2D uNoise;
uniform float uTime;
uniform vec3 uCore;
uniform float uBright;
varying vec2 vUv;
varying vec4 vColor;
varying float vCover;
varying float vKind;
varying vec3 vNoise;

void main() {
  vec2 p = vUv - 0.5;
  float d = length(p) * 2.0;
  float a = vColor.a;
  vec3 color = vColor.rgb;
  if (vKind < 0.5) {
    a *= pow(max(1.0 - d, 0.0), 2.4);
  } else if (vKind < 1.5) {
    // Smoke: a soft body broken up by two layers of noise, thinning as it ages.
    float n = texture2D(uNoise, vUv * 0.5 + vNoise.xy).g;
    float m = texture2D(uNoise, vUv * 1.1 - vNoise.yx + uTime * 0.02).b;
    float body = smoothstep(1.0, 0.15, d);
    float density = (n * 0.65 + m * 0.35) * body * 1.7 - 0.38 - vNoise.z * 0.3;
    a *= smoothstep(0.0, 0.45, density);
  } else if (vKind < 2.5) {
    a *= pow(max(1.0 - d, 0.0), 3.0);
  } else if (vKind < 3.5) {
    // A flame tongue: a teardrop narrowing to its tip, its edge torn by noise that climbs.
    vec2 q = p * 2.0 + vec2(0.0, 0.35);
    float taper = mix(0.9, 2.3, clamp(q.y * 0.5 + 0.5, 0.0, 1.0));
    float shape = 1.0 - length(vec2(q.x * taper, q.y * 0.75));
    float n = texture2D(uNoise, vUv * vec2(0.5, 0.35) + vNoise.xy + vec2(0.0, -uTime * 1.1)).r;
    float v = shape + (n - 0.5) * 0.9 - vNoise.z * 0.3;
    a *= smoothstep(0.0, 0.14 + vNoise.z * 0.3, v);
    color = mix(color, uCore * uBright * 1.1, smoothstep(0.3, 0.75, v) * (1.0 - vNoise.z));
  } else {
    a *= pow(max(1.0 - d, 0.0), 2.0);
  }
  if (a < 0.002) discard;
  vec3 c = color;
  #ifdef TONE_MAPPING
    c = toneMapping(c);
  #endif
  c = linearToOutputTexel(vec4(c, 1.0)).rgb;
  // Light adds like a screen blend, so a glow lifts a dark scene and cannot wash out a bright one.
  float cover = max(vCover, min(1.0, max(c.r, max(c.g, c.b))));
  gl_FragColor = vec4(c * a, a * cover);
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
 * Lights a fire and adds it to `scene` (or any object). Move it with `fire.object`.
 * @param {import('three').Object3D} scene
 * @param {FireOptions} [options]
 */
export function createFire(scene, options = {}) {
  const settings = fireSettings(options);
  const rand = random(settings.seed);
  // How many of each kind, in the order they draw (what is behind first): the pool of light on
  // the ground, smoke, glow, flames, embers. The shader tells them apart by this index.
  const counts = [1, settings.smoke, 2, settings.flames, settings.embers];
  const total = counts.reduce((sum, n) => sum + n, 0);
  const seeds = new Float32Array(total * 4);
  const kinds = new Float32Array(total);
  let at = 0;
  counts.forEach((count, kind) => {
    for (let i = 0; i < count; i += 1, at += 1) {
      kinds[at] = kind;
      for (let k = 0; k < 4; k += 1) seeds[at * 4 + k] = rand();
    }
  });

  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
  geometry.setAttribute('aKind', new InstancedBufferAttribute(kinds, 1));
  geometry.instanceCount = total;
  // The flames move in the shader, so the box the camera culls by is set by hand.
  geometry.boundingSphere = new Sphere(
    new Vector3(0, settings.height * 1.2, 0),
    settings.height * 2.6 + settings.radius * 4
  );

  const noise = noiseTexture(rand);
  const uniforms = {
    ...UniformsUtils.clone(UniformsLib.fog),
    uTime: { value: 0 },
    uStart: { value: -1e6 },
    uStop: { value: 1e9 },
    uRadius: { value: settings.radius },
    uHeight: { value: settings.height },
    uLife: { value: settings.life },
    uBright: { value: settings.brightness },
    uWind: { value: new Vector3(...settings.wind) },
    uCore: { value: new Color(settings.core) },
    uFlame: { value: new Color(settings.flame) },
    uTip: { value: new Color(settings.tip) },
    uSmoke: { value: new Color(settings.smokeColor) },
    uNoise: { value: noise },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
    fog: true,
    // Colour arrives premultiplied: a flame adds most of its light, smoke covers what is behind.
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });

  const object = new Group();
  object.name = 'fire';
  const mesh = new Mesh(geometry, material);
  object.add(mesh);
  const light = settings.light > 0 ? new PointLight(settings.flame, settings.light, 0, 2) : null;
  if (light) {
    light.position.set(0, settings.height * 0.45, 0);
    object.add(light);
  }
  scene.add(object);

  let time = 0;
  let burning = true;
  return {
    /** The fire's group: set its position, or add it to a torch. */
    object,
    /** The flickering light, or null. */
    light,
    /**
     * Moves the flames on by `dt` seconds. Call it every frame.
     * @param {number} dt
     */
    update(dt) {
      time += dt;
      uniforms.uTime.value = time;
      if (light) {
        const on =
          Math.min(1, Math.max(0, (time - uniforms.uStart.value) / 0.6)) *
          (1 - Math.min(1, Math.max(0, (time - uniforms.uStop.value) / 0.9)));
        const flicker =
          0.78 +
          0.12 * Math.sin(time * 10.3) * Math.sin(time * 6.1 + 1.3) +
          0.1 * Math.sin(time * 23.7 + Math.sin(time * 3.1) * 2);
        light.intensity = settings.light * on * flicker;
        light.position.x = Math.sin(time * 7.3) * settings.radius * 0.08;
        light.position.z = Math.cos(time * 5.9) * settings.radius * 0.08;
      }
    },
    /** Lights it again after `stop()`: the flames catch and grow. */
    start() {
      if (burning) return;
      burning = true;
      uniforms.uStart.value = time;
      uniforms.uStop.value = 1e9;
    },
    /** Puts it out: no new flames, and the last ones die away. */
    stop() {
      if (!burning) return;
      burning = false;
      uniforms.uStop.value = time;
    },
    /** Whether it is burning. */
    get burning() {
      return burning;
    },
    /** Takes it out of the scene and frees its GPU memory. */
    dispose() {
      object.removeFromParent();
      geometry.dispose();
      material.dispose();
      noise.dispose();
      light?.dispose();
    },
  };
}
