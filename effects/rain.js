// @ts-check
/**
 * Rain for a three.js scene: thousands of streaks slanted by the wind, falling in a box that
 * follows the camera, and where each drop lands a ripple on the ground and a small crown of
 * droplets. Every drop and splash is worked out on the GPU from its seed and the clock: a frame
 * sends a few numbers, allocates nothing, and draws the rain in two calls.
 *
 * From threefx (https://github.com/TyrboAI/threefx), made by Tyrbo (https://tyrbo.ai).
 * Copyright (c) 2026 TyrboAI. MIT license: this notice stays with the file.
 */
import {
  Color,
  CustomBlending,
  Float32BufferAttribute,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  ShaderMaterial,
  UniformsLib,
  UniformsUtils,
  Vector3,
  Vector4,
} from 'three';

/**
 * @typedef {object} RainOptions
 * @property {number} [drops] Drops falling at once; fewer for a drizzle or a phone.
 * @property {number} [splashes] Share of the drops that splash where they land, 0 to 1.
 * @property {number} [area] Width of the box of rain around the camera, in world units.
 * @property {number} [height] Height it falls from, above the ground.
 * @property {number} [ground] Height of the ground the drops splash on.
 * @property {number} [speed] Units a second a drop falls.
 * @property {[number, number, number]} [wind] Units a second the wind carries a drop sideways.
 * @property {number} [length] Length of a streak.
 * @property {number} [width] Width of a streak.
 * @property {import('three').ColorRepresentation} [color] Colour of the rain.
 * @property {number} [opacity] How strong it shows, 0 to 1.
 * @property {{ position: import('three').Vector3Like, color?: import('three').ColorRepresentation,
 *   range?: number }} [lamp] A light the drops catch near it: a street lamp, a torch.
 * @property {number} [seed] Makes it repeatable; a random one by default.
 */

/** The defaults: a steady shower around a camera a few metres up. */
export const RAIN_DEFAULTS = Object.freeze({
  drops: 2400,
  splashes: 0.25,
  area: 22,
  height: 12,
  ground: 0,
  speed: 13,
  wind: /** @type {[number, number, number]} */ ([1.6, 0, 0.5]),
  length: 0.55,
  width: 0.015,
  color: '#b9c9da',
  opacity: 0.55,
});

/**
 * The settings rain is made with: the defaults, then the options over them.
 * @param {RainOptions} [options]
 */
export function rainSettings(options = {}) {
  const own = Object.fromEntries(Object.entries(options).filter(([, v]) => v !== undefined));
  return { ...RAIN_DEFAULTS, seed: Math.random() * 1e6, ...own };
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

/** Where a drop is: the same in the streaks and the splashes, so a splash lands under its drop. */
const DROP = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aSeed;
uniform float uTime;
uniform float uHeight;
uniform float uArea;
uniform float uSpeed;
uniform float uGround;
uniform vec3 uWind;
uniform vec3 uFollow;
uniform vec4 uLamp; // a light's place and reach
varying float vLit;
float lampOn(vec3 at) { float d = distance(at, uLamp.xyz) / max(uLamp.w, 1e-3); return pow(max(1.0 - d, 0.0), 1.5) * step(1e-3, uLamp.w); }
float hash(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float dropSpeed() { return uSpeed * mix(0.85, 1.15, aSeed.z); }
float dropPeriod() { return uHeight / dropSpeed(); }
// Where the drop of fall number 'cycle' is, a share k of the way down.
vec3 dropAt(float cycle, float k) {
  vec2 base = vec2(hash(aSeed.x * 71.3 + cycle * 1.31), hash(aSeed.w * 53.7 + cycle * 2.17)) * uArea;
  vec2 drift = uWind.xz * (k * dropPeriod());
  vec2 xz = uFollow.xz + (fract((base + drift - uFollow.xz) / uArea) - 0.5) * uArea;
  return vec3(xz.x, uGround + uHeight * (1.0 - k), xz.y);
}
`;

const STREAK_VERTEX = /* glsl */ `
${DROP}
uniform float uLength;
uniform float uWidth;
varying vec2 vUv;
varying float vAlpha;
void main() {
  float phase = uTime / dropPeriod() + aSeed.y;
  float k = fract(phase);
  vec3 head = dropAt(floor(phase), k);
  vec3 way = normalize(vec3(uWind.x, -dropSpeed(), uWind.z));
  vec3 tail = head - way * uLength * mix(0.7, 1.3, aSeed.x);
  vLit = lampOn(head);
  vec4 a = viewMatrix * vec4(head, 1.0);
  vec4 b = viewMatrix * vec4(tail, 1.0);
  vec2 along = a.xy - b.xy;
  float len = length(along);
  vec2 dir = len > 1e-5 ? along / len : vec2(0.0, 1.0);
  vec4 mvPosition = mix(b, a, position.y + 0.5);
  mvPosition.xy += vec2(dir.y, -dir.x) * position.x * uWidth * (1.0 + vLit * 1.5);
  // Drops right at the lens would be huge smears: they fade in from a little way off.
  float near = smoothstep(0.6, 2.0, -mvPosition.z);
  vAlpha = near * (1.0 - smoothstep(0.96, 1.0, k)) * mix(0.5, 1.0, aSeed.w);
  vUv = position.xy + 0.5;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const SPLASH_VERTEX = /* glsl */ `
${DROP}
attribute float aKind; // 0: a ripple on the ground, 1: a crown of droplets
varying vec2 vUv;
varying float vAlpha;
varying float vAge;
varying float vKind;
void main() {
  float period = dropPeriod();
  float phase = uTime / period + aSeed.y;
  float since = fract(phase) * period;
  // The splash of the fall that just ended, where that drop met the ground.
  vec3 at = dropAt(floor(phase) - 1.0, 1.0);
  vLit = lampOn(at);
  float life = aKind < 0.5 ? 0.38 : 0.22;
  float k = since / life;
  vAge = k;
  vKind = aKind;
  vUv = position.xy + 0.5;
  vAlpha = (1.0 - k) * step(k, 1.0);
  vec4 mvPosition;
  if (aKind < 0.5) {
    float r = mix(0.04, 0.32, sqrt(k)) * mix(0.7, 1.2, aSeed.z);
    mvPosition = viewMatrix * vec4(at + vec3(position.x * r * 2.0, 0.01, -position.y * r * 2.0), 1.0);
  } else {
    mvPosition = viewMatrix * vec4(at + vec3(0.0, 0.06, 0.0), 1.0);
    mvPosition.xy += position.xy * 0.22 * mix(0.8, 1.2, aSeed.x);
  }
  if (vAlpha <= 0.0) mvPosition = vec4(0.0, 0.0, 1.0, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
#include <fog_pars_fragment>
uniform vec3 uColor;
uniform vec3 uLampColor;
uniform float uOpacity;
varying vec2 vUv;
varying float vAlpha;
varying float vLit;
#ifdef SPLASH
varying float vAge;
varying float vKind;
#endif
void main() {
  float a = vAlpha * uOpacity;
#ifdef SPLASH
  vec2 p = (vUv - 0.5) * 2.0;
  if (vKind < 0.5) {
    float off = (length(p) - 0.85) / mix(0.12, 0.05, vAge);
    a *= exp(-off * off) * 0.55;
  } else {
    // A crown: droplets thrown up and out in arcs from the point of impact.
    float drops = 0.0;
    for (int i = 0; i < 5; i++) {
      float side = (float(i) - 2.0) * 0.38;
      vec2 at = vec2(side * vAge * 1.6, -0.75 + (1.2 - abs(side)) * vAge * 2.2 - vAge * vAge * 2.2);
      drops += smoothstep(0.11, 0.0, length(p - at));
    }
    a *= min(drops, 1.0);
  }
#else
  float across = abs(vUv.x - 0.5) * 2.0;
  a *= (1.0 - across * across) * mix(0.15, 1.0, vUv.y);
#endif
  a = min(1.0, a * (1.0 + vLit * 4.0));
  if (a < 0.003) discard;
  // Near the lamp a drop takes its colour, so the light shows warm rather than washed white.
  vec3 c = mix(uColor, uLampColor * 2.2, min(1.0, vLit * 1.6));
  #ifdef TONE_MAPPING
    c = toneMapping(c);
  #endif
  c = linearToOutputTexel(vec4(c, 1.0)).rgb;
  gl_FragColor = vec4(c * a, a * 0.6);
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

/** The one quad every streak and splash is drawn on. */
function quad() {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

/**
 * Makes rain and adds it to `scene`. Add it to the scene itself, not to a moved group: its drops
 * are placed in the world, around `follow` (pass the camera).
 * @param {import('three').Object3D} scene
 * @param {RainOptions & { follow?: import('three').Object3D }} [options]
 */
export function createRain(scene, options = {}) {
  const { follow, ...rest } = options;
  const settings = rainSettings(rest);
  const rand = random(settings.seed);
  const drops = Math.max(1, Math.floor(settings.drops));
  const splashes = Math.floor(drops * Math.min(1, Math.max(0, settings.splashes)));
  const seeds = new Float32Array(drops * 4).map(() => rand());

  const uniforms = {
    ...UniformsUtils.clone(UniformsLib.fog),
    uTime: { value: 0 },
    uHeight: { value: settings.height },
    uArea: { value: settings.area },
    uSpeed: { value: settings.speed },
    uGround: { value: settings.ground },
    uWind: { value: new Vector3(...settings.wind) },
    uFollow: { value: new Vector3() },
    uLength: { value: settings.length },
    uWidth: { value: settings.width },
    uColor: { value: new Color(settings.color) },
    uOpacity: { value: settings.opacity },
    uLamp: { value: new Vector4() },
    uLampColor: { value: new Color(0, 0, 0) },
  };
  /** @param {RainOptions['lamp']} lamp */
  const setLamp = (lamp) => {
    if (!lamp) uniforms.uLamp.value.set(0, 0, 0, 0);
    else {
      const { x, y, z } = lamp.position;
      uniforms.uLamp.value.set(x, y, z, lamp.range ?? 4);
      uniforms.uLampColor.value.set(lamp.color ?? '#ffc477');
    }
  };
  setLamp(rest.lamp);
  /** @param {string} vertexShader @param {boolean} splash */
  const material = (vertexShader, splash) =>
    new ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader: FRAGMENT,
      defines: splash ? { SPLASH: '' } : {},
      transparent: true,
      depthWrite: false,
      fog: true,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneMinusSrcAlphaFactor,
    });

  const streakGeometry = quad();
  streakGeometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
  streakGeometry.instanceCount = drops;
  const streakMaterial = material(STREAK_VERTEX, false);
  const streaks = new Mesh(streakGeometry, streakMaterial);

  // Two splash instances per splashing drop, a ripple and a crown, reading that drop's seed.
  const splashGeometry = quad();
  const splashSeeds = new Float32Array(splashes * 2 * 4);
  const kinds = new Float32Array(splashes * 2);
  for (let i = 0; i < splashes * 2; i += 1) {
    const drop = i >> 1;
    splashSeeds.set(seeds.subarray(drop * 4, drop * 4 + 4), i * 4);
    kinds[i] = i & 1;
  }
  splashGeometry.setAttribute('aSeed', new InstancedBufferAttribute(splashSeeds, 4));
  splashGeometry.setAttribute('aKind', new InstancedBufferAttribute(kinds, 1));
  splashGeometry.instanceCount = splashes * 2;
  const splashMaterial = material(SPLASH_VERTEX, true);
  const splash = new Mesh(splashGeometry, splashMaterial);
  splash.visible = splashes > 0;

  const object = new Group();
  object.name = 'rain';
  // The drops are placed in the shader around the camera, so the box never culls them.
  streaks.frustumCulled = false;
  splash.frustumCulled = false;
  object.add(splash, streaks);
  scene.add(object);

  let time = 0;
  return {
    /** The rain's group; it stays at the origin of the scene. */
    object,
    /**
     * Moves the rain on by `dt` seconds, and its box to where `follow` is. Call it every frame.
     * @param {number} dt
     */
    update(dt) {
      time += dt;
      uniforms.uTime.value = time;
      if (follow) follow.getWorldPosition(uniforms.uFollow.value);
    },
    /**
     * Sets the light the drops catch near it, or none.
     * @param {RainOptions['lamp']} lamp
     */
    setLamp,
    /**
     * Changes the wind; the streaks lean and drift with it.
     * @param {number} x
     * @param {number} z
     */
    setWind(x, z) {
      uniforms.uWind.value.set(x, 0, z);
    },
    /** The drops drawn, for a heavier or lighter shower: up to the number made. */
    set drops(count) {
      streakGeometry.instanceCount = Math.max(0, Math.min(drops, Math.floor(count)));
      splashGeometry.instanceCount = Math.min(splashes, streakGeometry.instanceCount) * 2;
    },
    get drops() {
      return streakGeometry.instanceCount;
    },
    /** Takes it out of the scene and frees its GPU memory. */
    dispose() {
      object.removeFromParent();
      streakGeometry.dispose();
      splashGeometry.dispose();
      streakMaterial.dispose();
      splashMaterial.dispose();
    },
  };
}
