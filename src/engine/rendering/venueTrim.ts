import * as THREE from 'three';

export type Point = readonly [number, number, number];

/** Small, static architectural profiles. Build once per registered model,
 * in court metres. A rail, its posts and the surrounding trim share one
 * indexed draw. Keep cutaway hardware in its own batch. */
export class VenueTrim {
  private readonly xyz: number[] = [];
  private readonly rgb: number[] = [];
  private readonly indices: number[] = [];
  private readonly colour = new THREE.Color();
  private readonly along = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly corners = Array.from({ length: 8 }, () => new THREE.Vector3());

  private face(a: number, b: number, c: number, d: number) {
    const start = this.xyz.length / 3;
    for (const i of [a, b, c, d]) {
      const p = this.corners[i];
      this.xyz.push(p.x, p.y, p.z);
      this.rgb.push(this.colour.r, this.colour.g, this.colour.b);
    }
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  private tint(colour: number) {
    this.colour.setHex(colour).multiplyScalar(255);
    this.colour.r = Math.round(this.colour.r);
    this.colour.g = Math.round(this.colour.g);
    this.colour.b = Math.round(this.colour.b);
  }

  /** Double-skinned roof cladding, wound from outside. Two flat normals
   * let the lining and the weather face share the existing hardware draw. */
  sheet(a: Point, b: Point, c: Point, d: Point, outer: number, lining: number): void {
    this.corners[0].fromArray(a);
    this.corners[1].fromArray(b);
    this.corners[2].fromArray(c);
    this.corners[3].fromArray(d);
    this.tint(outer);
    this.face(0, 1, 2, 3);
    this.tint(lining);
    this.face(0, 3, 2, 1);
  }

  beam(a: Point, b: Point, width: number, height: number, colour: number, cap = false): void {
    const n = this.along.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (n.lengthSq() < 1e-8) return;
    n.normalize();
    const u = this.across.set(Math.abs(n.y) > .999 ? 1 : n.z, 0, Math.abs(n.y) > .999 ? 0 : -n.x).normalize();
    const v = this.up.crossVectors(n, u).normalize();
    u.multiplyScalar(width * .5);
    v.multiplyScalar(height * .5);
    this.tint(colour);
    for (let i = 0; i < 8; i++) {
      this.corners[i].fromArray(i < 4 ? a : b)
        .addScaledVector(u, i % 4 === 1 || i % 4 === 2 ? 1 : -1)
        .addScaledVector(v, i % 4 >= 2 ? 1 : -1);
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.face(i, j, j + 4, i + 4);
    }
    if (cap) {
      this.face(0, 3, 2, 1);
      this.face(4, 5, 6, 7);
    }
  }

  block(x: number, y: number, z: number, w: number, h: number, d: number, colour: number): void {
    this.beam([x, y, z - d / 2], [x, y, z + d / 2], w, h, colour, true);
  }

  install(root: THREE.Group, roof = false, illuminated?: string) {
    if (!this.indices.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.xyz, 3));
    geometry.setAttribute('color', new THREE.Uint8BufferAttribute(this.rgb, 3, true));
    geometry.setIndex(this.indices);
    if (!illuminated) geometry.computeVertexNormals();
    const material = illuminated
      ? new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .57, metalness: .16 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = illuminated ?? (roof ? 'Canopy hardware' : 'Stand hardware');
    if (roof) mesh.userData.arenaPart = 'roof';
    mesh.receiveShadow = !illuminated;
    root.add(mesh);
    return mesh;
  }
}
