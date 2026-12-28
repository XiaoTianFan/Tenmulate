import * as THREE from 'three';
import type { Bowl } from './venueSections';
import type { VenueTrim } from './venueTrim';

const sectorCount = 8;

/** The authored shells are instanced by colour across both tiers. Cull
 * the missing deck before compact supports or quality sectors are built. */
export function retainLowerSeats(mesh: THREE.InstancedMesh, ceiling: number) {
  const matrix = new THREE.Matrix4(), p = new THREE.Vector3(), rgb = new THREE.Color();
  let cursor = 0;
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    if (p.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld).y >= ceiling) continue;
    if (i !== cursor) {
      mesh.setMatrixAt(cursor, matrix);
      if (mesh.instanceColor) {
        mesh.getColorAt(i, rgb);
        mesh.setColorAt(cursor, rgb);
      }
    }
    cursor++;
  }
  mesh.count = cursor;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.boundingBox = mesh.boundingSphere = null;
}

/** A four-triangle seat costs less than splitting its colour into many
 * draws. Order these static cards from the far baseline around both sides
 * to the near one. A shorter instance count can then omit the rear stands
 * in the usual playing view. No transform uploads when the camera moves. */
export function orderCompactSeats(mesh: THREE.InstancedMesh) {
  const bins = Array.from({ length: 32 }, () => ({ bounds: new THREE.Box3(), ids: [] as number[], end: 0 }));
  const matrix = new THREE.Matrix4(), sphere = new THREE.Sphere(), box = new THREE.Box3();
  mesh.geometry.computeBoundingSphere();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    sphere.copy(mesh.geometry.boundingSphere!).applyMatrix4(matrix.premultiply(mesh.matrixWorld));
    const { x, z } = sphere.center;
    const angle = Math.atan2(Math.abs(x), z * .75);
    const bin = bins[Math.min(15, Math.floor(angle * 16 / Math.PI)) * 2 + (x < 0 ? 1 : 0)];
    bin.bounds.union(sphere.getBoundingBox(box));
    bin.ids.push(i);
  }
  const original = mesh.instanceMatrix.array.slice();
  // A stadium may tint the two decks independently. Keep that static
  // colour paired with its seat when sorting compact instances.
  const colors = mesh.instanceColor?.array.slice();
  const rgb = new THREE.Color();
  let cursor = 0;
  for (const bin of bins) {
    for (const i of bin.ids) {
      if (colors) mesh.setColorAt(cursor, rgb.fromArray(colors, 3 * i));
      mesh.setMatrixAt(cursor++, matrix.fromArray(original, 16 * i));
    }
    bin.end = cursor;
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.instanceMatrix.needsUpdate = true;
  return bins.filter(bin => bin.ids.length).map(({ bounds, end }) => ({ bounds, end }));
}

/** The compact export omits every pedestal. Reinstate the exposed front
 * row in the stadiums and all rows of the low, open-ended hall bleachers.
 * Use the real instance transforms to leave aisle openings clear. */
export function supportSeats(root: THREE.Group, trim: VenueTrim, firstRow?: number) {
  const matrix = new THREE.Matrix4(), centre = new THREE.Vector3();
  root.traverse(o => {
    if (!(o instanceof THREE.InstancedMesh) || !o.geometry.hasAttribute('seatProfile')) return;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, matrix);
      centre.setFromMatrixPosition(matrix).applyMatrix4(o.matrixWorld);
      // Quantized compact cards are centred halfway between the seat pan
      // at 44 cm and the top of the backrest at 87 cm above the tread.
      const floor = centre.y - .655;
      if (firstRow !== undefined && Math.abs(floor - firstRow) > .012) continue;
      const { x, z } = centre;
      trim.beam([x, floor, z], [x, floor + .44, z], .073, .073, 0x657175);
    }
  });
}

/** The linked shell masters leave their armrests and back floating a few
 * centimetres off the pan. Extend the lower rear corners into the pan to
 * form an integral hinge. Keep the vent at the middle of the curved backs.
 * This is a single edit per master, before the instance buffers are split. */
export function fitSeatHinges(mesh: THREE.InstancedMesh) {
  const p = mesh.geometry.getAttribute('position');
  if (!p.normalized || p.count < 100 || p.count > 160) return;
  const levels = new Set<number>();
  for (let i = 0; i < p.count; i++) levels.add(p.getY(i));
  // The quantized masters list the pan bottom, pan top, back base and
  // (on hard and indoor seats only) the underside of the armrest.
  const [, pan, back, arm] = [...levels].sort((a, b) => a - b);
  if (!(back - pan > .05 && back - pan < .3 && back < 0)) return;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y === back && Math.abs(x) > .53) {
      p.setXYZ(i, x * .91, pan - .024, z + .216);
    } else if (arm < 0 && y === arm && z < 0) {
      p.setXYZ(i, x * .955, pan - .024, z + .047);
    }
  }
}

/** The grass and clay armrests live in the pedestal mesh, independent of
 * the instanced shells. Bring just the two lower rear corners of each arm
 * down onto its pan. The outside normal of each row points to the rear,
 * including through the clay chamfers and the curved grass corners. */
export function fitArmrests(mesh: THREE.Mesh, bowl: Bowl, garden: boolean) {
  const tier = bowl.tiers[Number(/^Tier_(\d)_/.exec(mesh.name)?.[1]) - 1];
  if (!tier) return;
  const p = mesh.geometry.getAttribute('position');
  const point = new THREE.Vector3(), inverse = mesh.matrixWorld.clone().invert();
  const underside = garden ? .5825 : .5925;
  for (let i = 0; i < p.count; i++) {
    point.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    const row = Math.round((point.y - tier.base - underside) / tier.rise);
    const floor = tier.base + row * tier.rise;
    if (row < 0 || row >= tier.rows || Math.abs(point.y - floor - underside) > .005) continue;
    const d = tier.start + row * bowl.depth + (garden ? .40 : .43);
    const r = bowl.corner + bowl.growth * d;
    let nx = Math.max(0, Math.abs(point.x) - bowl.x - d + r);
    let nz = Math.max(0, Math.abs(point.z) - bowl.z - d + r);
    // Two grass risers are within 3 mm of one armrest height. Bound the
    // depth too, to avoid moving the foot of a pedestal two rows above.
    const rear = (garden ? Math.sqrt(nx * nx + nz * nz) : nx + nz) - r;
    if (rear < .08 || rear > .27) continue;
    if (!garden) {
      nx = Math.sign(nx);
      nz = Math.sign(nz);
    }
    const scale = 1 / Math.sqrt(nx * nx + nz * nz);
    nx *= scale * Math.sign(point.x);
    nz *= scale * Math.sign(point.z);
    point.set(point.x + .042 * nz - .07 * nx, floor + .435, point.z - .042 * nx - .07 * nz)
      .applyMatrix4(inverse);
    p.setXYZ(i, point.x, point.y, point.z);
  }
}

/** Each quality seat colour spans the entire stadium. Its single bounding
 * sphere therefore submitted every seat, including all rows behind the
 * camera. Split the static matrices by azimuth once, with tight bounds
 * around the actual shells. Frustum culling then needs no per-frame uploads.
 * Keep the four-triangle compact cards in their original draws. */
export function partitionSeatInstances(root: THREE.Group) {
  const seats: THREE.InstancedMesh[] = [];
  root.traverse(o => {
    if (o instanceof THREE.InstancedMesh && o.count > 1000 && !o.morphTexture
      && /seating|moulded polypropylene/i.test(o.material.name)) seats.push(o);
  });
  const matrix = new THREE.Matrix4(), point = new THREE.Vector3();
  const colour = new THREE.Color(), shell = new THREE.Sphere();
  for (const source of seats) {
    const parent = source.parent!;
    const groups = Array.from({ length: sectorCount }, () => ({ bounds: new THREE.Box3(), ids: [] as number[] }));
    source.geometry.computeBoundingSphere();
    for (let i = 0; i < source.count; i++) {
      source.getMatrixAt(i, matrix);
      shell.copy(source.geometry.boundingSphere!).applyMatrix4(matrix);
      point.copy(shell.center).applyMatrix4(source.matrixWorld);
      // Scale the registration axes for the long dimension of a tennis bowl.
      const angle = Math.atan2(point.x, point.z * .75);
      const group = groups[Math.floor((angle / (2 * Math.PI) + 1) * sectorCount) % sectorCount];
      group.bounds.expandByPoint(shell.center);
      group.ids.push(i);
    }
    for (const [sector, { ids, bounds }] of groups.entries()) {
      if (!ids.length) continue;
      const block = new THREE.InstancedMesh(source.geometry, source.material, ids.length);
      block.name = source.name + '_sector_' + sector;
      block.position.copy(source.position);
      block.quaternion.copy(source.quaternion);
      block.scale.copy(source.scale);
      block.receiveShadow = source.receiveShadow;
      block.castShadow = source.castShadow;
      const center = bounds.getCenter(new THREE.Vector3());
      let radius = 0;
      for (let i = 0; i < ids.length; i++) {
        const index = ids[i];
        source.getMatrixAt(index, matrix);
        block.setMatrixAt(i, matrix);
        if (source.instanceColor) {
          source.getColorAt(index, colour);
          block.setColorAt(i, colour);
        }
        shell.copy(source.geometry.boundingSphere!).applyMatrix4(matrix);
        radius = Math.max(radius, center.distanceTo(shell.center) + shell.radius);
      }
      block.boundingSphere = new THREE.Sphere(center, radius);
      parent.add(block);
    }
    source.removeFromParent();
    source.dispose();
  }
}
