import * as THREE from 'three';
import { orderCompactSeats } from './seatSectors';

const sections = 32;
const sectionScale = sections / (Math.PI * 2);
const prototype = THREE.Object3D.prototype;

/** A terrace, stair bank or canopy can wrap around the entire camera.
 * Arrange the opaque triangles in court order once. At draw time trim
 * the two ends outside the frustum, keeping one contiguous indexed draw.
 * Put the seam behind the near baseline. If a reverse camera sees both
 * ends, the whole mesh is still a valid, conservative result. */
function arrange(mesh: THREE.Mesh) {
  const geometry = mesh.geometry;
  const positions = geometry.getAttribute('position');
  const indices = geometry.index!;
  const buckets = Array.from({ length: sections }, () => ({ bounds: new THREE.Box3(), start: 0, end: 0 }));
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const group = new Uint8Array(indices.count / 3);
  for (let i = 0; i < indices.count; i += 3) {
    a.fromBufferAttribute(positions, indices.getX(i)).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(positions, indices.getX(i + 1)).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(positions, indices.getX(i + 2)).applyMatrix4(mesh.matrixWorld);
    const yaw = Math.atan2(a.x + b.x + c.x, a.z + b.z + c.z);
    const id = Math.min(sections - 1, Math.floor((yaw + Math.PI) * sectionScale));
    group[i / 3] = id;
    const bucket = buckets[id];
    bucket.bounds.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    bucket.end += 3;
  }
  let offset = 0;
  for (const bucket of buckets) {
    bucket.start = offset;
    offset += bucket.end;
    bucket.end = bucket.start;
  }
  const sorted = indices.array.slice();
  for (let i = 0; i < indices.count; i += 3) {
    const bucket = buckets[group[i / 3]];
    sorted[bucket.end++] = indices.getX(i);
    sorted[bucket.end++] = indices.getX(i + 1);
    sorted[bucket.end++] = indices.getX(i + 2);
  }
  geometry.setIndex(new THREE.BufferAttribute(sorted, 1));
  return buckets.filter(b => b.start < b.end);
}

export function installStandVisibility(root: THREE.Group) {
  const frustum = new THREE.Frustum();
  const matrix = new THREE.Matrix4();
  const project = (camera: THREE.Camera) => {
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth);
  };
  const seen = new Set<THREE.BufferGeometry>();
  const shared = new Set<THREE.BufferGeometry>();
  root.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    if (seen.has(mesh.geometry)) shared.add(mesh.geometry);
    seen.add(mesh.geometry);
  });
  root.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh) || mesh instanceof THREE.SkinnedMesh
      || mesh.onBeforeRender !== prototype.onBeforeRender || mesh.onAfterRender !== prototype.onAfterRender
      || Array.isArray(mesh.material) || mesh.material.transparent || mesh.userData.surfaceRole) return;
    const geometry: THREE.BufferGeometry = mesh.geometry;
    if (mesh instanceof THREE.InstancedMesh) {
      if (mesh.count < 1000 || mesh.morphTexture || (mesh.instanceColor && !mesh.userData.seatColourByDeck)
        || !geometry.hasAttribute('seatProfile')) return;
      const banks = orderCompactSeats(mesh), count = mesh.count;
      mesh.onBeforeRender = (_renderer, _scene, camera) => {
        project(camera);
        let last = banks.length - 1;
        while (last >= 0 && !frustum.intersectsBox(banks[last].bounds)) last--;
        mesh.count = last >= 0 ? banks[last].end : 0;
      };
      mesh.onAfterRender = () => { mesh.count = count; };
      return;
    }
    if (shared.has(geometry) || geometry.groups.length || !geometry.index || geometry.index.count < 9000
      || geometry.drawRange.start || geometry.drawRange.count !== Infinity) return;
    const groups = arrange(mesh);
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      project(camera);
      let first = 0, last = groups.length - 1;
      while (first <= last && !frustum.intersectsBox(groups[first].bounds)) first++;
      while (last > first && !frustum.intersectsBox(groups[last].bounds)) last--;
      if (first > last) geometry.setDrawRange(0, 0);
      else geometry.setDrawRange(groups[first].start, groups[last].end - groups[first].start);
    };
    // A subsequent shadow pass must still see the entire roof. The same
    // applies to geometry queries and a second view in the same frame.
    mesh.onAfterRender = () => geometry.setDrawRange(0, Infinity);
  });
}
