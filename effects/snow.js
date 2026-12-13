// @ts-check
/**
 * Snow for a three.js scene: flakes that drift down swaying and turning, some soft, some six armed
 * crystals, falling in a box that follows the camera. Flakes close to the lens grow soft and out of
 * focus, as a camera sees them. Every flake is worked out on the GPU from its seed and the clock:
 * a frame sends a few numbers, allocates nothing, and draws the snowfall in one call.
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
  Vector2,
  Vector3,
  Vector4,
} from 'three';

/**
 * @typedef {object} SnowOptions
 * @property {number} [flakes] Flakes falling at once; fewer for a light fall or a phone.
 * @property {number} [area] Width of the box of snow around the camera, in world units.
 * @property {number} [height] Height it falls from, above the ground.
 * @property {number} [ground] Height of the ground, where flakes melt away.
 * @property {number} [speed] Units a second a flake falls.
 * @property {[number, number, number]} [wind] Units a second the wind carries a flake sideways.
 * @property {number} [sway] How far a flake swings side to side as it falls.
 * @property {[number, number]} [size] The smallest and largest flake, in world units.
 * @property {number} [crystals] Share of the flakes, the largest, drawn as six armed crystals, 0 to 1.
 * @property {import('three').ColorRepresentation} [color] Colour of the snow.
 * @property {number} [opacity] How strong it shows, 0 to 1.
 * @property {{ position: import('three').Vector3Like, color?: import('three').ColorRepresentation,
 *   range?: number }} [lamp] A light the flakes catch near it: a lantern, a street lamp.
 * @property {number} [seed] Makes it repeatable; a random one by default.
 */

/** The defaults: a steady fall around a camera a few metres up. */
export const SNOW_DEFAULTS = Object.freeze({
  flakes: 4000,
  area: 16,
  height: 8,
  ground: 0,
  speed: 0.9,
  wind: /** @type {[number, number, number]} */ ([0.5, 0, 0.15]),
  sway: 0.35,
  size: /** @type {[number, number]} */ ([0.03, 0.12]),
  crystals: 0.35,
  color: '#f4f8ff',
  opacity: 0.9,
});

/**
 * The settings snow is made with: the defaults, then the options over them.
 * @param {SnowOptions} [options]
 */
export function snowSettings(options = {}) {
  const own = Object.fromEntries(Object.entries(options).filter(([, v]) => v !== undefined));
  return { ...SNOW_DEFAULTS, seed: Math.random() * 1e6, ...own };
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

const VERTEX = /* glsl */ `
#include <fog_pars_vertex>
attribute vec4 aSeed;
uniform float uTime;
uniform float uHeight;
uniform float uArea;
uniform float uSpeed;
uniform float uGround;
uniform float uSway;
uniform vec2 uSize;
uniform float uCrystals;
uniform vec2 uDrift; // how far the wind has carried the snow so far
uniform vec3 uFollow;
uniform vec4 uLamp; // a light's place and reach
varying vec2 vUv;
varying float vAlpha;
varying float vSoft;
varying float vCrystal;
varying float vGlint;
varying float vLit;
varying vec2 vSpin;
float hash(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float lampOn(vec3 at) { float d = distance(at, uLamp.xyz) / max(uLamp.w, 1e-3); return pow(max(1.0 - d, 0.0), 1.5) * step(1e-3, uLamp.w); }
void main() {
  // Bigger flakes fall a little faster.
  float big = aSeed.z * aSeed.z;
  float speed = uSpeed * mix(0.7, 1.3, big);
  float period = uHeight / speed;
  float phase = uTime / period + aSeed.y;
  float cycle = floor(phase);
  float k = fract(phase);
  vec2 base = vec2(hash(aSeed.x * 71.3 + cycle * 1.31), hash(aSeed.w * 53.7 + cycle * 2.17)) * uArea;
  float swing = uTime * mix(0.6, 1.4, aSeed.w) + aSeed.x * 6.2831853;
  vec2 sway = vec2(sin(swing), cos(swing * 0.8)) * uSway * mix(0.5, 1.0, aSeed.x);
  vec2 xz = uFollow.xz + (fract((base + uDrift + sway - uFollow.xz) / uArea) - 0.5) * uArea;
  vec3 center = vec3(xz.x, uGround + uHeight * (1.0 - k), xz.y);
  vec4 mvPosition = viewMatrix * vec4(center, 1.0);
  float depth = -mvPosition.z;
  // Close to the lens a flake is out of focus: larger, softer and fainter.
  float blur = 1.0 - smoothstep(0.6, 3.0, depth);
  float size = mix(uSize.x, uSize.y, big) * (1.0 + blur * 1.2);
  float angle = aSeed.w * 6.2831853 + uTime * (aSeed.x - 0.5) * 2.0;
  vSpin = vec2(cos(angle), sin(angle));
  vSoft = blur;
  vCrystal = step(1.0 - uCrystals, aSeed.z) * step(blur, 0.5);
  // A turning crystal catches the light now and then.
  vGlint = pow(max(0.0, sin(angle * 3.0 + aSeed.y * 6.2831853)), 16.0);
  vLit = lampOn(center);
  vAlpha = smoothstep(0.0, 0.05, k) * (1.0 - smoothstep(0.97, 1.0, k)) * mix(1.0, 0.3, blur) * smoothstep(0.35, 0.8, depth);
  vUv = position.xy + 0.5;
  mvPosition.xy += position.xy * size;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
#include <fog_pars_fragment>
uniform vec3 uColor;
uniform float uOpacity;
uniform vec3 uLampColor;
varying vec2 vUv;
varying float vAlpha;
varying float vSoft;
varying float vCrystal;
varying float vGlint;
varying float vLit;
varying vec2 vSpin;
// Six arms of an even width, each with a broadening where its side branches grow.
float crystal(vec2 q, float aa) {
  float a = 0.0;
  for (int i = 0; i < 3; i++) {
    float turn = float(i) * 1.0471976;
    vec2 dir = vec2(cos(turn), sin(turn));
    float along = abs(dot(q, dir));
    float across = abs(dot(q, vec2(-dir.y, dir.x)));
    float width = mix(0.11, 0.04, along) + 0.15 * max(0.0, 1.0 - abs(along - 0.56) / 0.16);
    a = max(a, (1.0 - smoothstep(width - aa, width + aa, across)) * (1.0 - smoothstep(0.86 - aa, 0.86 + aa, along)));
  }
  return a;
}
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  float aa = max(fwidth(p.x), fwidth(p.y)) * 0.75;
  float a;
  if (vCrystal > 0.5) {
    vec2 q = vec2(p.x * vSpin.x - p.y * vSpin.y, p.x * vSpin.y + p.y * vSpin.x);
    a = max(crystal(q, aa), (1.0 - smoothstep(0.0, 0.9, r)) * 0.3);
  } else {
    a = 1.0 - smoothstep(mix(0.35, 0.0, vSoft), 1.0, r);
  }
  a = min(1.0, a * vAlpha * uOpacity * (1.0 + vLit * 1.5));
  if (a < 0.003) discard;
  // Near the lamp a flake takes its colour; a crystal flashes as it turns to the light.
  vec3 c = mix(uColor, uLampColor * 3.0, min(1.0, vLit * 2.2)) * (1.0 + vGlint * vCrystal * 0.9);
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
 * Makes snow and adds it to `scene`. Add it to the scene itself, not to a moved group: its flakes
 * are placed in the world, around `follow` (pass the camera).
 * @param {import('three').Object3D} scene
 * @param {SnowOptions & { follow?: import('three').Object3D }} [options]
 */
export function createSnow(scene, options = {}) {
  const { follow, ...rest } = options;
  const settings = snowSettings(rest);
  const rand = random(settings.seed);
  const flakes = Math.max(1, Math.floor(settings.flakes));

  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute(
    'aSeed',
    new InstancedBufferAttribute(
      new Float32Array(flakes * 4).map(() => rand()),
      4
    )
  );
  geometry.instanceCount = flakes;

  const uniforms = {
    ...UniformsUtils.clone(UniformsLib.fog),
    uTime: { value: 0 },
    uHeight: { value: settings.height },
    uArea: { value: settings.area },
    uSpeed: { value: settings.speed },
    uGround: { value: settings.ground },
    uSway: { value: settings.sway },
    uSize: { value: settings.size },
    uCrystals: { value: settings.crystals },
    uDrift: { value: new Vector2() },
    uFollow: { value: new Vector3() },
    uColor: { value: new Color(settings.color) },
    uOpacity: { value: settings.opacity },
    uLamp: { value: new Vector4() },
    uLampColor: { value: new Color(0, 0, 0) },
  };
  /** @param {SnowOptions['lamp']} lamp */
  const setLamp = (lamp) => {
    if (!lamp) uniforms.uLamp.value.set(0, 0, 0, 0);
    else {
      const { x, y, z } = lamp.position;
      uniforms.uLamp.value.set(x, y, z, lamp.range ?? 3);
      uniforms.uLampColor.value.set(lamp.color ?? '#ffc477');
    }
  };
  setLamp(rest.lamp);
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
  const mesh = new Mesh(geometry, material);
  // The flakes are placed in the shader around the camera, so the box never culls them.
  mesh.frustumCulled = false;
  const object = new Group();
  object.name = 'snow';
  object.add(mesh);
  scene.add(object);

  const wind = new Vector2(settings.wind[0], settings.wind[2]);
  let time = 0;
  return {
    /** The snow's group; it stays at the origin of the scene. */
    object,
    /**
     * Moves the snow on by `dt` seconds, and its box to where `follow` is. Call it every frame.
     * @param {number} dt
     */
    update(dt) {
      time += dt;
      uniforms.uTime.value = time;
      // The wind's push is summed here, so a change of wind is a gust, never a jump.
      const drift = uniforms.uDrift.value.addScaledVector(wind, dt);
      drift.set(drift.x % settings.area, drift.y % settings.area);
      if (follow) follow.getWorldPosition(uniforms.uFollow.value);
    },
    /**
     * Sets the light the flakes catch near it, or none.
     * @param {SnowOptions['lamp']} lamp
     */
    setLamp,
    /**
     * Changes the wind; the flakes drift with it from now on. Change it a little each frame for a
     * gust that rises and dies.
     * @param {number} x
     * @param {number} z
     */
    setWind(x, z) {
      wind.set(x, z);
    },
    /** The flakes drawn, for a heavier or lighter fall: up to the number made. */
    set flakes(count) {
      geometry.instanceCount = Math.max(0, Math.min(flakes, Math.floor(count)));
    },
    get flakes() {
      return geometry.instanceCount;
    },
    /** Takes it out of the scene and frees its GPU memory. */
    dispose() {
      object.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
