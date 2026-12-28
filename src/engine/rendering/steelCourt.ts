import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import type { Point, VenueTrim } from './venueTrim';
import { treeRow } from './venueGrounds';

const bowl = bowls['clay-sunset-arena']!;
const signs = [-1, 1];
const silver = 0xb5bec3, steel = 0x77838f, zinc = 0x8895a0, charcoal = 0x343f48;
const red = 0xaa3028, glass = 0x304c5a, oxide = 0x542c28;
const halfWidth = 23, halfLength = 34;
const eave = 30.55, rail = 27.4, lightHeight = 26.78;

export function steelBank(sx: number, sz: number): Point {
  return [(halfWidth - .57) * sx, lightHeight, 24 * sz];
}

/** A rectilinear outer box, with a separate ramp landing at each end.
 * The perforated steel at the portals sits above the clear player lane. */
export function metalTrim(trim: VenueTrim, compact: boolean) {
  // Bridge accesses cross a shallow reflecting basin. The main promenade
  // and all of its plantings stay outside the steel envelope.
  trim.block(0, -.87, 0, 575, .48, 575, 0x53754f);
  trim.block(0, -.58, 0, 190, .31, 199, 0x456c74);
  trim.block(0, -.31, 0, 129, .25, 149, 0x959996);
  for (const k of signs) {
    trim.block(k * 60, -.17, 0, .28, .13, 148, silver);
    trim.block(0, -.27, k * 89, 14, .34, 31, 0xb5af9f);
    trim.block(0, -.45, k * 103, 210, .58, 8, 0xc8bdad);
    trim.block(k * 98, -.58, 0, 6.45, .48, 198, 0xd8cdbb);
    for (const s of signs) {
      trim.block(s * 6.82, .28, k * 87, .22, .84, 26, silver);
      trim.block(s * 33, -.09, k * 71, 42, .24, 3.9, 0x587343);
      treeRow(trim, compact, s * 15, k * 71, 6.12 * s, 0, 7);
      treeRow(trim, compact, s * 98, k * 6, 0, 10 * k, 10);
    }
    for (const s of signs) {
      const z = bowl.access.z * s;
      trim.block(k * 11.83, 2.41, z, .38, .64, 3.01, zinc);
      trim.block(k * 11.65, 2.1, z, .14, .102, 3.05, charcoal);
      for (let i = 0; i < 7; i++) for (const h of [2.31, 2.56]) {
        const offset = z + (i - 3) * .398;
        // Chamfered louvres are just three faces apiece.
        const p = (u: number, v: number): Point => [k * 11.63, h + v, offset + u];
        trim.sheet(p(-.112, -.047), p(.112, -.047), p(.112, .047), p(-.112, .047), charcoal, charcoal);
        for (const d of signs) trim.sheet(p(-.112, d * .047), p(.112, d * .047),
          p(.06, d * .098), p(-.06, d * .098), charcoal, charcoal);
      }
      // Sloping stringers and landings outside the upper gallery.
      for (let i = 0; i < 4; i++) {
        const y = .35 + 6.3 * i, z0 = k * (63.2 + .48 * (i % 2));
        const x = (i % 2 ? 45 : 31) * s, end = (i % 2 ? 31 : 45) * s;
        trim.block(x, y, z0, 3.8, .38, 3.4, charcoal);
        trim.block(x, y + .72, z0 + k * 1.61, 3.86, 1.34, .095, red);
        trim.beam([x, y, z0], [end, y + 6.3, z0], 2.9, .55, oxide, true);
        trim.beam([x, y + .67, z0 + k * 1.46], [end, y + 6.97, z0 + k * 1.46], .1, 1.32, red);
      }
    }
    for (const end of [true, false]) {
      const half = end ? 51.5 : 62.5;
      const p = (t: number, y: number, inset = 0): Point => end
        ? [t, y, k * (62.5 - inset)] : [k * (51.5 - inset), y, t];
      const bays = end ? 18 : 22;
      for (let i = 0; i < bays; i++) {
        const left = 2 * half * (i / bays - .5), right = left + 2 * half / bays;
        const entry = Math.abs(left + right) < 24;
        trim.beam(p(left, 12), p(right, 12), .36, 24.82, i % 2 ? silver : 0xabb6bb);
        trim.beam(p(left, -.1, -.36), p(left, 25.48, -.36), .55, .34, steel);
        trim.beam(p(left, 2.8, -.32), p(right, 2.8, -.32), .13, 5.76, entry ? glass : 0x485861);
        trim.beam(p(left, 13, -.27), p(right, 13, -.27), .12, 1.12, glass);
        if (i % 2 === 0) trim.beam(p(left, 22.63, -.49), p(right, 24.55, -.49), .26, .26, zinc);
      }
      for (const y of [5.77, 12.3, 13.7, 24.59]) trim.beam(p(-half, y, -.33), p(half, y, -.33), .71, .43, charcoal);
      if (!compact) for (let j = 0; j < 15; j++) {
        if (j === 6) continue;
        trim.beam(p(-half, 6.23 + 1.16 * j, -.21), p(half, 6.23 + 1.16 * j, -.21), .10, .071, steel);
      }
      trim.beam(p(-12.2, 5.47, -1.95), p(12.2, 5.47, -1.95), 4.7, .56, red, true);
    }
  }
}

// Triangulated lattice under a long upper chord. All dimensions and both
// ends of the web follow the rake of the lid when mounted to it.
function girder(roof: VenueTrim, at: (t: number, rise: number) => Point, bays: number, h: number) {
  roof.beam(at(0, 0), at(1, 0), .35, .29, steel, true);
  roof.beam(at(0, h), at(1, h), .32, .24, silver, true);
  for (let i = 0; i < bays; i++) {
    const apex = at((i + .5) / bays, h);
    roof.beam(at(i / bays, 0), apex, .145, .146, zinc);
    roof.beam(at((i + 1) / bays, 0), apex, .145, .146, zinc);
  }
}

/** A single tilted leaf, rolled across the west gallery. Its rear edge
 * overhangs the building. Trolleys and rams land on the two fixed runways. */
function parkedLeaf(roof: VenueTrim, compact: boolean) {
  const p = (t: number, z: number, rise = 0): Point => [-68.5 + 45.6 * t, 31.99 + 8.7 * t + rise, z];
  for (const s of signs) {
    const z = s * (halfLength + .75);
    roof.block(-22.45, 30.99, z, 92.8, .72, 1.01, charcoal);
    roof.block(-22.45, 31.39, z, 92.8, .11, .38, silver);
    roof.beam([-51.6, 24.66, z], [-68.6, 30.84, z], .67, .65, steel);
    for (const t of [.04, .77]) {
      const [x, y] = p(t, z);
      roof.block(x, 31.64, z, 2.66, .47, 1.24, red);
      roof.beam([x, 31.74, z], [x, y, z], .53, .49, silver);
      if (t > .5) roof.beam([x - 5, 31.24, z], [x, y, z], .41, .39, steel);
    }
    roof.beam(p(0, z, 1.31), p(1, z, 1.31), .38, 2.69, zinc, true);
    roof.beam(p(0, z, .06), p(1, z, .06), .44, .22, charcoal);
  }
  const length = halfLength + .75;
  const ribs = compact ? 5 : 9;
  for (let j = 0; j < ribs; j++) {
    const z = length * 2 * ((j + .5) / ribs - .5);
    girder(roof, (t, h) => p(t, z, h), compact ? 5 : 8, 2.37);
  }
  for (const t of [0, 1]) {
    roof.beam(p(t, -length, 1.34), p(t, length, 1.34), .47, 2.68, zinc, true);
    roof.beam(p(t, -length, .22), p(t, length, .22), .55, .32, charcoal);
  }
  const strips = compact ? 18 : 36;
  for (let i = 0; i < strips; i++) {
    const a = i / strips, b = (i + 1) / strips;
    roof.sheet(p(a, -length, 2.6), p(a, length, 2.6), p(b, length, 2.6), p(b, -length, 2.6),
      i % 3 ? 0xc2cbd0 : 0xbac2c7, i % 2 ? steel : 0x7e8996);
    roof.beam(p(a, -length, 2.61), p(a, length, 2.61), .076, .16, zinc);
  }
}

/** Deep fixed eaves run around a clear rectangular opening. Alternate web
 * bays carry recessed lamp arrays, all in one cutaway geometry batch. */
export function metalRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const k of signs) for (const end of [false, true]) {
    const half = end ? 52 : halfLength, depth = 29;
    const p = (t: number, y: number, d: number): Point => end
      ? [t, y, k * (halfLength + d)] : [k * (halfWidth + d), y, t];
    const bays = end ? 16 : 12;
    for (let i = 0; i < bays; i++) {
      const u = half * (2 * i / bays - 1), v = u + 2 * half / bays;
      const a = k === (end ? 1 : -1) ? u : v, b = u + v - a;
      roof.sheet(p(a, eave, 0), p(a, eave, depth), p(b, eave, depth), p(b, eave, 0),
        i % 2 ? 0xb4bdc3 : silver, i % 2 ? 0x5b6a75 : 0x606e79);
      roof.beam(p(u, eave, 0), p(u, eave, depth), .12, .24, zinc);
      // Paired rooftop air intakes well clear of the west runway.
      if (end && i % 3 === 0) {
        roof.beam(p(u + .71, eave + .45, 24), p(v - .71, eave + .45, 24), 2.12, .88, charcoal, true);
        for (let j = 0; j < 4; j++) {
          roof.beam(p(u + .77, eave + .93, 23.2 + .51 * j), p(v - .77, eave + .93, 23.2 + .51 * j), .27, .12, silver);
        }
      }
      if (i % (compact ? 4 : 2) === 0) {
        girder(roof, (t, h) => p(u, rail + h, t * depth), compact ? 3 : 5, eave - rail - .21);
      }
      if (i % 2 === 0) roof.beam(p(u, 24.55, depth - .59), p(u, eave, depth - .59), .82, .91, steel);
    }
    for (const d of [3.15, 20.7]) roof.beam(p(-half, eave + .16, d), p(half, eave + .16, d), .22, .35, steel, true);
    roof.beam(p(-half, eave - .25, .04), p(half, eave - .25, .04), .41, .66, silver, true);
    roof.beam(p(-half, rail, .02), p(half, rail, .02), .81, .47, charcoal, true);
    roof.beam(p(-half, 27.44, depth - .13), p(half, 27.44, depth - .13), .32, 6.12, zinc, true);
    girder(roof, (t, h) => p(half * (2 * t - 1), rail + h, .08), bays, eave - rail - .33);
    if (!end) {
      // Close the two returns under the transverse lintels.
      for (const s of signs) roof.beam(p(s * halfLength, 27.44, depth - .12),
        p(s * (halfLength + depth), 27.44, depth - .12), .32, 6.12, zinc);
    }
    const n = end ? 2 : 3;
    for (let j = -n; j <= n; j++) {
      const t = j * 8;
      roof.beam(p(t - 2.92, lightHeight, -.05), p(t + 2.92, lightHeight, -.05), .91, 1.03, charcoal, true);
      const dx = 2.73 * (end ? -k : k);
      for (let i = 0; i < 8; i++) {
        const u = t + (i - 3.5) * .68;
        roof.beam(p(u - .29, lightHeight, -.515), p(u + .29, lightHeight, -.515), .042, .72, 0xe5e2da);
      }
      panel(p(t - dx, lightHeight - .36, -.57), p(t + dx, lightHeight + .36, -.57));
    }
  }
  parkedLeaf(roof, compact);
}
