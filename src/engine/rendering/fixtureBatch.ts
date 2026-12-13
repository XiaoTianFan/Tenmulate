import * as THREE from 'three';

export type Point = readonly [number, number, number];

// Reuse the CPU templates. Only the combined, indexed mesh goes to the GPU.
const block = new THREE.BoxGeometry();
const rod = new THREE.CylinderGeometry(1, 1, 1, 10);
const wire = new THREE.CylinderGeometry(1, 1, 1, 6);
const up = new THREE.Vector3(0, 1, 0);
const finish = {
  fabric: [.88, 0], coated: [.62, .025], steel: [.36, .51], polymer: [.40, 0],
} as const;
type Finish = keyof typeof finish;

/** Static detailing for one registered assembly. Bake paint and local
 * occlusion into the vertices so small fittings do not each cost a draw. */
export class FixtureBatch {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly finishes: number[] = [];
  private readonly indices: number[] = [];
  private readonly paint = new THREE.Color();
  private readonly p = new THREE.Vector3();
  private readonly n = new THREE.Vector3();
  private readonly rotation = new THREE.Quaternion();
  private readonly transform = new THREE.Matrix4();
  private readonly normalMatrix = new THREE.Matrix3();

  private vertex(shade: number, surface: Finish = 'fabric') {
    this.positions.push(this.p.x, this.p.y, this.p.z);
    this.normals.push(this.n.x * 32767, this.n.y * 32767, this.n.z * 32767);
    this.colors.push(Math.min(1, this.paint.r * shade) * 65535, Math.min(1, this.paint.g * shade) * 65535,
      Math.min(1, this.paint.b * shade) * 65535);
    this.finishes.push(finish[surface][0] * 255, finish[surface][1] * 255);
  }

  private instance(template: THREE.BufferGeometry, color: number, surface: Finish) {
    this.paint.setHex(color);
    const offset = this.positions.length / 3;
    this.normalMatrix.getNormalMatrix(this.transform);
    const position = template.getAttribute('position'), normal = template.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      this.p.fromBufferAttribute(position, i).applyMatrix4(this.transform);
      this.n.fromBufferAttribute(normal, i).applyNormalMatrix(this.normalMatrix);
      // Darken undersides, then the final few centimetres at ground level.
      const shade = .92 + .08 * this.n.y;
      this.vertex(shade * (.56 + .44 * THREE.MathUtils.smoothstep(this.p.y, 0, .16)), surface);
    }
    for (const i of template.index!.array) this.indices.push(i + offset);
  }

  box(center: Point, size: Point, color: number, tilt = 0): void {
    this.transform.makeRotationZ(tilt).scale(this.p.set(...size)).setPosition(...center);
    this.instance(block, color, 'coated');
  }

  rod(a: Point, b: Point, radius: number, color: number, surface: Finish = 'steel'): void {
    const direction = this.p.set(...b).sub(this.n.set(...a));
    const length = direction.length();
    const rotation = this.rotation.setFromUnitVectors(up, direction.normalize());
    this.transform.makeRotationFromQuaternion(rotation).scale(this.p.set(radius, length, radius));
    this.transform.setPosition((a[0] + b[0]) * .5, (a[1] + b[1]) * .5, (a[2] + b[2]) * .5);
    this.instance(radius < .025 ? wire : rod, color, surface);
  }

  /** Turn the outline of a bottle about its vertical axis. Adjacent
   * bands share a rim, so a label needs no second overlapping shell. */
  bottle(base: Point, body: number, lid: number) {
    const [x, y, z] = base;
    const bands = [
      [0, .032, body], [.009, .039, body], [.046, .039, body],
      [.062, .037, body], [.068, .037, lid], [.118, .037, 0xf3f2e4],
      [.125, .037, lid], [.137, .039, body], [.164, .039, body],
      [.182, .035, body], [.203, .018, body], [.208, .018, 0x16232d],
      [.209, .022, lid], [.227, .022, lid], [.229, 0, lid],
    ] as const;
    const sides = 9;
    for (let i = 1; i < bands.length; ++i) {
      const [low, bottom] = bands[i - 1], [high, top, tint] = bands[i];
      this.paint.setHex(tint);
      const start = this.positions.length / 3;
      for (let j = 0; j < sides; ++j) {
        const angle = Math.PI * 2 * j / sides, dx = Math.cos(angle), dz = Math.sin(angle);
        this.n.set(dx, (bottom - top) / (high - low), dz).normalize();
        this.p.set(x + bottom * dx, y + low, z + bottom * dz);
        this.vertex(i === 1 ? .38 : .92, 'polymer');
        this.p.set(x + top * dx, y + high, z + top * dz);
        this.vertex(1, 'polymer');
        const a = start + 2 * j, b = start + 2 * ((j + 1) % sides);
        this.indices.push(a, a + 1, b);
        if (top > 0) this.indices.push(a + 1, b + 1, b);
      }
    }
  }

  /** Double-sided planar panel with an optional gradient across its width. */
  panel(a: Point, b: Point, c: Point, d: Point, color: number, shadeA = 1, shadeD = 1): void {
    this.paint.setHex(color);
    const offset = this.positions.length / 3;
    this.n.set(...b).sub(this.p.set(...a));
    this.n.cross(this.p.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize();
    this.p.set(...a); this.vertex(shadeA);
    this.p.set(...b); this.vertex(shadeA);
    this.p.set(...c); this.vertex(shadeD);
    this.p.set(...d); this.vertex(shadeD);
    this.indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
  }

  addTo(root: THREE.Group, name: string, side = 1): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Int16BufferAttribute(this.normals, 3, true));
    geometry.setAttribute('color', new THREE.Uint16BufferAttribute(this.colors, 3, true));
    geometry.setAttribute('fixtureFinish', new THREE.Uint8BufferAttribute(this.finishes, 2, true));
    if (side < 0) {
      geometry.scale(-1, 1, 1);
      for (let i = 0; i < this.indices.length; i += 3) {
        const a = this.indices[i]!;
        this.indices[i] = this.indices[i + 1]!;
        this.indices[i + 1] = a;
      }
    }
    geometry.setIndex(this.indices);
    geometry.applyMatrix4(root.matrixWorld.clone().invert());
    // Two bytes of finish per vertex distinguish cloth, coated panels and
    // steel fittings without adding another texture or draw per material.
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
    material.customProgramCacheKey = () => 'court-fixtures-v1';
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute vec2 fixtureFinish; varying vec2 vFinish;\n' + shader.vertexShader
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = fixtureFinish;');
      shader.fragmentShader = 'varying vec2 vFinish;\n' + shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;');
    };
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  }
}
