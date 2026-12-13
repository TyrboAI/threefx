// @ts-check
/**
 * Impact hits for a three.js game: the flash where a blow lands, a star, a ring, sparks thrown off
 * the surface, and for a blade a crescent slash. Three looks to start from: `spark` (steel on
 * steel), `magic` (a spell landing) and `slash` (a blade's cut).
 *
 * A fixed pool of hits is made once. `hit()` writes one hit's place and time into its slot and the
 * GPU works out every part from there, so every hit draws in one call and a frame allocates nothing.
 *
 * From threefx (https://github.com/TyrboAI/threefx), made by Tyrbo (https://tyrbo.ai).
 * Copyright (c) 2026 TyrboAI. MIT license: this notice stays with the file.
 */
import {
  Color,
  CustomBlending,
  DynamicDrawUsage,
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
} from 'three';

/**
 * @typedef {object} HitOptions
 * @property {keyof typeof HIT_PRESETS} [preset] `spark` (the default), `magic` or `slash`.
 *   Options below override it.
 * @property {number} [slots] Hits alive at once; the oldest is reused.
 * @property {number} [size] How big a hit is, in world units across its flash.
 * @property {import('three').ColorRepresentation} [core] Colour of the hot middle.
 * @property {import('three').ColorRepresentation} [color] Colour of the sparks, ring and slash.
 * @property {import('three').ColorRepresentation} [accent] A second colour, for the motes.
 * @property {number} [sparks] Sparks a hit throws, up to 16.
 * @property {number} [motes] Floating motes a hit leaves, up to 10.
 * @property {boolean} [ring] An expanding ring.
 * @property {boolean} [star] A four-pointed star.
 * @property {boolean} [slash] A crescent cut.
 * @property {number} [speed] How fast the sparks fly, in sizes a second.
 * @property {number} [life] Seconds the sparks live.
 * @property {number} [gravity] How hard the sparks fall; negative lifts them.
 * @property {number} [seed] Makes it repeatable; a random one by default.
 */

/** Starting points. Tune one in your own table: `{ ...HIT_PRESETS.magic, color: '#ff6bd6' }`. */
export const HIT_PRESETS = Object.freeze({
  spark: {
    slots: 12,
    size: 0.9,
    core: '#ffffff',
    color: '#ffa424',
    accent: '#ffe08a',
    sparks: 16,
    motes: 0,
    ring: true,
    star: true,
    slash: false,
    speed: 9,
    life: 0.38,
    gravity: 9,
  },
  magic: {
    slots: 12,
    size: 1,
    core: '#f4fbff',
    color: '#3cc8ff',
    accent: '#b57cff',
    sparks: 8,
    motes: 10,
    ring: true,
    star: true,
    slash: false,
    speed: 5,
    life: 0.5,
    gravity: -1.5,
  },
  slash: {
    slots: 12,
    size: 1.1,
    core: '#ffffff',
    color: '#ff3d5e',
    accent: '#ffd0d8',
    sparks: 10,
    motes: 0,
    ring: false,
    star: false,
    slash: true,
    speed: 7,
    life: 0.3,
    gravity: 5,
  },
});

/**
 * The settings hits are made with: the preset's, then the options over them.
 * @param {HitOptions} [options]
 */
export function hitSettings(options = {}) {
  const preset = HIT_PRESETS[options.preset ?? 'spark'];
  if (!preset) throw new Error(`hit: no preset named "${String(options.preset)}"`);
  const own = Object.fromEntries(
    Object.entries(options).filter(([key, value]) => key !== 'preset' && value !== undefined)
  );
  return { ...preset, seed: Math.random() * 1e6, ...own };
}

/** The parts of one hit, by kind, in the order they draw. */
export const HIT_PARTS = Object.freeze([
  ['glow', 1],
  ['ring', 1],
  ['slash', 1],
  ['star', 1],
  ['spark', 16],
  ['mote', 10],
]);
const PER_HIT = HIT_PARTS.reduce((sum, [, count]) => sum + Number(count), 0);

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
attribute vec2 aPart; // its kind, and which one of that kind
attribute vec4 aHit; // where the hit landed, and when
attribute vec4 aFace; // the surface's normal (zero: none), and the hit's size
uniform float uTime;
uniform float uSparks;
uniform float uMotes;
uniform float uRing;
uniform float uStar;
uniform float uSlash;
uniform float uSpeed;
uniform float uLife;
uniform float uGravity;
uniform vec3 uCore;
uniform vec3 uColor;
uniform vec3 uAccent;
varying vec2 vUv;
varying vec4 vColor;
varying float vCover;
varying float vKind;
varying float vAge;

vec3 thrown(vec3 v, float k, float g, float t) {
  float e = (1.0 - exp(-k * t)) / k;
  return v * e - vec3(0.0, g, 0.0) * (t - e) / k;
}

float alive(float k) { return step(0.0, k) * step(k, 0.999); }

void main() {
  float kind = aPart.x;
  float t = uTime - aHit.w;
  float s = aFace.w;
  float scale = length(modelMatrix[0].xyz);
  vec3 o = aHit.xyz;
  vec3 normal = aFace.xyz;
  vec3 center = o;
  vec3 tail = o;
  vec2 size = vec2(0.0);
  float angle = aSeed.x * 6.2831853;
  bool streak = false;
  vUv = position.xy + 0.5;
  vColor = vec4(0.0);
  vCover = 0.0;
  vKind = kind;
  vAge = 0.0;

  if (kind < 0.5) {
    // The flash: a soft burst of light, gone in a tenth of a second.
    float k = t / 0.16;
    size = vec2(s * mix(1.4, 2.4, sqrt(clamp(k, 0.0, 1.0))));
    vColor = vec4(mix(uCore, uColor, 0.35) * 1.6, (1.0 - k) * (1.0 - k) * alive(k));
  } else if (kind < 1.5) {
    // The ring, racing out and thinning.
    float k = t / 0.3;
    size = vec2(s * 2.6 * (1.0 - pow(1.0 - clamp(k, 0.0, 1.0), 3.0)));
    vColor = vec4(uColor * 1.3, (1.0 - k) * alive(k) * uRing);
    vCover = 0.8;
    vAge = k;
  } else if (kind < 2.5) {
    // The slash: a crescent cut that sweeps through and thins away.
    float k = t / 0.28;
    size = vec2(s * 1.9);
    vColor = vec4(uColor * 1.4, alive(k) * uSlash);
    vCover = 0.85;
    vAge = k;
  } else if (kind < 3.5) {
    // The star: four rays that flare and turn.
    float k = t / 0.2;
    size = vec2(s * mix(1.6, 1.1, k));
    angle += k * 0.6;
    vColor = vec4(uCore * 1.8, (1.0 - k) * alive(k) * uStar);
  } else if (kind < 4.5) {
    // A spark: thrown off the surface, streaking, falling as it cools.
    float k = t / (uLife * mix(0.55, 1.2, aSeed.y));
    vec3 way = normalize(vec3(aSeed.z, aSeed.w, aSeed.y) * 2.0 - 1.0 + normal * 1.6 + 1e-4);
    vec3 v = way * s * uSpeed * mix(0.5, 1.2, aSeed.x);
    center = o + thrown(v, 3.5, uGravity * s, max(t, 0.0));
    tail = o + thrown(v, 3.5, uGravity * s, max(t - 0.045, 0.0));
    streak = true;
    size = vec2(s * 0.05);
    vColor = vec4(mix(uCore * 1.6, uColor * 1.8, clamp(sqrt(k) * 1.5, 0.0, 1.0)), (1.0 - k) * alive(k) * step(aPart.y, uSparks - 0.5));
    vCover = 0.6;
  } else {
    // A mote: a speck of light drifting out and up, twinkling as it fades.
    float k = t / (uLife * mix(1.6, 2.6, aSeed.y));
    vec3 way = normalize(vec3(aSeed.z, aSeed.w, aSeed.x) * 2.0 - 1.0 + normal + 1e-4);
    center = o + thrown(way * s * mix(0.8, 2.2, aSeed.x), 2.5, -0.6 * s, max(t, 0.0));
    size = vec2(s * mix(0.08, 0.16, aSeed.w) * (1.0 - k * 0.6));
    float twinkle = 0.6 + 0.4 * sin(uTime * 30.0 + aSeed.z * 40.0);
    vColor = vec4(mix(uAccent, uColor, aSeed.z) * 1.8, (1.0 - k) * twinkle * alive(k) * step(aPart.y, uMotes - 0.5));
  }

  if (vColor.a <= 0.0) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    return;
  }
  vec4 mvPosition;
  if (streak) {
    vec4 head = modelViewMatrix * vec4(center, 1.0);
    vec4 back = modelViewMatrix * vec4(tail, 1.0);
    vec2 along = head.xy - back.xy;
    float len = length(along);
    vec2 dir = len > 1e-5 ? along / len : vec2(0.0, 1.0);
    float w = size.x * scale;
    mvPosition = mix(back, head, position.y + 0.5);
    // Across is the way out turned clockwise, so the quad keeps its winding and faces the camera.
    mvPosition.xy += dir * position.y * w * 2.0 + vec2(dir.y, -dir.x) * position.x * w;
  } else {
    mvPosition = modelViewMatrix * vec4(center, 1.0);
    vec2 corner = position.xy * size * scale;
    float c = cos(angle);
    float sn = sin(angle);
    mvPosition.xy += vec2(corner.x * c - corner.y * sn, corner.x * sn + corner.y * c);
  }
  // Drawn a little toward the camera, so a hit on a wall is not cut by the wall.
  mvPosition.xyz += normalize(-mvPosition.xyz) * s * 0.35;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const FRAGMENT = /* glsl */ `
#include <fog_pars_fragment>
uniform vec3 uCore;
varying vec2 vUv;
varying vec4 vColor;
varying float vCover;
varying float vKind;
varying float vAge;

void main() {
  vec2 p = vUv - 0.5;
  float d = length(p) * 2.0;
  float a = vColor.a;
  vec3 color = vColor.rgb;
  float cover = vCover;
  if (vKind < 0.5) {
    a *= pow(max(1.0 - d, 0.0), 2.2);
  } else if (vKind < 1.5) {
    float width = mix(0.09, 0.025, vAge);
    float off = (d - 0.8) / width;
    a *= exp(-off * off);
  } else if (vKind < 2.5) {
    // The crescent: an arc whose head sweeps across, thickest in its middle, white along its edge.
    vec2 q = p * 2.0 - vec2(0.0, -1.0);
    float r = length(q);
    float along = clamp((atan(q.y, q.x) - 0.45) / 2.25, 0.0, 1.0);
    float head = clamp(vAge * 3.2, 0.0, 1.0);
    float tailEnd = clamp(vAge * 1.6 - 0.25, 0.0, 1.0);
    float shown = step(tailEnd, along) * step(along, head);
    float width = 0.13 * sin(3.14159 * along) * (1.0 - vAge * 0.7);
    float off = (r - 1.0) / max(width, 1e-3);
    a *= shown * smoothstep(1.0, 0.0, abs(off)) * (1.0 - smoothstep(0.6, 1.0, vAge));
    float edge = smoothstep(0.2, -0.6, off);
    color = mix(color, uCore * 2.2, edge);
  } else if (vKind < 3.5) {
    // Four thin rays, widest at the middle and fading to their tips, around a small hot core.
    vec2 q = abs(p) * 2.0;
    vec2 w = 0.012 + 0.05 * (1.0 - q) * (1.0 - q);
    float rays = exp(-(q.y * q.y) / (w.x * w.x)) * pow(1.0 - min(q.x, 1.0), 1.5);
    rays += exp(-(q.x * q.x) / (w.y * w.y)) * pow(1.0 - min(q.y, 1.0), 1.5);
    a *= clamp(rays + exp(-dot(q, q) * 40.0) * 1.5, 0.0, 1.0);
  } else if (vKind < 4.5) {
    float across = abs(vUv.x - 0.5) * 2.0;
    a *= (1.0 - across * across) * mix(0.3, 1.0, vUv.y);
  } else {
    a *= pow(max(1.0 - d, 0.0), 2.0);
  }
  if (a < 0.002) discard;
  vec3 c = color;
  #ifdef TONE_MAPPING
    c = toneMapping(c);
  #endif
  c = linearToOutputTexel(vec4(c, 1.0)).rgb;
  // Light adds like a screen blend; coloured parts also cover, so a hit reads on a bright scene.
  cover = max(cover, min(1.0, max(c.r, max(c.g, c.b))));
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
 * Makes a pool of hits and adds it to `scene`. Land one with `hit()`.
 * @param {import('three').Object3D} scene
 * @param {HitOptions} [options]
 */
export function createHits(scene, options = {}) {
  const settings = hitSettings(options);
  const rand = random(settings.seed);
  const slots = Math.max(1, Math.floor(settings.slots));
  const total = slots * PER_HIT;
  const seeds = new Float32Array(total * 4).map(() => rand());
  const parts = new Float32Array(total * 2);
  for (let slot = 0, i = 0; slot < slots; slot += 1)
    HIT_PARTS.forEach(([, count], kind) => {
      for (let n = 0; n < Number(count); n += 1, i += 1) {
        parts[i * 2] = kind;
        parts[i * 2 + 1] = n;
      }
    });
  const hits = new Float32Array(total * 4);
  for (let i = 0; i < total; i += 1) hits[i * 4 + 3] = -1e6;
  const faces = new Float32Array(total * 4);

  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
  geometry.setAttribute('aPart', new InstancedBufferAttribute(parts, 2));
  const hitAttribute = new InstancedBufferAttribute(hits, 4).setUsage(DynamicDrawUsage);
  const faceAttribute = new InstancedBufferAttribute(faces, 4).setUsage(DynamicDrawUsage);
  geometry.setAttribute('aHit', hitAttribute);
  geometry.setAttribute('aFace', faceAttribute);
  geometry.instanceCount = total;

  const uniforms = {
    ...UniformsUtils.clone(UniformsLib.fog),
    uTime: { value: 0 },
    uSparks: { value: Math.min(16, settings.sparks) },
    uMotes: { value: Math.min(10, settings.motes) },
    uRing: { value: settings.ring ? 1 : 0 },
    uStar: { value: settings.star ? 1 : 0 },
    uSlash: { value: settings.slash ? 1 : 0 },
    uSpeed: { value: settings.speed },
    uLife: { value: settings.life },
    uGravity: { value: settings.gravity },
    uCore: { value: new Color(settings.core) },
    uColor: { value: new Color(settings.color) },
    uAccent: { value: new Color(settings.accent) },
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
  object.name = 'hits';
  const mesh = new Mesh(geometry, material);
  // Hits land anywhere, so the camera never culls the pool by a box.
  mesh.frustumCulled = false;
  // Drawn after the scene's other see-through things, so a hit sits on top of them.
  mesh.renderOrder = 10;
  object.add(mesh);
  scene.add(object);

  const at = new Vector3();
  const facing = new Vector3();
  let time = 0;
  let next = 0;
  return {
    /** The group holding the pool; leave it at the origin. */
    object,
    /**
     * Lands a hit at `position`, a point in the world.
     * @param {import('three').Vector3Like} position
     * @param {{ normal?: import('three').Vector3Like, size?: number }} [how] The surface's normal
     *   there (sparks fly off it; every way without one) and a size against the preset's.
     */
    hit(position, how = {}) {
      object.updateWorldMatrix(true, false);
      object.worldToLocal(at.set(position.x, position.y, position.z));
      if (how.normal) facing.set(how.normal.x, how.normal.y, how.normal.z).normalize();
      else facing.set(0, 0, 0);
      const size = settings.size * (how.size ?? 1);
      const first = next * PER_HIT;
      next = (next + 1) % slots;
      for (let i = first; i < first + PER_HIT; i += 1) {
        hits[i * 4] = at.x;
        hits[i * 4 + 1] = at.y;
        hits[i * 4 + 2] = at.z;
        hits[i * 4 + 3] = time;
        faces[i * 4] = facing.x;
        faces[i * 4 + 1] = facing.y;
        faces[i * 4 + 2] = facing.z;
        faces[i * 4 + 3] = size;
      }
      hitAttribute.needsUpdate = true;
      faceAttribute.needsUpdate = true;
    },
    /**
     * Moves every hit on by `dt` seconds. Call it every frame.
     * @param {number} dt
     */
    update(dt) {
      time += dt;
      uniforms.uTime.value = time;
    },
    /** Takes the pool out of the scene and frees its GPU memory. */
    dispose() {
      object.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
