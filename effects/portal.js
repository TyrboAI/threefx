// @ts-check
/**
 * A portal for a three.js game: a swirling vortex that pulls the eye into its depth, a crackling
 * rim, motes drawn spiralling in, and light spilled on the ground beneath. It opens from a point
 * and snaps shut. Three colours to start from: `arcane` (violet), `fel` (green) and `ice` (blue).
 *
 * Everything moves on the GPU from the clock: a frame sends a few numbers and allocates nothing.
 *
 * From threefx (https://github.com/TyrboAI/threefx), made by Tyrbo (https://tyrbo.ai).
 * Copyright (c) 2026 TyrboAI. MIT license: this notice stays with the file.
 */
import {
  Color,
  CustomBlending,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
} from 'three';

/**
 * @typedef {object} PortalOptions
 * @property {keyof typeof PORTAL_PRESETS} [preset] `arcane` (the default), `fel` or `ice`.
 *   Options below override it.
 * @property {number} [width] Width of the opening, in world units.
 * @property {number} [height] Height of the opening.
 * @property {import('three').ColorRepresentation} [deep] Colour deep inside the vortex.
 * @property {import('three').ColorRepresentation} [color] The vortex's colour.
 * @property {import('three').ColorRepresentation} [rim] Colour of the rim and the motes.
 * @property {number} [motes] Motes drawn in at once.
 * @property {number} [spin] How fast it swirls; 1 by default.
 * @property {boolean} [ground] Light spilled on the ground below it.
 * @property {boolean} [open] Start open (the default) or shut, to `open()` later.
 * @property {number} [seed] Makes it repeatable; a random one by default.
 */

/** Starting points. Tune one in your own table: `{ ...PORTAL_PRESETS.ice, width: 3 }`. */
export const PORTAL_PRESETS = Object.freeze({
  arcane: { deep: '#12021f', color: '#8b3dff', rim: '#f0d2ff' },
  fel: { deep: '#021407', color: '#2fd65a', rim: '#e2ffc8' },
  ice: { deep: '#01101f', color: '#2c95ff', rim: '#e0f6ff' },
});

/** What every portal starts with, whatever its colours. */
const DEFAULTS = Object.freeze({
  width: 2.2,
  height: 3,
  motes: 70,
  spin: 1,
  ground: true,
  open: true,
});

/**
 * The settings a portal is made with: the defaults and the preset's, then the options over them.
 * @param {PortalOptions} [options]
 */
export function portalSettings(options = {}) {
  const preset = PORTAL_PRESETS[options.preset ?? 'arcane'];
  if (!preset) throw new Error(`portal: no preset named "${String(options.preset)}"`);
  const own = Object.fromEntries(
    Object.entries(options).filter(([key, value]) => key !== 'preset' && value !== undefined)
  );
  return { ...DEFAULTS, ...preset, seed: Math.random() * 1e6, ...own };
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
  // No mipmaps: the vortex reads it around a seam where the angle wraps, and a mipmap would show
  // that seam as a line. The picture is always drawn larger than it is, so none are needed.
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** The GLSL every part shares: its colours, the clock, how open it is, and the output. */
const COMMON = /* glsl */ `
uniform float uTime;
uniform float uOpen;
uniform float uSpin;
uniform vec3 uDeep;
uniform vec3 uColor;
uniform vec3 uRim;
vec4 shine(vec3 color, float a, float cover) {
  vec3 c = color;
  #ifdef TONE_MAPPING
    c = toneMapping(c);
  #endif
  c = linearToOutputTexel(vec4(c, 1.0)).rgb;
  return vec4(c * a, a * max(cover, min(1.0, max(c.r, max(c.g, c.b)))));
}
`;

const DISC_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const DISC_FRAGMENT = /* glsl */ `
${COMMON}
uniform sampler2D uNoise;
varying vec2 vUv;
void main() {
  // The quad is 1.4 times the opening, so the rim's glow has room beyond it.
  vec2 p = (vUv - 0.5) * 2.8;
  float open = max(uOpen, 1e-3);
  float r = length(p) / open;
  if (r > 1.4) discard;
  float t = uTime * uSpin;
  float turn = atan(p.y, p.x) / 6.2831853;
  // Inside: a tunnel that twists harder toward its middle and pulls inward forever.
  float depth = log(max(r, 0.02));
  vec2 tunnel = vec2(turn * 3.0 + t * 0.12 - 0.35 / max(r, 0.08), depth * 0.9 + t * 0.55);
  float n = texture2D(uNoise, tunnel).r;
  float m = texture2D(uNoise, tunnel * vec2(2.0, 1.6) + vec2(0.37, t * 0.2)).g;
  float arms = 0.5 + 0.5 * sin(turn * 6.2831853 * 3.0 + 3.5 / max(r, 0.1) - t * 3.0);
  float swirl = clamp(n * 0.75 + m * 0.45 + arms * 0.35 - 0.3, 0.0, 1.0);
  float edge = smoothstep(0.35, 1.0, r);
  vec3 inside = mix(uDeep, uColor * 1.2, swirl * (0.35 + edge * 0.85));
  inside = mix(inside, uRim, pow(swirl, 3.0) * edge * 0.8);
  inside *= mix(0.5, 1.0, smoothstep(0.0, 0.5, r));
  // The rim: a bright crackling band, and a glow that spills past it.
  float crackle = texture2D(uNoise, vec2(turn * 6.0 - t * 0.4, t * 0.7)).b;
  float width = 0.035 + crackle * 0.05;
  float off = (r - 1.0) / width;
  float rim = exp(-off * off) * (0.7 + crackle * 0.6);
  float halo = exp(-max(r - 1.0, 0.0) * 7.0) * step(1.0, r) * 0.55;
  float body = 1.0 - smoothstep(0.97, 1.0, r);
  vec3 color = inside * body + uRim * (rim * 1.4) + uColor * halo * 1.3;
  float a = clamp(body + rim + halo, 0.0, 1.0) * smoothstep(0.0, 0.05, uOpen);
  if (a < 0.003) discard;
  gl_FragColor = shine(color, a, body);
}
`;

const MOTE_VERTEX = /* glsl */ `
attribute vec4 aSeed;
uniform float uTime;
uniform float uOpen;
uniform float uSpin;
uniform vec2 uSize;
varying vec2 vUv;
varying float vAlpha;
void main() {
  float life = mix(1.2, 2.4, aSeed.x) / uSpin;
  float age = fract(uTime / life + aSeed.y);
  // Each mote starts outside the rim and spirals in, faster as it nears the middle.
  float pull = age * age;
  float reach = mix(1.55, 0.05, pull) * mix(0.9, 1.2, aSeed.z);
  float around = aSeed.w * 6.2831853 + pull * 4.0 * uSpin;
  vec3 center = vec3(cos(around) * reach * uSize.x * 0.5, sin(around) * reach * uSize.y * 0.5, (1.0 - pull) * (aSeed.z - 0.5) * 0.6);
  center.xy *= uOpen;
  float size = mix(0.08, 0.15, aSeed.x) * (1.0 - pull * 0.7) * length(modelMatrix[0].xyz);
  vAlpha = smoothstep(0.0, 0.2, age) * (1.0 - smoothstep(0.8, 1.0, age)) * uOpen;
  vUv = position.xy + 0.5;
  vec4 mvPosition = modelViewMatrix * vec4(center, 1.0);
  mvPosition.xy += position.xy * size;
  gl_Position = projectionMatrix * mvPosition;
}
`;

const MOTE_FRAGMENT = /* glsl */ `
${COMMON}
varying vec2 vUv;
varying float vAlpha;
void main() {
  float d = length(vUv - 0.5) * 2.0;
  float a = pow(max(1.0 - d, 0.0), 2.0) * vAlpha;
  if (a < 0.003) discard;
  gl_FragColor = shine(mix(uColor, uRim, 0.45) * 1.4, a, 0.3);
}
`;

const GROUND_FRAGMENT = /* glsl */ `
${COMMON}
varying vec2 vUv;
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float glow = pow(max(1.0 - length(p * vec2(1.0, 1.8)), 0.0), 2.2);
  float flicker = 0.9 + 0.1 * sin(uTime * 7.0) * sin(uTime * 3.3);
  float a = glow * 0.75 * flicker * uOpen;
  if (a < 0.003) discard;
  gl_FragColor = shine(uColor, a, 0.0);
}
`;

/**
 * Makes a portal and adds it to `scene` (or any object). It stands on its bottom edge, facing +z:
 * place and turn it with `portal.object`.
 * @param {import('three').Object3D} scene
 * @param {PortalOptions} [options]
 */
export function createPortal(scene, options = {}) {
  const settings = portalSettings(options);
  const rand = random(settings.seed);
  const noise = noiseTexture(rand);
  const shared = {
    uTime: { value: 0 },
    uOpen: { value: settings.open ? 1 : 0 },
    uSpin: { value: settings.spin },
    uDeep: { value: new Color(settings.deep) },
    uColor: { value: new Color(settings.color) },
    uRim: { value: new Color(settings.rim) },
  };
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
  object.name = 'portal';
  const { width, height } = settings;
  const middle = height / 2;

  const discGeometry = new PlaneGeometry(width * 1.4, height * 1.4);
  const discMaterial = material(DISC_VERTEX, DISC_FRAGMENT, { uNoise: { value: noise } });
  const disc = new Mesh(discGeometry, discMaterial);
  disc.position.y = middle;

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
  const moteMaterial = material(MOTE_VERTEX, MOTE_FRAGMENT, {
    uSize: { value: [width, height] },
  });
  const motes = new Mesh(moteGeometry, moteMaterial);
  motes.position.y = middle;
  // The motes move in their shader, so they are not culled by the quad's box.
  motes.frustumCulled = false;

  const groundGeometry = new PlaneGeometry(width * 2.4, width * 2.4).rotateX(-Math.PI / 2);
  const groundMaterial = material(DISC_VERTEX, GROUND_FRAGMENT);
  const ground = new Mesh(groundGeometry, groundMaterial);
  ground.position.set(0, 0.02, width * 0.35);
  ground.visible = settings.ground;
  ground.renderOrder = -1;

  object.add(ground, disc, motes);
  scene.add(object);

  let time = 0;
  let target = shared.uOpen.value;
  let shown = target;
  return {
    /** The portal's group: it stands on its bottom edge at the origin, facing +z. */
    object,
    /**
     * Moves it on by `dt` seconds. Call it every frame.
     * @param {number} dt
     */
    update(dt) {
      time += dt;
      shared.uTime.value = time;
      // Opening overshoots a little and settles; closing snaps shut.
      shown += (target - shown) * Math.min(1, dt * (target > shown ? 2.2 : 6));
      const open = target > 0 ? shown + Math.sin(shown * Math.PI) * 0.12 : shown;
      shared.uOpen.value = Math.max(0, open);
      object.visible = shared.uOpen.value > 0.002;
    },
    /** Opens it from a point. */
    open() {
      target = 1;
    },
    /** Shuts it. */
    close() {
      target = 0;
    },
    /** Whether it is open or opening. */
    get isOpen() {
      return target > 0;
    },
    /** Takes it out of the scene and frees its GPU memory. */
    dispose() {
      object.removeFromParent();
      for (const mesh of [disc, motes, ground]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      noise.dispose();
    },
  };
}
