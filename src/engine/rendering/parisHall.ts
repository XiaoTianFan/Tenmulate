import * as T from 'three';

type Coordinates = [number, number, number];

/** The dark green practice enclosure used for the comparison film.
 * Keep the registered regulation floor, filtered weave and tape from the
 * indoor hard court. Everything else is built locally, with no texture fetch. */
export function installParisHall(root: T.Group, performance: boolean) {
  root.traverse((object) => {
    if (!(object instanceof T.Mesh || object instanceof T.Sprite || object instanceof T.Line)) return;
    if (
      object.userData.surfaceRole ||
      object.userData.role === 'filtered-net' ||
      object.name === 'Net cable, headband and centre strap'
    )
      return;
    object.visible = false;
    // Old roof meshes must stay hidden when leaving the overhead editor.
    delete object.userData.arenaPart;
  });
  const group = new T.Group();
  group.name = 'Paris practice hall';
  group.userData.arenaPart = 'roof';
  root.add(group);
  const mats: Record<number, T.MeshBasicMaterial> = {};
  let seed = 450;
  const rand = () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const batch: Record<number, T.Matrix4[]> = {};
  const V = (...a: Coordinates) => new T.Vector3(...a);
  const solid = (c: number) => (mats[c] ??= new T.MeshBasicMaterial({ color: c, toneMapped: false }));
  const cube = new T.BoxGeometry(1, 1, 1);
  function box(col: number, x: number, y: number, z: number, w: number, h: number, d: number, rot?: Coordinates) {
    const q = new T.Quaternion();
    if (rot) q.setFromEuler(new T.Euler(...rot));
    (batch[col] ??= []).push(new T.Matrix4().compose(V(x, y, z), q, V(w, h, d)));
  }
  function rod(c: number, start: Coordinates, finish: Coordinates, s: number, sz = s) {
    const a = V(...start),
      b = V(...finish);
    const q = new T.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize());
    (batch[c] ??= []).push(new T.Matrix4().compose(a.clone().lerp(b, 0.5), q, V(s, a.distanceTo(b), sz)));
  }
  function drawFabric(side: boolean) {
    const cvs = document.createElement('canvas');
    const scale = performance ? 0.25 : 0.5;
    const w = side ? 4096 : 3072,
      h = 1024;
    cvs.width = w * scale;
    cvs.height = h * scale;
    const g = cvs.getContext('2d')!;
    g.scale(scale, scale);
    const tone = g.createLinearGradient(0, 0, 0, h);
    tone.addColorStop(0, '#1c3734');
    tone.addColorStop(0.17, '#2c5048');
    tone.addColorStop(0.59, '#244942');
    tone.addColorStop(0.93, '#193b35');
    tone.addColorStop(1, '#0a1e1e');
    g.fillStyle = tone;
    g.fillRect(0, 0, w, h);
    // Gentle scalloping and vertical seams at the ties.
    const count = side ? 14 : 8;
    for (let k = 0; k < count; k++) {
      const a = (k * w) / count,
        ww = w / count;
      const light = g.createLinearGradient(a, 0, a + ww, 0);
      for (const [f, v] of [
        [0, 0.23],
        [0.018, 0.14],
        [0.08, 0.07],
        [0.45, 0.008],
        [0.87, 0.02],
        [0.987, 0.1],
        [1, 0.24],
      ])
        light.addColorStop(f, 'rgba(0,4,5,' + v + ')');
      g.fillStyle = light;
      g.fillRect(a, 0, ww + 0.5, h);
      g.fillStyle = '#b2d9d710';
      g.fillRect(a + 4, 0, 1.8, h);
      for (let j = 0; j < 9; j++) {
        const x = a + rand() * ww;
        const W = 7 + rand() * 21,
          Y = h * (0.1 + rand() * 0.84);
        const t = g.createLinearGradient(x - W, 0, x + W, 0);
        t.addColorStop(0, '#01161600');
        t.addColorStop(0.4, '#01161613');
        t.addColorStop(0.68, '#6b958a0b');
        t.addColorStop(1, '#6b958a00');
        g.fillStyle = t;
        g.beginPath();
        g.moveTo(x - W, 0);
        g.quadraticCurveTo(x + W * 0.12, Y * 0.2, x - 6, Y);
        g.lineTo(x + W, 0);
        g.fill();
      }
    }
    for (let i = 0; i < w; i += 28) {
      g.fillStyle = 'rgba(168,204,191,.47)';
      g.beginPath();
      g.arc(i + 10, 8, 2.2, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#172023';
      g.fillRect(i + 9, 0, 2, 8);
    }
    if (!side) {
      g.textAlign = 'center';
      g.fillStyle = 'rgba(190,221,207,.45)';
      for (const a of [0.237, 0.763]) {
        g.font = 'bold 56px sans-serif';
        g.fillText('TENMULATE', w * a, h * 0.545);
        g.font = '500 28px sans-serif';
        g.fillText('P R A C T I C E', w * a, h * 0.595);
      }
      g.strokeStyle = '#acccbc89';
      g.lineWidth = 4;
      g.strokeRect(w * 0.5 - 68, h * 0.47, 136, 133);
      g.font = 'bold 65px sans-serif';
      g.fillText('YM', w * 0.5, h * 0.564);
    }
    const shade = g.createLinearGradient(0, 0, w, 0);
    for (const [f, x] of [
      [0, 0.4],
      [0.09, 0.1],
      [0.3, 0],
      [0.68, 0],
      [0.93, 0.12],
      [1, 0.37],
    ])
      shade.addColorStop(f, 'rgba(7,17,21,' + x + ')');
    g.fillStyle = shade;
    g.fillRect(0, 0, w, h);
    const tex = new T.CanvasTexture(cvs);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    return new T.MeshBasicMaterial({ map: tex, toneMapped: false });
  }
  const end = drawFabric(false),
    edge = drawFabric(true);
  const curtainH = 7.1,
    sideX = 9.64,
    endZ = 18.76;
  function fabric(side: boolean, sign: number) {
    const len = side ? 2 * endZ + 0.08 : sideX * 2 + 0.08;
    const geom = new T.PlaneGeometry(len, curtainH, side ? 224 : 136, 10);
    const pos = geom.getAttribute('position');
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j),
        y = pos.getY(j);
      const ripple =
        0.023 * Math.sin(x * 5.3 + y * 0.28) +
        0.014 * Math.sin(x * 15.7 + y * 0.4) +
        0.011 * Math.cos(x * 2 + y * 0.31);
      pos.setZ(j, ripple * (1.1 - 0.08 * y));
    }
    const mesh = new T.Mesh(geom, side ? edge : end);
    mesh.rotation.y = side ? -sign * Math.PI * 0.5 : sign > 0 ? Math.PI : 0;
    mesh.position.set(side ? sideX * sign : 0, curtainH * 0.5 - 0.014, side ? 0 : endZ * sign);
    group.add(mesh);
  }
  for (const sign of [-1, 1]) {
    fabric(false, sign);
    fabric(true, sign);
    box(0x172127, sign * 9.74, 9.9, 0, 0.1, 5.9, 38);
    box(0x131e24, 0, 9.9, sign * 18.84, 20.1, 5.9, 0.1);
    box(0x687378, sign * 9.57, 7.11, 0, 0.047, 0.058, 38);
    box(0x6c787c, 0, 7.11, sign * 18.72, 19.48, 0.06, 0.05);
    box(0x41494d, 0, 7.25, sign * 18.76, 19.48, 0.04, 0.05);
    for (let x = -9.6; x < 9.61; x += 4.8) box(0x4e5658, x, 9.7, sign * 18.7, 0.13, 5.15, 0.1);
  }
  // Steel roof, alternating cross-braces, housings, and luminous panels.
  box(0x202931, 0, 11.94, 0, 20.4, 0.17, 38.4);
  for (let x = -9.6; x < 9.61; x += 0.4) box(0x313b41, x, 11.834, 0, 0.034, 0.041, 38.2);
  for (let z = -18.4; z < 18.45; z += 4.6) {
    for (const s of [-1, 1]) {
      const x = s * 9.43;
      for (const dx of [-0.105, 0.105]) box(0x535b5e, x + dx, 9.23, z, 0.063, 4.51, 0.127);
      for (let k = 0; k < 9; k++) {
        const a = x + (k % 2 === 0 ? -0.11 : 0.11);
        rod(0x465054, [a, 7.02 + k * 0.49, z], [2 * x - a, 7.02 + (k + 1) * 0.49, z], 0.035);
      }
    }
    for (const y of [10.71, 11.55]) {
      box(0x424d51, 0, y, z, 19, 0.1, 0.2);
      box(0x6a7376, 0, y - 0.055, z, 19, 0.018, 0.223);
    }
    for (let x = -9.45, i = 0; x < 9.4; x += 1.05, i++) {
      rod(0x50595e, [x, i % 2 ? 11.52 : 10.73, z], [x + 1.05, i % 2 ? 10.73 : 11.52, z], 0.062, 0.074);
    }
  }
  for (const s of [-1, 1]) {
    for (const a of [3.86, 7.04]) box(0x4a5359, s * a, 10.49, 0, 0.103, 0.124, 38);
    for (let z = -16.1; z < 16.16; z += 4.6) {
      for (const xx of [4.95, 7.74]) {
        const x = xx * s;
        for (const dz of [-0.67, 0.67]) box(0x70787a, x, 10.16, z + dz, 0.012, 0.84, 0.012);
        box(0x363e42, x, 9.72, z, 0.74, 0.16, 1.82);
        box(0x99a4a2, x, 9.627, z, 0.71, 0.032, 1.76);
        for (let j = -1; j < 2; j++) box(0xfffcf1, x + 0.21 * j, 9.606, z, 0.196, 0.024, 1.693);
      }
    }
  }
  for (const sign of [-1, 1]) {
    box(0xe5e5df, 6.399 * sign, 0.552, 0, 0.092, 1.104, 0.097);
    box(0xf5f4ef, 6.399 * sign, 1.095, 0, 0.104, 0.031, 0.106);
    box(0xcccac6, 6.49 * sign, 0.05, 0, 0.36, 0.1, 0.185);
    box(0x141d1d, 6.4 * sign, 0.902, -0.069, 0.062, 0.072, 0.067);
    rod(0x373f3d, [6.4 * sign, 0.83, -0.088], [6.4 * sign, 0.92, -0.088], 0.017);
    box(0x373f3d, 5.03 * sign, 0.527, 0.003, 0.025, 1.054, 0.028);
    box(0x303633, 5.03 * sign, 0.021, 0, 0.069, 0.04, 0.087);
  }
  // Low players' bench, racket bag and court-side cabinet, beyond the doubles alley.
  for (let a = -1; a <= 1; a++) {
    box(0xd6dbd5, -7.76 + a * 0.149, 0.475, -2.94, 0.145, 0.048, 2.42);
    box(0xe6e9df, -7.97 - a * 0.021, 0.762 + a * 0.13, -2.94, 0.038, 0.125, 2.41, [0, 0, 0.152]);
  }
  for (const a of [-3.92, -2]) {
    for (const x of [-7.94, -7.565]) {
      box(0x999f9d, x, 0.21, a, 0.05, 0.44, 0.05);
      box(0x393f40, x, 0.021, a, 0.062, 0.039, 0.061);
    }
    box(0x909c9a, -7.755, 0.423, a, 0.44, 0.062, 0.054);
    box(0xb2b7b4, -7.992, 0.641, a, 0.044, 0.563, 0.048, [0, 0, 0.127]);
    box(0x6b7b78, -7.766, 0.135, a, 0.395, 0.026, 0.03);
  }
  function soft(c: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    const me = new T.Mesh(new T.SphereGeometry(1, 20, 12), solid(c));
    me.position.set(x, y, z);
    me.scale.set(w, h, d);
    group.add(me);
  }
  soft(0x263741, -7.74, 0.63, -3.53, 0.2, 0.143, 0.509);
  soft(0x455761, -7.7, 0.649, -3.54, 0.175, 0.134, 0.432);
  soft(0x223038, -7.68, 0.648, -3.55, 0.18, 0.117, 0.425);
  box(0x677b86, -7.503, 0.615, -3.53, 0.009, 0.023, 0.5);
  for (const a of [-2.58, -2.43]) {
    box(0x7fadb0, -7.72, 0.616, a, 0.065, 0.234, 0.066);
    box(0xc0d3d1, -7.72, 0.726, a, 0.066, 0.036, 0.067);
    box(0x445665, -7.72, 0.76, a, 0.043, 0.037, 0.041);
  }
  for (const b of [0, 1, 2]) box(0xe4e2d9, -7.79, 0.53 + b * 0.054, -2.12, 0.366, 0.054, 0.317, [0, b * 0.059, 0]);
  for (const x of [-7.83, -7.46])
    for (const z of [-1.18, -0.54]) {
      box(0x20292a, x, 0.49, z, 0.025, 0.93, 0.025);
      soft(0x172326, x, 0.053, z, 0.045, 0.046, 0.026);
    }
  box(0x243840, -7.643, 0.833, -0.86, 0.422, 0.316, 0.691);
  box(0x141e21, -7.643, 0.846, -0.86, 0.407, 0.29, 0.681);
  box(0x4b6364, -7.643, 0.966, -0.86, 0.434, 0.027, 0.701);
  box(0xb7bdb9, -7.428, 0.83, -0.86, 0.01, 0.019, 0.517);
  for (const [c, transforms] of Object.entries(batch)) {
    const mesh = new T.InstancedMesh(cube, solid(Number(c)), transforms.length);
    transforms.forEach((m, i) => mesh.setMatrixAt(i, m));
    group.add(mesh);
  }
}
