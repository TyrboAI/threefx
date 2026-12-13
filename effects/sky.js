// @ts-check
/**
 * A sky for three.js: a gradient from the horizon up, a sun with its glow, drifting cartoon clouds
 * lit from the sun's side with a bright rim toward it, and at night stars that twinkle and a moon.
 * Three looks to start from: `day`, `sunset` and `night`.
 *
 * It is a dome drawn behind everything, around the camera wherever it goes, in one draw call. Its
 * clouds come from a small tileable texture it makes at start; a frame sends a few numbers to the
 * GPU and allocates nothing. `sun` says where the sun is and its colour, for a light to match.
 *
 * From threefx (https://github.com/TyrboAI/threefx), made by Tyrbo (https://tyrbo.ai).
 * Copyright (c) 2026 TyrboAI. MIT license: this notice stays with the file.
 */
import {
  BackSide,
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RepeatWrapping,
  ShaderMaterial,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';

/**
 * @typedef {object} SkyOptions
 * @property {keyof typeof SKY_PRESETS} [preset] `day` (the default), `sunset` or `night`.
 *   Options below override it.
 * @property {import('three').ColorRepresentation} [zenith] Colour overhead.
 * @property {import('three').ColorRepresentation} [horizon] Colour at the horizon.
 * @property {import('three').ColorRepresentation} [ground] Colour below the horizon.
 * @property {import('three').ColorRepresentation} [sunColor] Colour of the sun (or the moon).
 * @property {import('three').Vector3Like} [sunDirection] Where the sun is, from the viewer.
 * @property {number} [sunSize] How big the sun's disc is; 1 is about as big as the real one.
 * @property {number} [glow] How strongly the sun lights the sky around it.
 * @property {number} [clouds] How much of the sky the clouds cover, 0 to 1.
 * @property {import('three').ColorRepresentation} [cloudLight] Colour of a cloud's sunlit side.
 * @property {import('three').ColorRepresentation} [cloudShade] Colour of its shaded side.
 * @property {[number, number]} [wind] How fast the clouds drift, east and south.
 * @property {number} [stars] How many stars show, 0 to 1.
 * @property {number} [seed] Makes its clouds and stars repeatable; a random one by default.
 */

/** Starting points. Tune one in your own table: `{ ...SKY_PRESETS.sunset, clouds: 0.7 }`. */
export const SKY_PRESETS = Object.freeze({
  day: {
    zenith: '#2f7fd8',
    horizon: '#bfe2ff',
    ground: '#9fb2c2',
    sunColor: '#fff4dc',
    sunDirection: /** @type {import('three').Vector3Like} */ ({ x: 0.35, y: 0.6, z: -0.72 }),
    sunSize: 1,
    glow: 0.6,
    clouds: 0.45,
    cloudLight: '#ffffff',
    cloudShade: '#a9bdd3',
    stars: 0,
  },
  sunset: {
    zenith: '#28306e',
    horizon: '#ff9358',
    ground: '#3d2b3c',
    sunColor: '#ffd08a',
    sunDirection: /** @type {import('three').Vector3Like} */ ({ x: -0.25, y: 0.085, z: -0.97 }),
    sunSize: 1.4,
    glow: 1.3,
    clouds: 0.5,
    cloudLight: '#ffbb85',
    cloudShade: '#8a5576',
    stars: 0.12,
  },
  night: {
    zenith: '#040917',
    horizon: '#1a2a4b',
    ground: '#070b16',
    sunColor: '#e7edff',
    sunDirection: /** @type {import('three').Vector3Like} */ ({ x: 0.4, y: 0.42, z: -0.81 }),
    sunSize: 1.6,
    glow: 0.3,
    clouds: 0.32,
    cloudLight: '#5f72a0',
    cloudShade: '#121a31',
    stars: 1,
  },
});

/** What every sky starts with, under its preset. */
export const SKY_DEFAULTS = Object.freeze({
  wind: /** @type {[number, number]} */ ([0.004, 0.0015]),
});

/**
 * The settings a sky is made with: the defaults, its preset, then the options over them.
 * @param {SkyOptions} [options]
 */
export function skySettings(options = {}) {
  const preset = SKY_PRESETS[options.preset ?? 'day'];
  if (!preset) throw new Error(`sky: no preset named "${String(options.preset)}"`);
  const own = Object.fromEntries(
    Object.entries(options).filter(([key, value]) => key !== 'preset' && value !== undefined)
  );
  return { ...SKY_DEFAULTS, ...preset, seed: Math.random() * 1e6, ...own };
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
 * A tileable texture of billowing noise for the clouds: big shapes (red) and their detail (green).
 * @param {() => number} rand
 * @param {number} [size]
 */
export function cloudTexture(rand, size = 256) {
  const data = new Uint8Array(size * size * 4);
  const octaves = [
    [3, 6, 12, 24],
    [8, 16, 32, 64],
  ];
  octaves.forEach((cellsList, channel) => {
    const layers = cellsList.map((cells) => ({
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
  });
  for (let i = 0; i < size * size; i += 1) data[i * 4 + 3] = 255;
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
varying vec3 vDir;
void main() {
  vDir = position;
  // Turned with the camera but never moved: the sky stays around it, behind everything.
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = vec4(clip.xy, 0.0, clip.w);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uClouds;
uniform float uTime;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunColor;
uniform vec3 uSunDirection;
uniform float uSunSize;
uniform float uGlow;
uniform float uCover;
uniform vec3 uCloudLight;
uniform vec3 uCloudShade;
uniform vec2 uWind;
uniform float uStars;
uniform float uSeed;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + uSeed); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float cloud(vec2 uv) {
  float big = texture2D(uClouds, uv).r;
  float fine = texture2D(uClouds, uv * 2.3 + vec2(0.37, 0.71)).g;
  return big * 0.75 + fine * 0.35;
}
void main() {
  vec3 d = normalize(vDir);
  vec3 sun = normalize(uSunDirection);
  float up = d.y;
  float toward = max(dot(d, sun), 0.0);
  vec3 color = mix(uHorizon, uZenith, pow(smoothstep(0.0, 1.0, up), 0.55));
  // The sun warms the horizon on its side and lights a halo around itself.
  color += uSunColor * uGlow * (pow(1.0 - abs(up), 8.0) * pow(toward, 3.0) * 0.45 + pow(toward, 12.0) * 0.25 + pow(toward, 200.0) * 0.6);
  // Stars, where the sky is dark enough, twinkling.
  vec3 cell = floor(d * 150.0);
  vec3 spot = fract(d * 150.0) - 0.5 - (vec3(hash(cell), hash(cell + 7.1), hash(cell + 3.7)) - 0.5) * 0.6;
  float star = step(1.0 - 0.012 * uStars, hash(cell + 1.3)) * smoothstep(0.16, 0.0, length(spot));
  star *= 0.6 + 0.4 * sin(uTime * 3.0 + hash(cell) * 60.0);
  color += vec3(star) * smoothstep(0.02, 0.25, up) * uStars;
  // The sun's (or the moon's) disc.
  float size = 0.0006 * uSunSize * uSunSize;
  float disc = smoothstep(1.0 - size, 1.0 - size * 0.7, toward);
  color = mix(color, uSunColor * 1.6, disc);
  // Clouds on a flat layer overhead, seen in perspective, drifting with the wind.
  vec2 uv = d.xz / (max(up, 0.0) + 0.1) * 0.22 + uWind * uTime;
  float n = cloud(uv);
  float density = smoothstep(1.0 - uCover, 1.0 - uCover + 0.08, n) * smoothstep(0.0, 0.07, up);
  // A cloud is lit where it thins toward the sun, and its edges shine when the sun is behind it.
  float ahead = texture2D(uClouds, uv + sun.xz * 0.06).r;
  float thick = smoothstep(1.0 - uCover, 1.0 - uCover + 0.3, n);
  float lit = clamp(0.85 - thick * 0.55 + (texture2D(uClouds, uv).r - ahead) * 3.0, 0.0, 1.0);
  vec3 shade = mix(uCloudShade, uCloudLight, lit);
  shade += uSunColor * pow(toward, 6.0) * (1.0 - smoothstep(0.0, 0.5, density)) * uGlow * 1.2;
  color = mix(color, shade, density * 0.97);
  // Below the horizon the ground's colour, softly.
  color = mix(color, uGround, smoothstep(0.0, -0.06, up));
  #ifdef TONE_MAPPING
    color = toneMapping(color);
  #endif
  gl_FragColor = linearToOutputTexel(vec4(color, 1.0));
}
`;

/**
 * Makes a sky and adds it to `scene`. It draws behind everything, around the camera.
 * @param {import('three').Object3D} scene
 * @param {SkyOptions} [options]
 */
export function createSky(scene, options = {}) {
  const settings = skySettings(options);
  const texture = cloudTexture(random(settings.seed));
  const sun = { direction: new Vector3(), color: new Color() };
  const uniforms = {
    uClouds: { value: texture },
    uTime: { value: 0 },
    uZenith: { value: new Color() },
    uHorizon: { value: new Color() },
    uGround: { value: new Color() },
    uSunColor: { value: sun.color },
    uSunDirection: { value: sun.direction },
    uSunSize: { value: 1 },
    uGlow: { value: 1 },
    uCover: { value: 0.5 },
    uCloudLight: { value: new Color() },
    uCloudShade: { value: new Color() },
    uWind: { value: new Vector2() },
    uStars: { value: 0 },
    uSeed: { value: (settings.seed % 1000) / 1000 },
  };
  /** @param {ReturnType<typeof skySettings>} look */
  const apply = (look) => {
    uniforms.uZenith.value.set(look.zenith);
    uniforms.uHorizon.value.set(look.horizon);
    uniforms.uGround.value.set(look.ground);
    sun.color.set(look.sunColor);
    sun.direction.copy(look.sunDirection).normalize();
    uniforms.uSunSize.value = look.sunSize;
    uniforms.uGlow.value = look.glow;
    uniforms.uCover.value = look.clouds;
    uniforms.uCloudLight.value.set(look.cloudLight);
    uniforms.uCloudShade.value.set(look.cloudShade);
    uniforms.uWind.value.set(look.wind[0], look.wind[1]);
    uniforms.uStars.value = look.stars;
  };
  apply(settings);

  const geometry = new SphereGeometry(1, 48, 24);
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    side: BackSide,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'sky';
  // It follows the camera in its shader, so its box never culls it; it draws before the scene.
  mesh.frustumCulled = false;
  mesh.renderOrder = -1e6;
  scene.add(mesh);

  let chosen = { ...options };
  let time = 0;
  return {
    /** The sky's mesh. */
    object: mesh,
    /** Where the sun (or the moon) is and its colour, kept current: aim a light with them. */
    sun,
    /**
     * Moves the clouds and the stars on by `dt` seconds. Call it every frame.
     * @param {number} dt
     */
    update(dt) {
      time += dt;
      uniforms.uTime.value = time;
    },
    /**
     * Changes the sky at once. A preset starts again from that preset with any options given over
     * it; options alone change the sky as it is.
     * @param {SkyOptions} next
     */
    set(next) {
      chosen = next.preset === undefined ? { ...chosen, ...next } : { ...next };
      apply(skySettings({ ...chosen, seed: settings.seed }));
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
