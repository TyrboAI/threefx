// @ts-check
/** How the weapon trail is shown: a sword cutting a four-stroke combo over a stone dais. */
import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  MathUtils,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
} from 'three';

import { createTrail, TRAIL_PRESETS } from '../effects/weapon-trail.js';
import { disposeAll, ground, matte } from '../player/set.js';

/** Seconds a swing takes to turn to its wind-up, and to rest after its cut. */
const READY = 0.26;
const HOLD = 0.16;
/** Seconds into the rest the trail stops being laid. */
const LET_GO = 0.06;
/** Degrees the wind-up reaches back past where the cut is counted from. */
const WIND_UP = 12;
/** How much faster the combo runs after a tap, until the next swing. */
const RUSH = 2.2;
/** Poses the trail is fed each step: a cut turns the blade far in one. */
const POSES = 8;

/** The combo: each cut sweeps the blade through the plane of u and v, between two angles. */
const SWINGS = [
  { u: [1, 0, 0], v: [0, -0.5, 1], from: -40, to: 215, time: 0.32 },
  { u: [-0.2, 1, 0], v: [1, 0, -0.35], from: -70, to: 130, time: 0.28 },
  { u: [0.8, -0.6, 0], v: [0.6, 0.8, 0.3], from: -10, to: 190, time: 0.3 },
  { u: [-1, 0, 0], v: [0, -0.45, 1], from: -30, to: 330, time: 0.42 },
].map((swing) => {
  const u = new Vector3().fromArray(swing.u).normalize();
  const v = new Vector3().fromArray(swing.v);
  return { ...swing, u, v: v.addScaledVector(u, -v.dot(u)).normalize() };
});

/** When each swing starts, and the combo's whole length. */
const STARTS = SWINGS.map((_, i) =>
  SWINGS.slice(0, i).reduce((sum, s) => sum + READY + s.time + HOLD, 0)
);
const COMBO = SWINGS.reduce((sum, s) => sum + READY + s.time + HOLD, 0);

const x = new Vector3();
const y = new Vector3();
const z = new Vector3();
const basis = new Matrix4();
const from = new Quaternion();
const to = new Quaternion();

/**
 * The sword's turn with its blade at `angle` degrees in a swing's plane.
 * @param {typeof SWINGS[number]} swing @param {number} angle @param {Quaternion} out
 */
function poseOf({ u, v }, angle, out) {
  const turn = MathUtils.degToRad(angle);
  x.copy(u).multiplyScalar(Math.cos(turn)).addScaledVector(v, Math.sin(turn));
  z.copy(u).multiplyScalar(-Math.sin(turn)).addScaledVector(v, Math.cos(turn));
  y.crossVectors(z, x);
  return out.setFromRotationMatrix(basis.makeBasis(x, y, z));
}

const inOut = (/** @type {number} */ t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const smooth = (/** @type {number} */ t) => t * t * (3 - 2 * t);

/**
 * The sword `time` seconds into the combo: its turn written to `out`, which swing it is in and
 * whether that swing is cutting (laying a trail).
 * @param {number} time @param {Quaternion} out
 */
function comboAt(time, out) {
  const at = MathUtils.euclideanModulo(time, COMBO);
  const index = STARTS.findLastIndex((start) => at >= start);
  const swing = SWINGS[index];
  const into = at - STARTS[index];
  if (into < READY) {
    const before = SWINGS[(index + SWINGS.length - 1) % SWINGS.length];
    poseOf(before, before.to, from);
    poseOf(swing, swing.from - WIND_UP, to);
    out.slerpQuaternions(from, to, smooth(into / READY));
    return { index, cutting: false };
  }
  const t = Math.min(1, (into - READY) / swing.time);
  poseOf(swing, swing.from - WIND_UP + (swing.to - swing.from + WIND_UP) * inOut(t), out);
  return { index, cutting: into < READY + swing.time + LET_GO };
}

/** The sword: blade along +x from the hand, its edge leading the swing along +z. */
function swordOf(/** @type {MeshStandardMaterial} */ steel) {
  const sword = new Group();
  const brass = new MeshStandardMaterial({ color: '#b8893c', metalness: 0.6, roughness: 0.35 });
  const outline = new Shape(
    [
      [0.55, -0.04],
      [1.42, -0.034],
      [1.62, 0],
      [1.42, 0.034],
      [0.55, 0.04],
    ].map(([px, py]) => new Vector2(px, py))
  );
  const blade = new ExtrudeGeometry(outline, { depth: 0.016, bevelEnabled: false });
  blade.translate(0, 0, -0.008).rotateX(Math.PI / 2);
  const grip = new Mesh(
    new CylinderGeometry(0.03, 0.034, 0.26, 8).rotateZ(Math.PI / 2),
    matte('#3a2a20')
  );
  grip.position.x = 0.4;
  const guard = new Mesh(new BoxGeometry(0.05, 0.05, 0.34), brass);
  guard.position.x = 0.54;
  const pommel = new Mesh(new SphereGeometry(0.05, 12, 8), brass);
  pommel.position.x = 0.26;
  sword.add(new Mesh(blade, steel), grip, guard, pommel);
  return sword;
}

/** The set: a round dais of stone, pillars behind it. */
function daisSet(/** @type {boolean} */ light) {
  const set = new Group();
  const dais = new Mesh(
    new CylinderGeometry(2.4, 2.6, 0.24, 24),
    matte(light ? '#c2b9aa' : '#2b2c36')
  );
  dais.position.y = 0.12;
  set.add(dais);
  const stone = matte(light ? '#b3aa9b' : '#30313d');
  for (let i = 0; i < 6; i += 1) {
    const a = Math.PI * (1.15 + i * 0.14);
    const pillar = new Mesh(new CylinderGeometry(0.28, 0.32, 3.6, 8), stone);
    pillar.position.set(Math.cos(a) * 5.5, 1.8, Math.sin(a) * 5.5);
    set.add(pillar);
  }
  return set;
}

/** A look of the trail in one of its colours. */
const look = (/** @type {string} */ preset) => ({
  options: { preset },
  camera: { from: [0.5, 2.1, 4.5], at: [0, 1.35, 0], fov: 45 },
  sheet: { from: [0, 1.45, 7.6], at: [0, 1.45, 0], fov: 32 },
  seconds: COMBO,
  loop: true,
  warm: COMBO,
  use: `import { createTrail } from './weapon-trail.js';

const trail = createTrail(scene, { preset: '${preset}' }); // on the scene, not the sword
const hilt = new THREE.Vector3();
const edge = new THREE.Vector3();

// every frame, with the seconds since the last one:
sword.localToWorld(hilt.set(0, 0.35, 0)); // a point partway up the blade
sword.localToWorld(edge.set(0, 1.1, 0)); // the blade's tip
trail.update(dt, hilt, edge);`,
});

/** @type {import('../player/show.js').Stage} */
export default {
  id: 'weapon-trail',
  title: 'Weapon trail',
  blurb:
    'The ribbon of light a blade leaves as it swings: white hot along the edge, a soft glow past it, frayed and tapering as it fades, curved between frames so a fast cut stays round, one draw call.',
  tags: ['combat', 'magic'],
  looks: {
    steel: { says: 'cold blue', ...look('steel') },
    fire: look('fire'),
    arcane: { says: 'violet', ...look('arcane') },
  },
  build({ scene, options, theme, colors, clear, lights }) {
    const light = theme === 'light';
    const steel = new MeshStandardMaterial({
      color: '#d7dde6',
      metalness: 0.55,
      roughness: 0.28,
      emissive: TRAIL_PRESETS[/** @type {keyof typeof TRAIL_PRESETS} */ (options.preset)].color,
    });
    // The sword moves in the clear too, undrawn: the trail is laid where its blade passes.
    const sword = swordOf(steel);
    sword.position.set(0, 1.45, 0);
    const props = [sword];
    if (!clear) {
      // A brighter night than the player's, so the steel and the stone read.
      if (!light) {
        lights.sky.color.set('#6d7bb0');
        lights.sky.intensity = 0.9;
        lights.sun.color.set('#9fb0ff');
        lights.sun.intensity = 1.2;
      }
      lights.sun.position.set(-3, 6, 4);
      props.push(ground(colors.ground), daisSet(light));
      scene.add(...props);
    }
    const trail = createTrail(scene, options);
    trail.stop();

    const hilt = new Vector3();
    const edge = new Vector3();
    let time = 0;
    let rush = false;
    let swing = -1;
    return {
      update(dt) {
        for (let i = 0; i < POSES; i += 1) {
          time += (dt / POSES) * (rush ? RUSH : 1);
          const { index, cutting } = comboAt(time, sword.quaternion);
          if (index !== swing) {
            // A tap's rush lasts to the end of the swing it came in.
            if (swing !== -1) rush = false;
            swing = index;
          }
          if (cutting !== trail.emitting) {
            if (cutting) trail.start();
            else trail.stop();
          }
          sword.updateMatrixWorld();
          sword.localToWorld(hilt.set(0.85, 0, 0));
          sword.localToWorld(edge.set(1.62, 0, 0));
          trail.update(dt / POSES, hilt, edge);
          steel.emissiveIntensity = cutting ? 0.5 : 0.18;
        }
      },
      // A tap hurries the combo to its next swing.
      tap() {
        rush = true;
      },
      dispose() {
        trail.dispose();
        disposeAll(props);
      },
    };
  },
};
