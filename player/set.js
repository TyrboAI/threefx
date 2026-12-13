// @ts-check
/**
 * The props stages share, so a ground or a rock is written once: each returns what it made, and
 * `disposer` frees a set of them together.
 */
import {
  CircleGeometry,
  ConeGeometry,
  DodecahedronGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three';

/**
 * A flat ground out to the fog.
 * @param {import('three').ColorRepresentation} color
 */
export function ground(color) {
  return new Mesh(
    new CircleGeometry(30, 64).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ color, roughness: 1 })
  );
}

/**
 * A faceted rock, squashed onto the ground.
 * @param {number} radius
 * @param {import('three').Material} material
 * @param {number} [turn] A number that turns each rock its own way.
 */
export function rock(radius, material, turn = 0) {
  const mesh = new Mesh(new DodecahedronGeometry(radius, 0), material);
  mesh.scale.y = 0.65;
  mesh.rotation.set(turn, turn * 2, 0);
  return mesh;
}

/**
 * A ring of pine trees at the edge of the light, behind the effect.
 * @param {import('three').ColorRepresentation} color
 */
export function trees(color) {
  const group = new Group();
  const material = new MeshStandardMaterial({ color, flatShading: true });
  for (let i = 0; i < 14; i += 1) {
    const a = i * 2.39 + 0.6;
    const r = 6 + (i % 4) * 1.6;
    const tree = new Mesh(new ConeGeometry(0.7 + (i % 3) * 0.2, 2.6 + (i % 5) * 0.5, 7), material);
    tree.position.set(Math.cos(a) * r, 1.3, Math.sin(a) * r - 3);
    group.add(tree);
  }
  return group;
}

/** A flat-shaded matte material, the props' one look. */
export function matte(/** @type {import('three').ColorRepresentation} */ color) {
  return new MeshStandardMaterial({ color, roughness: 0.9, flatShading: true });
}

/**
 * Takes `objects` out of their scene and frees every geometry and material under them.
 * @param {import('three').Object3D[]} objects
 */
export function disposeAll(objects) {
  const freed = new Set();
  for (const object of objects) {
    object.removeFromParent();
    object.traverse((child) => {
      const mesh = /** @type {Mesh} */ (child);
      for (const part of [mesh.geometry, mesh.material].flat()) {
        if (part && !freed.has(part)) {
          freed.add(part);
          part.dispose();
        }
      }
    });
  }
}
