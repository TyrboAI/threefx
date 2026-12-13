// @ts-check
/**
 * A magic aura for a three.js game: a turning circle of runes on the ground, a column of light,
 * motes rising around it and ribbons spiralling up, with a wave that rolls out on `pulse()`. Three
 * looks to start from: `heal` (green and gold, rising crosses), `arcane` (violet, stars) and
 * `frost` (ice blue, diamonds).
 *
 * Everything moves on the GPU from the clock: a frame sends a few numbers and allocates nothing.
 *
 * From threefx (https://github.com/TyrboAI/threefx), made by Tyrbo (https://tyrbo.ai).
 * Copyright (c) 2026 TyrboAI. MIT license: this notice stays with the file.
 */
import {
  BufferGeometry,
  Color,
  CustomBlending,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';

/**
 * @typedef {object} AuraOptions
 * @property {keyof typeof AURA_PRESETS} [preset] `heal` (the default), `arcane` or `frost`.
 *   Options below override it.
 * @property {number} [radius] Radius of the circle on the ground, in world units.
 * @property {number} [height] Height of the column of light.
 * @property {import('three').ColorRepresentation} [core] Colour of the brightest light.
 * @property {import('three').ColorRepresentation} [color] The aura's main colour.
 * @property {import('three').ColorRepresentation} [accent] A second colour, for motes and runes.
 * @property {'cross' | 'star' | 'diamond'} [mote] The shape of the rising motes.
 * @property {number} [motes] How many motes rise at once.
 * @property {number} [ribbons] How many ribbons spiral up; 0 for none.
 * @property {number} [speed] How fast it turns and rises; 1 by default.
 * @property {number} [seed] Makes it repeatable; a random one by default.
 */

/** Starting points. Tune one in your own table: `{ ...AURA_PRESETS.arcane, radius: 2 }`. */
export const AURA_PRESETS = Object.freeze({
  heal: {
    radius: 1.1,
    height: 2.6,
    core: '#f2ffe6',
    color: '#3dff7a',
    accent: '#ffe066',
    mote: /** @type {'cross' | 'star' | 'diamond'} */ ('cross'),
    motes: 48,
    ribbons: 3,
    speed: 1,
  },
  arcane: {
    radius: 1.1,
    height: 2.6,
    core: '#f3ecff',
    color: '#8f5bff',
    accent: '#45d4ff',
    mote: /** @type {'cross' | 'star' | 'diamond'} */ ('star'),
    motes: 48,
    ribbons: 3,
    speed: 1,
  },
  frost: {
    radius: 1.1,
    height: 2.6,
    core: '#f0fbff',
    color: '#4cb8ff',
    accent: '#d9f4ff',
    mote: /** @type {'cross' | 'star' | 'diamond'} */ ('diamond'),
    motes: 48,
    ribbons: 3,
    speed: 0.8,
  },
});

/**
 * The settings an aura is made with: the preset's, then the options over them.
 * @param {AuraOptions} [options]
 */
export function auraSettings(options = {}) {
  const preset = AURA_PRESETS[options.preset ?? 'heal'];
  if (!preset) throw new Error(`aura: no preset named "${String(options.preset)}"`);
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

/** The GLSL every part shares: its colours, the clock, how strong it shows, and the output. */
const COMMON = /* glsl */ `
uniform float uTime;
uniform float uStrength;
uniform vec3 uCore;
uniform vec3 uColor;
uniform vec3 uAccent;
// Light that adds like a screen blend, and covers a little where it is coloured.
vec4 shine(vec3 color, float a, float cover) {
  vec3 c = color;
  #ifdef TONE_MAPPING
    c = toneMapping(c);
  #endif
  c = linearToOutputTexel(vec4(c, 1.0)).rgb;
  a *= uStrength;
  return vec4(c * a, a * max(cover, min(1.0, max(c.r, max(c.g, c.b)))));
}
`;

const GROUND_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const GROUND_FRAGMENT = /* glsl */ `
${COMMON}
uniform vec3 uPulses; // the times of the last three pulses
varying vec2 vUv;
float hash(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float band(float r, float at, float width) { float off = (r - at) / width; return exp(-off * off); }
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  if (r > 1.0) discard;
  float turn = atan(p.y, p.x) / 6.2831853 + 0.5;
  float breathe = 0.85 + 0.15 * sin(uTime * 2.2);
  // Two rings and a band of runes between them, turning against each other.
  float rings = band(r, 0.93, 0.016) + band(r, 0.74, 0.009) * 0.8 + band(r, 0.5, 0.007) * 0.5;
  float slot = (turn + uTime * 0.03) * 36.0;
  float cell = floor(slot);
  float f = fract(slot);
  float kind = hash(cell * 1.7 + 3.0);
  float inBand = smoothstep(0.765, 0.775, r) * (1.0 - smoothstep(0.895, 0.905, r));
  float v = (r - 0.77) / 0.13;
  float rune = kind < 0.33 ? step(abs(f - 0.5), 0.07) * step(0.15, v) * step(v, 0.85)
             : kind < 0.66 ? step(abs(f - 0.5), 0.22) * step(abs(v - 0.5), 0.06)
             : step(length(vec2((f - 0.5) * 1.6, v - 0.5)), 0.18) * (1.0 - step(length(vec2((f - 0.5) * 1.6, v - 0.5)), 0.1));
  rune *= inBand;
  // Spokes in the inner circle, turning the other way.
  float spoke = (turn - uTime * 0.05) * 12.0;
  float spokes = step(abs(fract(spoke) - 0.5), 0.02) * smoothstep(0.2, 0.3, r) * (1.0 - smoothstep(0.48, 0.5, r));
  float glow = (1.0 - smoothstep(0.0, 1.0, r)) * 0.5 * breathe + band(r, 0.93, 0.08) * 0.35;
  float waves = 0.0;
  for (int i = 0; i < 3; i++) {
    float since = uTime - uPulses[i];
    float wave = band(r, since * 1.6, 0.05 + since * 0.04) * (1.0 - smoothstep(0.0, 0.7, since)) * step(0.0, since);
    waves += wave;
  }
  float lines = rings * breathe + rune * 0.9 + spokes * 0.6;
  vec3 color = mix(uColor, uCore, clamp(rings * 0.25 + waves * 0.6, 0.0, 1.0)) + uAccent * rune * 0.35;
  float a = clamp(lines + glow + waves * 1.2, 0.0, 1.0);
  gl_FragColor = shine(color, a, 0.5 * clamp(lines, 0.0, 1.0));
}
`;

const COLUMN_VERTEX = /* glsl */ `
varying vec2 vUv;
varying float vRim;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec3 toCamera = normalize(cameraPosition - world.xyz);
  vec3 n = normalize(mat3(modelMatrix) * normal);
  vRim = 1.0 - abs(dot(n, toCamera));
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const COLUMN_FRAGMENT = /* glsl */ `
${COMMON}
varying vec2 vUv;
varying float vRim;
void main() {
  // Streaks that climb the column, brightest at its foot and at its edges, fading upward.
  float x = vUv.x * 6.2831853 * 3.0;
  float streaks = 0.55 + 0.45 * sin(x + sin(vUv.y * 9.0 - uTime * 2.0) * 0.6) * sin(x * 2.3 - uTime * 1.3);
  float climb = 0.6 + 0.4 * sin(vUv.y * 14.0 - uTime * 4.0 + vUv.x * 18.0);
  float fade = pow(1.0 - vUv.y, 1.6);
  float a = fade * (0.28 + vRim * 0.8) * streaks * climb;
  gl_FragColor = shine(uColor * mix(0.8, 1.15, fade), a, 0.0);
}
`;

const MOTE_VERTEX = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform float uRadius;
uniform float uHeight;
uniform float uSpeed;
varying vec2 vUv;
varying float vAlpha;
varying float vTint;
void main() {
  float life = mix(1.8, 3.2, aSeed.x) / uSpeed;
  float age = fract(uTime / life + aSeed.y);
  float around = aSeed.z * 6.2831853 + age * 2.0 * uSpeed;
  float reach = uRadius * mix(0.35, 1.0, sqrt(aSeed.w));
  vec3 center = vec3(cos(around) * reach, age * uHeight * mix(0.6, 1.0, aSeed.x), sin(around) * reach);
  float size = uRadius * mix(0.1, 0.2, aSeed.w) * (1.0 - age * 0.4);
  vAlpha = smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.6, 1.0, age)) * (0.65 + 0.35 * sin(uTime * 9.0 + aSeed.z * 30.0));
  vTint = aSeed.y;
  vUv = position.xy + 0.5;
  vec4 mvPosition = modelViewMatrix * vec4(center, 1.0);
  mvPosition.xy += position.xy * size * length(modelMatrix[0].xyz);
  gl_Position = projectionMatrix * mvPosition;
}
`;

const MOTE_FRAGMENT = /* glsl */ `
${COMMON}
uniform float uShape; // 0 cross, 1 star, 2 diamond
varying vec2 vUv;
varying float vAlpha;
varying float vTint;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  vec2 q = abs(p);
  float shape;
  if (uShape < 0.5) shape = max(step(q.x, 0.2) * step(q.y, 0.75), step(q.y, 0.2) * step(q.x, 0.75));
  else if (uShape < 1.5) shape = step(pow(q.x, 0.6) + pow(q.y, 0.6), 1.0);
  else shape = step(q.x + q.y * 0.65, 0.7);
  float halo = pow(max(1.0 - length(p), 0.0), 2.0) * 0.5;
  float a = clamp(shape + halo, 0.0, 1.0) * vAlpha;
  if (a < 0.003) discard;
  vec3 color = mix(mix(uAccent, uColor, step(0.5, vTint)), uCore, shape * 0.2) * 1.1;
  gl_FragColor = shine(color, a, 0.6 * shape);
}
`;

const RIBBON_VERTEX = /* glsl */ `
attribute float aStrand;
uniform float uTime;
uniform float uRadius;
uniform float uHeight;
uniform float uSpeed;
varying vec2 vUv;
void main() {
  float u = uv.x;
  float turns = 1.6;
  float around = u * turns * 6.2831853 + aStrand * 2.0944 + uTime * 1.2 * uSpeed;
  float reach = uRadius * mix(1.05, 0.55, u);
  float y = u * uHeight * 0.95 + (uv.y - 0.5) * uRadius * 0.16 * (1.0 - u * 0.6);
  vUv = vec2(u - uTime * 0.45 * uSpeed - aStrand * 0.33, uv.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(cos(around) * reach, y, sin(around) * reach, 1.0);
}
`;

const RIBBON_FRAGMENT = /* glsl */ `
${COMMON}
varying vec2 vUv;
void main() {
  // A comet runs up each strand: bright head, long fading tail.
  float run = fract(vUv.x);
  float comet = pow(run, 4.0);
  float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
  float a = comet * across;
  if (a < 0.003) discard;
  gl_FragColor = shine(mix(uColor, uCore, comet * 0.5) * 1.1, a, 0.5 * comet);
}
`;

/**
 * Raises an aura and adds it to `scene` (or any object). Stand it under a character with
 * `aura.object`, or add it to the character so it follows.
 * @param {import('three').Object3D} scene
 * @param {AuraOptions} [options]
 */
export function createAura(scene, options = {}) {
  const settings = auraSettings(options);
  const rand = random(settings.seed);
  const shared = {
    uTime: { value: 0 },
    uStrength: { value: 1 },
    uCore: { value: new Color(settings.core) },
    uColor: { value: new Color(settings.color) },
    uAccent: { value: new Color(settings.accent) },
    uRadius: { value: settings.radius },
    uHeight: { value: settings.height },
    uSpeed: { value: settings.speed },
  };
  const pulses = new Vector3(-1e6, -1e6, -1e6);
  /** @param {string} vertexShader @param {string} fragmentShader @param {object} [extra] */
  const material = (vertexShader, fragmentShader, extra = {}) =>
    new ShaderMaterial({
      uniforms: { ...shared, ...extra },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });

  const object = new Group();
  object.name = 'aura';

  const groundGeometry = new PlaneGeometry(settings.radius * 2.3, settings.radius * 2.3).rotateX(
    -Math.PI / 2
  );
  const groundMaterial = material(GROUND_VERTEX, GROUND_FRAGMENT, { uPulses: { value: pulses } });
  const ground = new Mesh(groundGeometry, groundMaterial);
  ground.position.y = 0.02;

  const columnGeometry = new CylinderGeometry(
    settings.radius * 0.95,
    settings.radius * 0.8,
    settings.height,
    40,
    1,
    true
  ).translate(0, settings.height / 2, 0);
  const columnMaterial = material(COLUMN_VERTEX, COLUMN_FRAGMENT);
  const column = new Mesh(columnGeometry, columnMaterial);

  const moteGeometry = new InstancedBufferGeometry();
  moteGeometry.setAttribute(
    'position',
    new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
  );
  moteGeometry.setIndex([0, 1, 2, 0, 2, 3]);
  const count = Math.max(0, Math.floor(settings.motes));
  moteGeometry.setAttribute(
    'aSeed',
    new InstancedBufferAttribute(
      new Float32Array(count * 4).map(() => rand()),
      4
    )
  );
  moteGeometry.instanceCount = count;
  const shapes = { cross: 0, star: 1, diamond: 2 };
  const moteMaterial = material(MOTE_VERTEX, MOTE_FRAGMENT, {
    uShape: { value: shapes[settings.mote] },
  });
  const motes = new Mesh(moteGeometry, moteMaterial);

  // The ribbons: strips along u (up the spiral) and v (across), one per strand.
  const strands = Math.max(0, Math.floor(settings.ribbons));
  const steps = 64;
  const ribbonGeometry = new BufferGeometry();
  /** @type {number[]} */
  const places = [];
  /** @type {number[]} */
  const uvs = [];
  /** @type {number[]} */
  const strandOf = [];
  /** @type {number[]} */
  const index = [];
  for (let s = 0; s < strands; s += 1) {
    const first = places.length / 3;
    for (let i = 0; i <= steps; i += 1)
      for (let j = 0; j < 2; j += 1) {
        places.push(0, 0, 0);
        uvs.push(i / steps, j);
        strandOf.push(s);
      }
    for (let i = 0; i < steps; i += 1) {
      const a = first + i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  ribbonGeometry.setAttribute('position', new Float32BufferAttribute(places, 3));
  ribbonGeometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  ribbonGeometry.setAttribute('aStrand', new Float32BufferAttribute(strandOf, 1));
  ribbonGeometry.setIndex(index);
  const ribbonMaterial = material(RIBBON_VERTEX, RIBBON_FRAGMENT);
  const ribbons = new Mesh(ribbonGeometry, ribbonMaterial);

  // The parts move in their shaders, so none is culled by its geometry's box.
  for (const mesh of [ground, column, motes, ribbons]) mesh.frustumCulled = false;
  ground.renderOrder = -1;
  object.add(ground, column, ribbons, motes);
  scene.add(object);

  let time = 0;
  let next = 0;
  let target = 1;
  return {
    /** The aura's group: stand it under a character, or add it to one. */
    object,
    /**
     * Moves it on by `dt` seconds. Call it every frame.
     * @param {number} dt
     */
    update(dt) {
      time += dt;
      shared.uTime.value = time;
      const strength = shared.uStrength.value;
      shared.uStrength.value = strength + (target - strength) * Math.min(1, dt * 5);
      object.visible = shared.uStrength.value > 0.003;
    },
    /** A wave of light rolls out across the circle: a heal landing, a spell cast. */
    pulse() {
      pulses.setComponent(next, time);
      next = (next + 1) % 3;
    },
    /** Fades it in. */
    show() {
      target = 1;
    },
    /** Fades it out; it stops drawing once gone. */
    hide() {
      target = 0;
    },
    /** Takes it out of the scene and frees its GPU memory. */
    dispose() {
      object.removeFromParent();
      for (const mesh of [ground, column, motes, ribbons]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
