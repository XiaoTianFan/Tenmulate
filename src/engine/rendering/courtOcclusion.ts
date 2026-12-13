import * as THREE from 'three';

/** One static vertex-alpha batch for indirect occlusion. It is independent
 * of the sun cache and works under indoor lamps and in full roof shade. */
export class CourtOcclusion {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  private point(x: number, z: number, alpha: number) {
    this.positions.push(x, .0005, z);
    this.colors.push(255, 255, 255, Math.round(alpha * 255));
  }

  /** Elliptical footprint with a dense contact core and soft skirt. */
  spot(x: number, z: number, radiusX: number, radiusZ: number, strength: number, count = 12) {
    const start = this.positions.length / 3;
    this.point(x, z, strength);
    for (let i = 0; i < count; i++) {
      const angle = 2 * Math.PI * i / count;
      const dx = radiusX * Math.sin(angle), dz = radiusZ * Math.cos(angle);
      this.point(x + dx * .46, z + dz * .46, strength * .70);
      this.point(x + dx, z + dz, 0);
      const a = start + 1 + 2 * i, b = start + 1 + 2 * ((i + 1) % count);
      this.indices.push(start, a, b, a, a + 1, b, b, a + 1, b + 1);
    }
  }

  /** The footprint of a solid rectangular weight hides the centre of
   * its shadow. Only draw the soft lip projecting beyond the base. */
  plinth(x: number, z: number, width: number, depth: number, spread: number) {
    const start = this.positions.length / 3;
    for (let i = 0; i < 4; i++) {
      const u = i === 0 || i === 3 ? -1 : 1, v = i < 2 ? -1 : 1;
      const dx = x + u * width / 2, dz = z + v * depth / 2;
      this.point(dx, dz, .51);
      // Clip the two outer corners of the falloff at each turn.
      this.point(dx + u * spread * (i % 2 ? .4 : 1), dz + v * spread * (i % 2 ? 1 : .4), 0);
      this.point(dx + u * spread * (i % 2 ? 1 : .4), dz + v * spread * (i % 2 ? .4 : 1), 0);
      const a = start + 3 * i, b = start + 3 * ((i + 1) % 4);
      this.indices.push(a, a + 1, a + 2, a, a + 2, b, b, a + 2, b + 1);
    }
  }

  // Trace the actual board base edges, including curved corners. A single
  // rectangular falloff would paint shadows across doors and aisle openings.
  alongWall(mesh: THREE.Mesh, low = false) {
    const { index, attributes } = mesh.geometry, p = attributes.position!;
    const triangle = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const normal = new THREE.Vector3(), edge = new THREE.Vector3();
    const count = index?.count ?? p.count;
    for (let i = 0; i < count; i += 3) {
      let high = -1, onFloor = 0;
      for (let j = 0; j < 3; j++) {
        const v = triangle[j]!.fromBufferAttribute(p, index ? index.getX(i + j) : i + j)
          .applyMatrix4(mesh.matrixWorld);
        if (v.y < .01) onFloor++;
        if (v.y > .2) high = j;
      }
      if (onFloor !== 2 || high < 0) continue;
      const a = triangle[(high + 1) % 3]!, b = triangle[(high + 2) % 3]!;
      normal.subVectors(b, a).cross(edge.subVectors(triangle[high]!, a)).normalize();
      if (Math.abs(normal.y) > .1 || (!low && normal.dot(a) >= 0)) continue;
      const width = low ? .28 : .91, strength = low ? .49 : .40;
      const start = this.positions.length / 3;
      for (const [offset, value] of [[0, 1], [.085, .61], [.35, .25], [1, 0]] as const) {
        const dx = width * offset * normal.x, dz = width * offset * normal.z;
        this.point(a.x + dx, a.z + dz, value * strength);
        this.point(b.x + dx, b.z + dz, value * strength);
      }
      for (let j = start; j < start + 6; j += 2) {
        this.indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
      }
    }
  }

  addTo(root: THREE.Group) {
    if (!this.positions.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Uint8BufferAttribute(this.colors, 4, true));
    geometry.setIndex(this.indices);
    geometry.applyMatrix4(root.matrixWorld.clone().invert());
    const material = new THREE.MeshBasicMaterial({
      color: 0x071117, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -.5, polygonOffsetUnits: -1,
    });
    material.forceSinglePass = true;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'Court equipment and perimeter occlusion';
    mesh.renderOrder = -2;
    root.add(mesh);
  }
}
