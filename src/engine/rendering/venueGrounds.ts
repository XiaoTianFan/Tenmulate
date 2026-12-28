import type { Point, VenueTrim } from './venueTrim';

/** Bent trunks with a crown of arching, double-sided fronds. The palms
 * use the opaque stand batch and need no billboards or alpha sorting. */
export function palm(trim: VenueTrim, compact: boolean, x: number, z: number, y: number, height: number) {
  const angle = x * 3.6 + z * .8;
  const flex = height * .071;
  const trunk = (t: number): Point => [
    x + Math.cos(angle) * flex * t * t, y + height * t, z + Math.sin(angle) * flex * t * t,
  ];
  const r = Math.min(.48, height * .037);
  trim.beam(trunk(0), trunk(.56), r, r, 0x756143, true);
  trim.beam(trunk(.56), trunk(.95), r * .86, r * .86, 0x8b734f, true);
  trim.beam(trunk(.95), trunk(1), r, r, 0x5c6e3a, true);
  const [u, h, v] = trunk(1);
  const count = compact ? 7 : 11;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + angle;
    const length = Math.min(5.91, height * .49) * (.78 + .21 * Math.sin(i * 1.7 + angle));
    const rise = (i / count - .55) * 1.19;
    const leaf = (t: number, spread: number): Point => {
      const radius = length * (1 - .51 * Math.max(rise, 0)) * t;
      const width = length * spread;
      return [u + Math.cos(a) * radius - Math.sin(a) * width, h + length * t * (rise + .95 * (1 - t)),
        v + Math.sin(a) * radius + Math.cos(a) * width];
    };
    const green = i % 3 ? 0x31663a : 0x58783e;
    trim.sheet(leaf(0, -.014), leaf(0, .014), leaf(.48, .125), leaf(.48, -.125), green, 0x396340);
    trim.sheet(leaf(.48, -.125), leaf(.48, .125), leaf(1, .01), leaf(1, -.01), 0x537c39, green);
  }
}

/** Low-poly street trees in the same static draw as the paved approaches.
 * The silhouettes remain irregular when viewed along a straight path. */
export function treeRow(trim: VenueTrim, compact: boolean, x: number, z: number,
  dx: number, dz: number, count: number, scale = 1) {
  const facets = compact ? 5 : 7;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4 + x - z;
    const u = x + i * dx, v = z + i * dz;
    const h = (5.1 + .84 * Math.cos(a)) * scale, r = h * .36;
    trim.block(u, .91, v, .27, 2.8, .28, 0x584d3d);
    const edge = (j: number, radius: number, y: number): Point => {
      const t = a + j * 2 * Math.PI / facets;
      return [u + radius * Math.cos(t), y, v + radius * Math.sin(t)];
    };
    const lower = (t: number) => edge(t, .29, 1.78);
    const middle = (t: number) => edge(t, r, .66 * h + .27 * Math.sin(a + t % facets));
    const top = (t: number) => edge(t, .04, h);
    for (let j = 0; j < facets; j++) {
      const leaf = (j + i) % 2 ? 0x628052 : 0x708953;
      trim.sheet(lower(j), middle(j), middle(j + 1), lower(j + 1), 0x435e46, leaf);
      trim.sheet(middle(j), top(j), top(j + 1), middle(j + 1), leaf, 0x435e46);
    }
  }
}

/** Training courts just beyond the club gates. At this distance only
 * the painted boundaries, opaque windscreens and net tape read. */
export function clubCourts(trim: VenueTrim, x: number, z: number, rows: number, clay: number, fence: number) {
  trim.block(x, -.29, z, 19.6 * rows + 1.1, .33, 37.25, clay);
  for (const s of [-1, 1]) {
    trim.block(x, 1.07, z + 18.51 * s, 19.6 * rows + 1.17, 2.41, .13, fence);
    trim.block(x + (9.8 * rows + .5) * s, .57, z, .13, 1.4, 37.15, fence);
  }
  for (let i = 0; i < rows; i++) {
    const u = x + (i + .5 - rows / 2) * 19.6;
    for (const s of [-1, 1]) {
      for (const d of [4.115, 5.485]) trim.block(u + s * d, -.054, z, .102, .02, 23.77, 0xeadacc);
      trim.block(u, -.059, z + 11.885 * s, 11.03, .03, .131, 0xeadacc);
      trim.block(u, -.06, z + 6.4 * s, 8.23, .03, .114, 0xeadacc);
    }
    trim.block(u, -.05, z, .102, .025, 12.8, 0xeadacc);
    trim.block(u, .35, z, 12.79, 1, .125, fence);
    trim.block(u, .86, z, 12.81, .069, .14, 0xe9e8de);
  }
}
