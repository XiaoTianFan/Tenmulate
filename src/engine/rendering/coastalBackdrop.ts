import type * as THREE from 'three';
import { FixtureBatch, type Point } from './fixtureBatch';

// One distant, untextured landscape draw. The open end faces the bay and
// the other end rises to a limestone ridge above a stepped hillside town.
// Keep the same skyline at both render qualities, even in a live switch.
export function installCoast(root: THREE.Group, compact: boolean) {
  const land = new FixtureBatch();
  let seed = 1739;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const height = (x: number) => 56 + 7.5 * Math.cos(.052 * x) + 5 * Math.sin(.136 * x) +
    5.8 * Math.cos(x * .029) + 2.6 * Math.cos(.304 * x) - 13 * Math.max(0, (x - 72) / 49);
  for (let tier = 0; tier < 3; tier++) {
    const distance = 179 - 19 * tier;
    const tint = [0xb1bec8, 0x7c9995, 0x55774e][tier];
    const ridge = (x: number): Point =>
      [x, height(x - 6 * tier) * (1.19 - .235 * tier) + random() * 2.6, distance - random() * 7.4];
    let a = ridge(-182);
    for (let i = 1; i <= 128; i++) {
      const b = ridge(i * 364 / 128 - 182), shade = .66 + .28 * random();
      const foot = (p: Point): Point => [p[0], -6, p[2] - 24];
      const ledge = (p: Point): Point => [p[0], .82 * p[1] - tier * 1.3, p[2] - 12];
      land.panel(foot(a), foot(b), ledge(b), ledge(a), tint, shade * .48, shade);
      land.panel(ledge(a), ledge(b), b, a, tier ? 0x789484 : 0xc5c8bd, shade * .84, shade * 1.12);
      a = b;
    }
  }

  // Broken groups of warm stucco, recessed shutters and red tiled eaves.
  // Each house is anchored in the slope. No individual windows or trees
  // need materials, scene nodes or frame updates.
  const plaster = [0xeecdb5, 0xcd9476, 0xebd9bc, 0xc3b4a0, 0xdeb48b];
  function villa(x: number, y: number, z: number, w: number, h: number) {
    const front = z - 2.22;
    land.box([x, y / 2, z], [w, y, 4.4], plaster[Math.floor(random() * plaster.length)]);
    land.box([x, y, z], [w + .6, .42, 4.94], 0xb76849);
    for (const s of [-1, 1]) {
      land.panel([x - w / 2 - .25, y, z + s * 2.46], [x + w / 2 + .25, y, z + s * 2.46],
        [x + w / 2, y + 1.22, z], [x - w / 2, y + 1.22, z], 0xbb7056);
    }
    land.box([x - .23 * w, y + 1, z], [.58, 1.31, .61], 0xe2d4c4);
    const floors = Math.floor(h / 2.66);
    for (let j = 0; j < floors; j++) {
      const v = y - 2.71 * j - 1.77;
      if (!compact || !(j % 2)) land.box([x, v - .77, front], [w + .38, .23, 1.06], 0xdbcdbc);
      const columns = w < 6 ? 2 : 4;
      for (let i = 0; i < columns; i++) {
        const u = x + w * ((i + .5) / columns - .5);
        land.panel([u - .46, v - .76, front], [u + .46, v - .76, front],
          [u + .46, v + .72, front], [u - .46, v + .72, front], (i + j) % 3 ? 0x576877 : 0x8a6757);
      }
    }
  }

  function cypress(x: number, z: number, base: number, h: number) {
    const n = compact ? 4 : 6;
    const edge = (i: number, top: boolean): Point => {
      const a = i * Math.PI * 2 / n, r = (top ? .006 : .085) * h;
      return [x + r * Math.cos(a), base + (top ? h : h * .53), z + r * Math.sin(a)];
    };
    for (let i = 0; i < n; i++) {
      const a = edge(i, false), b = edge(i + 1, false);
      const foot = (p: Point): Point => [x + (p[0] - x) * .57, base, z + (p[2] - z) * .57];
      const color = i % 2 ? 0x3a6345 : 0x426445;
      land.panel(foot(a), foot(b), b, a, color, .42, .81);
      land.panel(a, b, edge(i + 1, true), edge(i, true), color, .81, 1.24);
    }
  }
  for (let j = 0; j < 3; j++) {
    for (let x = -133; x < 135; x += 5 + random() * 7) {
      const z = 135 - j * 16 + random() * 5;
      const y = height(x - 11) * (.72 - .12 * j) + random() * 6;
      if (random() > .29) villa(x, y, z, 4 + random() * 5.3, 13 + random() * 3);
      cypress(x - 4.2, z - 3, y - 13, 9 + random() * 10);
    }
  }

  // A planted escarpment links the town to the paths behind the terraces.
  // The water is below the court. It comes into view from higher orbits.
  land.box([0, -5.27, -12], [620, .27, 620], 0x3788a5);
  land.box([0, -2.93, 22], [156, 5.62, 172], 0xc8bba5);
  const slope = (x: number, t: number): Point => [x, -5 + t * (8 + height(x - 11) * .42),
    68 + t * (24 + 6.7 * Math.cos(x / 18))];
  for (let i = 0; i < 68; i++) {
    const x = i * 4 - 136;
    land.panel(slope(x, 0), slope(x + 4, 0), slope(x + 4, 1), slope(x, 1), 0x578054, .59, .97);
    const [u, y, z] = slope(x, .78);
    cypress(u + random(), z - 1, y - 4.2, 11 + random() * 9);
  }

  // Small sails pick out the far channel without interrupting play.
  for (const k of [-1, 1]) {
    land.box([k * 76, .17, 22], [.36, .74, 172], 0xc8bba5);
    land.box([k * 58, -.12, -9], [5.4, .32, 87], 0x557d51);
    for (let i = -4; i <= 4; i++) cypress(k * (58 + random()), i * 9 - 8, .04, 10 + random() * 6);
  }
  for (let i = 0; i < 14; i++) {
    const x = -156 + i * 23 + random() * 8, z = -97 - random() * 52, h = 5 + random() * 7;
    land.box([x, -4.83, z], [h * .69, .72, 1.86], 0xf8f4de);
    land.panel([x - h * .3, -4.45, z], [x, -4.45, z], [x, h - 4.3, z], [x - .1, h - 4.3, z], 0xf4f5de);
    land.panel([x + h * .27, -4.4, z], [x + .16, -4.4, z], [x + .16, h - 5.7, z], [x + .24, h - 5.7, z], 0xd8e8df);
  }
  const mesh = land.addTo(root, 'Terraced hillside');
  mesh.castShadow = false;
}
