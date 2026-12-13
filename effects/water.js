// @ts-check
/**
 * Stylized water for three.js: a surface that rolls with Gerstner waves, pale on the crests and
 * deep in the troughs, mirrors the sky at a glance, glints in the sun and carries drifting lines of
 * foam. Taps or splashes leave rings that spread and fade, and `heightAt` tells a floating boat or
 * barrel where the surface is. Three looks to start from: `lagoon`, `ocean` and `night`.
 *
 * The waves move on the GPU from the clock: a frame sends a few numbers, allocates nothing, and the
 * water is one draw call.
 *
 * From threefx (https://github.com/TyrboAI/threefx), made by Tyrbo (https://tyrbo.ai).
 * Copyright (c) 2026 TyrboAI. MIT license: this notice stays with the file.
 */
import {
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
  Vector4,
} from 'three';

/**
 * A wave: the way it runs (an angle in radians, 0 along +x), its length from crest to crest in
 * world units, and its steepness, 0 for flat to 1 for sharp crests.
 * @typedef {{ angle: number, length: number, steepness: number }} Wave
 */

/**
 * @typedef {object} WaterOptions
 * @property {keyof typeof WATER_PRESETS} [preset] `lagoon` (the default), `ocean` or `night`.
 *   Options below override it.
 * @property {number} [size] Width of the square of water, in world units.
 * @property {number} [segments] Rows of the grid the waves move; more for smoother big waves.
 * @property {Wave[]} [waves] Up to four waves; their steepness should add up to less than 1.
 * @property {number} [speed] How fast the waves run; 1 is as fast as real waves of their length.
 * @property {import('three').ColorRepresentation} [deep] Colour in the troughs.
 * @property {import('three').ColorRepresentation} [shallow] Colour on the crests.
 * @property {import('three').ColorRepresentation} [sky] Colour the water mirrors overhead.
 * @property {import('three').ColorRepresentation} [horizon] Colour it mirrors at the horizon.
 * @property {import('three').ColorRepresentation} [foam] Colour of the foam.
 * @property {import('three').ColorRepresentation} [sun] Colour of the sun's glints.
 * @property {import('three').Vector3Like} [sunDirection] Where the sun is, from the water.
 * @property {number} [foamLines] How much of the drifting foam pattern shows, 0 to 1.
 * @property {number} [seed] Makes its foam repeatable; a random one by default.
 */

/** Starting points. Tune one in your own table: `{ ...WATER_PRESETS.ocean, speed: 0.6 }`. */
export const WATER_PRESETS = Object.freeze({
  lagoon: {
    deep: '#0a5f8c',
    shallow: '#26c2bd',
    sky: '#8fd0ff',
    horizon: '#c2e8fb',
    foam: '#ffffff',
    sun: '#fff4d6',
    foamLines: 0.75,
    speed: 0.8,
    waves: [
      { angle: 0.4, length: 11, steepness: 0.09 },
      { angle: 1.5, length: 6.5, steepness: 0.08 },
      { angle: -0.5, length: 3.6, steepness: 0.07 },
      { angle: 2.6, length: 2.1, steepness: 0.05 },
    ],
  },
  ocean: {
    deep: '#05223a',
    shallow: '#16708f',
    sky: '#7aa3c8',
    horizon: '#c4d8e8',
    foam: '#f2f7fa',
    sun: '#fff1d0',
    foamLines: 0.35,
    speed: 1,
    waves: [
      { angle: 0.2, length: 16, steepness: 0.26 },
      { angle: 0.9, length: 9, steepness: 0.2 },
      { angle: -0.4, length: 5, steepness: 0.14 },
      { angle: 2.1, length: 2.6, steepness: 0.1 },
    ],
  },
  night: {
    deep: '#030b18',
    shallow: '#0e3a57',
    sky: '#16284a',
    horizon: '#2a3f66',
    foam: '#9fb8d6',
    sun: '#e3ecff',
    foamLines: 0.45,
    speed: 0.7,
    waves: [
      { angle: 0.4, length: 11, steepness: 0.11 },
      { angle: 1.5, length: 6.5, steepness: 0.1 },
      { angle: -0.5, length: 3.6, steepness: 0.08 },
      { angle: 2.6, length: 2.1, steepness: 0.06 },
    ],
  },
});

/** What every water starts with, under its preset. */
export const WATER_DEFAULTS = Object.freeze({
  size: 60,
  segments: 160,
  sunDirection: /** @type {import('three').Vector3Like} */ ({ x: -0.4, y: 0.35, z: -0.85 }),
});

/** Rings alive at once; the oldest is reused. */
export const RIPPLES = 6;

/**
 * The settings water is made with: the defaults, its preset, then the options over them.
 * @param {WaterOptions} [options]
 */
export function waterSettings(options = {}) {
  const preset = WATER_PRESETS[options.preset ?? 'lagoon'];
  if (!preset) throw new Error(`water: no preset named "${String(options.preset)}"`);
  const own = Object.fromEntries(
    Object.entries(options).filter(([key, value]) => key !== 'preset' && value !== undefined)
  );
  const settings = { ...WATER_DEFAULTS, ...preset, seed: Math.random() * 1e6, ...own };
  return { ...settings, waves: settings.waves.slice(0, 4) };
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
 * A tileable texture for the surface's detail: two layers of soft noise (red, green) and the edges
 * of a pattern of cells, where foam gathers (blue).
 * @param {() => number} rand
 * @param {number} [size]
 */
export function waterTexture(rand, size = 256) {
  const data = new Uint8Array(size * size * 4);
  for (let channel = 0; channel < 2; channel += 1) {
    const layers = [4, 8, 16, 32].map((cells) => ({
      cells,
      grid: Float32Array.from({ length: cells * cells }, rand),
    }));
    for (let y = 0; y < size; y += 1)
      for (let x = 0; x < size; x += 1) {
        let value = 0;
        let weight = 0.53;
        for (const { cells, grid } of layers) {
          const gx = (x / size) * cells;
          const gy = (y / size) * cells;
          const x0 = Math.floor(gx);
          const y0 = Math.floor(gy);
          const fx = smooth(gx - x0);
          const fy = smooth(gy - y0);
          const at = (/** @type {number} */ i, /** @type {number} */ j) =>
            grid[(j % cells) * cells + (i % cells)] ?? 0;
          const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
          const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
          value += (top + (bottom - top) * fy) * weight;
          weight *= 0.5;
        }
        data[(y * size + x) * 4 + channel] = Math.round(Math.min(1, value) * 255);
      }
  }
  // Cells: one point in each of 8 by 8, wrapped so the pattern tiles.
  const cells = 8;
  const points = Float32Array.from({ length: cells * cells * 2 }, rand);
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) {
      const gx = (x / size) * cells;
      const gy = (y / size) * cells;
      let near = 9;
      let next = 9;
      for (let j = -1; j <= 1; j += 1)
        for (let i = -1; i <= 1; i += 1) {
          const cx = Math.floor(gx) + i;
          const cy = Math.floor(gy) + j;
          const k = (((cy + cells) % cells) * cells + ((cx + cells) % cells)) * 2;
          const d = Math.hypot(cx + (points[k] ?? 0) - gx, cy + (points[k + 1] ?? 0) - gy);
          if (d < near) [near, next] = [d, near];
          else if (d < next) next = d;
        }
      data[(y * size + x) * 4 + 2] = Math.round(Math.min(1, (next - near) * 1.4) * 255);
      data[(y * size + x) * 4 + 3] = 255;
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

/**
 * Where the waves carry the point of the surface that rests at (x, z): its sideways shift and its
 * height, written into `out` as x, y, z.
 * @param {readonly Wave[]} waves @param {number} speed @param {number} time
 * @param {number} x @param {number} z @param {import('three').Vector3} out
 */
export function waveOffset(waves, speed, time, x, z, out) {
  out.set(0, 0, 0);
  for (const wave of waves) {
    const k = (2 * Math.PI) / wave.length;
    const dx = Math.cos(wave.angle);
    const dz = Math.sin(wave.angle);
    const f = k * (dx * x + dz * z - Math.sqrt(9.8 / k) * speed * time);
    const a = wave.steepness / k;
    out.x += dx * a * Math.cos(f);
    out.y += a * Math.sin(f);
    out.z += dz * a * Math.cos(f);
  }
  return out;
}

const VERTEX = /* glsl */ `
#include <fog_pars_vertex>
uniform vec4 uWaves[4]; // way x, way z, steepness, length
uniform float uTime;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vCrest;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec3 p = world.xyz;
  vec3 shift = vec3(0.0);
  vec3 tangent = vec3(1.0, 0.0, 0.0);
  vec3 binormal = vec3(0.0, 0.0, 1.0);
  float reach = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 w = uWaves[i];
    if (w.w <= 0.0) continue;
    float k = 6.2831853 / w.w;
    float f = k * (dot(w.xy, world.xz) - sqrt(9.8 / k) * uTime);
    float a = w.z / k;
    float s = sin(f);
    float c = cos(f);
    shift += vec3(w.x * a * c, a * s, w.y * a * c);
    tangent += vec3(-w.x * w.x * w.z * s, w.x * w.z * c, -w.x * w.y * w.z * s);
    binormal += vec3(-w.x * w.y * w.z * s, w.y * w.z * c, -w.y * w.y * w.z * s);
    reach += a;
  }
  p += shift;
  vWorld = p;
  vNormal = normalize(cross(binormal, tangent));
  vCrest = shift.y / max(reach, 1e-4); // -1 in a trough, 1 on a crest
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
#include <fog_pars_fragment>
uniform sampler2D uDetail;
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uSky;
uniform vec3 uHorizon;
uniform vec3 uFoam;
uniform vec3 uSun;
uniform vec3 uSunDirection;
uniform float uFoamLines;
uniform vec4 uRipples[${RIPPLES}]; // x, z, the time it began, strength
varying vec3 vWorld;
varying vec3 vNormal;
varying float vCrest;
// A ring that spreads from where the water was struck: its height, and its front's nearness.
vec2 ring(vec2 p, vec4 r) {
  float t = uTime - r.z;
  if (r.w <= 0.0 || t < 0.0 || t > 3.0) return vec2(0.0);
  float front = length(p - r.xy) - t * 1.1;
  float fade = exp(-t * 1.5) * r.w;
  return vec2(sin(front * 7.0) * exp(-front * front * 3.0) * fade, exp(-front * front * 30.0) * fade);
}
vec3 rings(vec2 p) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec2 here = ring(p, uRipples[i]);
    vec2 east = ring(p + vec2(0.04, 0.0), uRipples[i]);
    vec2 south = ring(p + vec2(0.0, 0.04), uRipples[i]);
    sum += vec3((east.x - here.x) / 0.04, (south.x - here.x) / 0.04, here.y);
  }
  return sum;
}
void main() {
  vec2 uv = vWorld.xz * 0.06;
  // Two layers of small ripples, drifting apart, bend the light.
  vec4 a = texture2D(uDetail, uv + uTime * vec2(0.011, 0.007));
  vec4 b = texture2D(uDetail, uv * 1.9 - uTime * vec2(0.008, 0.013));
  vec3 struck = rings(vWorld.xz);
  vec3 n = normalize(vNormal + vec3(a.r - 0.5 + b.g - 0.5, 0.0, a.g - 0.5 + b.r - 0.5) * 0.16 - vec3(struck.x, 0.0, struck.y) * 0.12);
  vec3 view = normalize(cameraPosition - vWorld);
  float facing = max(dot(n, view), 0.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
  // Looking down shows the water's own colour, paler on the crests; a low look mirrors the sky.
  float crest = vCrest + (a.r - 0.5) * 0.6;
  vec3 body = mix(uDeep, uShallow, clamp(0.15 + 0.55 * smoothstep(0.15, 0.85, facing) + 0.3 * crest, 0.0, 1.0));
  vec3 mirrored = mix(uHorizon, uSky, smoothstep(0.0, 0.6, reflect(-view, n).y));
  vec3 color = mix(body, mirrored, clamp(fresnel, 0.0, 0.7));
  // The sun's glints: a crisp highlight, and glitter where small ripples catch it.
  vec3 toSun = normalize(uSunDirection);
  float glint = max(dot(reflect(-toSun, n), view), 0.0);
  // Up close the glints break into sparkles; far off they soften into a path, never a blot.
  float sparkle = smoothstep(0.6, 0.85, texture2D(uDetail, vWorld.xz * 3.1 + uTime * vec2(0.05, -0.04)).g);
  float far = smoothstep(8.0, 30.0, length(cameraPosition - vWorld));
  color += uSun * (smoothstep(0.982, 0.994, glint) * mix(0.15 + 1.8 * sparkle, 0.45, far) + pow(glint, 160.0) * 0.3);
  // Foam: in drifting lines along the edges of the cells.
  vec2 warp = (vec2(a.g, b.r) - 0.5) * 0.12;
  float cells = texture2D(uDetail, vWorld.xz * 0.045 + warp + uTime * vec2(0.004, 0.006)).b;
  float lines = (1.0 - smoothstep(0.03, 0.065, cells)) * smoothstep(0.35, 0.7, b.g) * uFoamLines;
  // On the crests the lines of foam thicken into lace.
  float caps = smoothstep(0.65, 0.9, crest) * (1.0 - smoothstep(0.04, 0.2, cells));
  float foam = clamp(max(lines * 0.8, caps * 0.9) + struck.z * 0.35, 0.0, 1.0);
  color = mix(color, uFoam, foam);
  #ifdef TONE_MAPPING
    color = toneMapping(color);
  #endif
  gl_FragColor = linearToOutputTexel(vec4(color, 1.0));
  #include <fog_fragment>
}
`;

/**
 * Makes water and adds it to `scene`, its middle at `position` (the origin by default).
 * @param {import('three').Object3D} scene
 * @param {WaterOptions & { position?: import('three').Vector3Like }} [options]
 */
export function createWater(scene, options = {}) {
  const { position, ...rest } = options;
  const settings = waterSettings(rest);
  const texture = waterTexture(random(settings.seed));
  const geometry = new PlaneGeometry(
    settings.size,
    settings.size,
    settings.segments,
    settings.segments
  ).rotateX(-Math.PI / 2);
  const waves = Array.from({ length: 4 }, (_, i) => {
    const wave = settings.waves[i];
    return wave
      ? new Vector4(Math.cos(wave.angle), Math.sin(wave.angle), wave.steepness, wave.length)
      : new Vector4();
  });
  const ripples = Array.from({ length: RIPPLES }, () => new Vector4());
  const sunDirection = new Vector3().copy(settings.sunDirection).normalize();
  const uniforms = {
    ...UniformsUtils.clone(UniformsLib.fog),
    uDetail: { value: texture },
    uTime: { value: 0 },
    uWaves: { value: waves },
    uDeep: { value: new Color(settings.deep) },
    uShallow: { value: new Color(settings.shallow) },
    uSky: { value: new Color(settings.sky) },
    uHorizon: { value: new Color(settings.horizon) },
    uFoam: { value: new Color(settings.foam) },
    uSun: { value: new Color(settings.sun) },
    uSunDirection: { value: sunDirection },
    uFoamLines: { value: settings.foamLines },
    uRipples: { value: ripples },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    fog: true,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'water';
  if (position) mesh.position.copy(position);
  // The waves lift the surface past its flat box, so it is never culled for that.
  mesh.frustumCulled = false;
  scene.add(mesh);

  const at = new Vector3();
  let time = 0;
  let nextRipple = 0;
  return {
    /** The water's mesh; move it to move the water. */
    object: mesh,
    /**
     * Moves the waves on by `dt` seconds. Call it every frame.
     * @param {number} dt
     */
    update(dt) {
      time += dt;
      uniforms.uTime.value = time * settings.speed;
    },
    /**
     * Height of the surface at (x, z) in world space, for a boat or a barrel to float at.
     * @param {number} x @param {number} z
     */
    heightAt(x, z) {
      const t = time * settings.speed;
      // The waves carry the surface sideways too: find the point that lands on (x, z).
      let px = x - mesh.position.x;
      let pz = z - mesh.position.z;
      for (let i = 0; i < 4; i += 1) {
        waveOffset(settings.waves, 1, t, px, pz, at);
        px = x - mesh.position.x - at.x;
        pz = z - mesh.position.z - at.z;
      }
      return mesh.position.y + waveOffset(settings.waves, 1, t, px, pz, at).y;
    },
    /**
     * Strikes the water at (x, z) in world space: a ring spreads from there and fades.
     * @param {number} x @param {number} z @param {number} [strength] 1 for a stone, more for a splash
     */
    ripple(x, z, strength = 1) {
      ripples[nextRipple]?.set(x, z, time * settings.speed, strength);
      nextRipple = (nextRipple + 1) % RIPPLES;
    },
    /**
     * Moves the sun the water glints with.
     * @param {import('three').Vector3Like} direction from the water toward the sun
     */
    setSun(direction) {
      sunDirection.copy(direction).normalize();
    },
    /** Takes it out of the scene and frees its GPU memory. */
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
}
