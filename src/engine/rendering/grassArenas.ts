import * as THREE from 'three';
import type { GrassArenaStyle } from '../../domain/environment';
import { ring } from './bowlDetails';
import { floodRack, galleryBand } from './galleryDetails';
import { retainLowerSeats } from './seatSectors';
import { galleryEdge, galleryFrames, standsProfile } from './upperDeck';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import type { Point, VenueTrim } from './venueTrim';
import { club, clubBank } from './londonClub';
import { eastbourneGallery, parkLights } from './openGrandstands';
import { hillBank, hillClub } from './hillClub';

export { clubRoof } from './londonClub';

const bowl = bowls['grass-center-court']!;
const retired = /^(Tier_[23]_|Continuous_(dark_|inner_|narrow_|garden_foundation_)|Exterior_|Garden_|Baseline_neutral_|Sideline_neutral_)/;
const signs = [-1, 1], green = 0x134636, blue = 0x1459a1, ivory = 0xe9e4d6, white = 0xdde0d9;
const iron = 0x495c61, silver = 0x8c999a, glass = 0x29464b;
const opening = { x: 17.5, z: 25, cut: 7.2 };
const edge = { x: 44.2, z: 54, cut: 24.22 };
const lightY = 22.16;

function westphaliaBank(sx: number, sz: number): Point {
  return [sx * (opening.x - .32), lightY, sz * 11.4];
}

/** Keep the registered lawn, lower tread plan and its two short end
 * galleries. Clear the deep upper tiers and original concertina assembly
 * before distributing the available seat shells across the new stands. */
export function dressGrassArena(root: THREE.Group, trim: VenueTrim, style: GrassArenaStyle, compact: boolean) {
  const london = style === 'club-grass';
  const hill = style === 'hill-grass';
  const eastbourne = style === 'eastbourne-grass';
  const paint = eastbourne ? 0x1f3b6c : hill ? 0x252829 : london ? blue : green;
  const seats = eastbourne ? [0x345785, 0x2a588e, 0x315b89, 0x255594]
    : hill ? [0xe1e1d8, 0xd4d5c9, 0xd3d6cd, 0x8c9871]
    : london ? [0x1b5db1, 0x1553ad, 0x194997, 0x1b6cbc] : [0x155140, 0x12553b, 0x183c36, 0x204d3d];
  root.traverse(mesh => {
    if (mesh.userData.role === 'venue-light') delete mesh.userData.role;
    if (!(mesh instanceof THREE.Mesh)) return;
    if (retired.test(mesh.name) || mesh.userData.arenaPart === 'roof') {
      mesh.visible = false;
      delete mesh.userData.arenaPart;
      return;
    }
    const mat = mesh.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) return;
    if (mesh instanceof THREE.InstancedMesh && mat.name.startsWith('Moulded garden green')) {
      retainLowerSeats(mesh, bowl.tiers[1].base);
      mat.color.setHex(seats[Number(mat.name.at(-1)) - 1] ?? paint);
    } else if (mesh.userData.arenaPart === 'perimeterWall' || mat.name === 'Forest green court padding') {
      mat.color.setHex(paint);
    } else if (mesh.userData.surfaceRole) {
      // Preserve the native mowing lanes under the local wear treatment.
      if (eastbourne) mat.color.setRGB(1.07, .99, .9);
      else if (hill) mat.color.setRGB(1.07, .78, .86);
      else if (london) mat.color.setRGB(1.12, 1.03, .93);
      else mat.color.setRGB(.97, 1.015, 1.04);
    } else if (mesh.name.startsWith('Tier_1_riser_faces')) mat.color.setHex(hill ? 0x43484b : london || eastbourne ? 0x234873 : 0x244b40);
    else if (mesh.name.startsWith('Tier_1_court-normal')) mat.color.setHex(0xc4c7bf);
    else if (mesh.name.startsWith('Oak_pavilion_')) mat.color.setHex(eastbourne ? 0x4f6282 : london ? 0x59616b : 0x354f46);
  });
  for (const sx of signs) for (const sz of signs) {
    const key = new THREE.Object3D();
    key.name = 'Court light bank';
    key.userData.role = 'venue-light';
    key.userData.intensity = eastbourne ? 9620 : hill ? 10200 : london ? 9150 : 3030;
    key.position.fromArray(eastbourne ? parkLights.bank(sx, sz) : hill ? hillBank(sx, sz) : london ? clubBank(sx, sz) : westphaliaBank(sx, sz));
    root.add(key);
  }
  // Replace the long balcony and close the two exposed parapet seams.
  ring(bowl, 'grass-center-court', 8.91, ([x, z], [u, v]) => {
    trim.beam([x, 5.02, z], [u, 5.02, v], .19, .69, paint);
    trim.beam([x, 5.41, z], [u, 5.41, v], .22, .075, london || hill || eastbourne ? silver : 0x567e66);
  });
  for (const s of signs) {
    const z = 21.94 * s;
    trim.block(0, 3.04, z, 12.84, .22, .33, paint);
    trim.block(0, 3.19, z, 12.84, .088, .38, london || hill || eastbourne ? silver : 0x54715e);
    trim.block(0, 3.78, z, 12.74, .07, .07, iron);
    for (let i = -5; i <= 5; i++) trim.block(i * 1.26, 3.47, z, .071, .61, .068, iron);
    if (!london && !hill && !eastbourne) for (let i = -4; i <= 4; i++) {
      const x = i * 1.42;
      trim.block(x, 3.26, z - s * .16, .87, .17, .24, green);
      for (let n = -2; n <= 2; n++) {
        trim.block(x + n * .17, 3.39 + .052 * Math.cos(n + i), z - s * .22, .19, .124, .17,
          (n + i) % 3 ? ivory : 0xc5c470);
      }
    }
  }
  if (eastbourne) eastbourneGallery(trim, compact);
  else if (hill) hillClub(trim, compact);
  else if (london) club(trim, compact);
  else westphalia(trim, compact);
  return { ...bowl, tiers: bowl.tiers.slice(0, 1) };
}

function westphalia(trim: VenueTrim, compact: boolean) {
  const profile = standsProfile['westphalia-grass'];
  const rear = profile.inset + profile.tread * profile.rows;
  trim.block(0, -.69, 0, 283, .76, 298, 0x4c764b);
  trim.block(0, -.41, 0, 123, .44, 141, 0xaead9e);
  for (const frame of galleryFrames('westphalia-grass')) {
    const { at, span, end } = frame;
    const strip = galleryBand(trim, frame);
    strip(6.74, 1.33, .52, 4.28, glass);
    strip(5.23, .35, .15, .73, 0x173b30);
    strip(5.65, .35, .21, .06, white);
    strip(8.37, .49, 2.34, .36, silver);
    strip(8.81, -.73, .26, 1.57, green);
    strip(9.64, -.73, .28, .12, 0x4f6856);
    const n = Math.round(span / (compact ? 4.6 : 3.18));
    for (let i = 0; i < n; i++) {
      const u = span * (i / n - .5);
      trim.beam(at(u, 4.63, .37), at(u, 8.41, .37), .14, .17, silver);
      trim.beam(at(u + .14, 7.98, .15), at(u + 2.41, 7.98, .15), .18, .075, ivory);
      if (!compact) trim.beam(at(u + .35, 5.13, .84), at(u + 2.25, 5.13, .84), .41, .71, green);
    }
    const w = galleryEdge(span, rear);
    strip(9.95, rear + .36, .46, 20.4, 0x1b393a);
    strip(21.11, rear + .15, .31, 1.66, green);
    strip(22.11, rear + .17, .68, .46, white);
    for (const h of [4.26, 8.88, 15.1, 20.47]) strip(h, rear + .76, .53, .34, 0x728282);
    for (let i = 0; i < n; i++) {
      const u = w * (2 * i / n - 1);
      trim.beam(at(u, -.18, rear + .64), at(u, 22.12, rear + .64), .54, .56, silver);
      trim.beam(at(u, 16.2, rear + .62), at(u, 22.76, rear + 2.2), .27, .3, white);
    }
    if (end) {
      // Nest the screen between the last seated row and the sloping soffit.
      trim.beam(at(-3.01, 22.18, rear - .39), at(3.01, 22.18, rear - .39), .59, 2.65, 0x1a302f, true);
      for (const s of signs) trim.beam(at(2.12 * s, 20.89, rear), at(2.12 * s, 23.49, rear), .29, .34, silver);
    }
  }
}

// Interpolate from the clipped inner aperture out to each of eight
// fixed outer chords. Each panel sags independently between the ribs.
function roofEdge(i: number, outer: boolean, h: number): Point {
  const { x, z, cut } = outer ? edge : opening;
  const k = i % 8 < 4 ? 1 : -1;
  switch (i % 4) {
    case 0: return [x * k, h, (cut - z) * k];
    case 1: return [x * k, h, (z - cut) * k];
    case 2: return [(x - cut) * k, h, z * k];
    default: return [(cut - x) * k, h, z * k];
  }
}

export function westphaliaRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (let face = 0; face < 8; face++) {
    const a = roofEdge(face, true, 22.75), b = roofEdge(face + 1, true, 22.75);
    const c = roofEdge(face, false, 25.41), d = roofEdge(face + 1, false, 25.41);
    // One end has two wider fabric bays.
    const n = [5, 2, 3, 2, 5, 2, 2, 2][face];
    const point = (t: number, u: number, lift = 0): Point => {
      const y = 22.75 + 2.66 * u + 2.57 * Math.sin(Math.PI * u);
      return [(1 - u) * ((1 - t) * a[0] + t * b[0]) + u * ((1 - t) * c[0] + t * d[0]),
        y + lift, (1 - u) * ((1 - t) * a[2] + t * b[2]) + u * ((1 - t) * c[2] + t * d[2])];
    };
    roof.beam(a, b, .68, .77, white);
    roof.beam(c, d, .73, .93, white);
    roof.beam(point(0, 1, -1.51), point(1, 1, -1.51), .33, .37, silver);
    const steps = compact ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const t = i / n, v = (i + 1) / n, mid = (t + v) / 2;
      roof.beam(point(t, 1, -1.51), point(mid, 1), .18, .19, silver);
      roof.beam(point(mid, 1), point(v, 1, -1.51), .18, .19, silver);
      for (let j = 0; j < steps; j++) {
        const u = j / steps, w = (j + 1) / steps;
        const lo = point(mid, u, .1 - .58 * Math.sin(Math.PI * u));
        const hi = point(mid, w, .1 - .58 * Math.sin(Math.PI * w));
        const skin = i % 2 ? 0xdeddd2 : 0xebe7dd;
        roof.sheet(point(t, u, .11), lo, hi, point(t, w, .11), skin, 0xd2d3ca);
        roof.sheet(lo, point(v, u, .11), point(v, w, .11), hi, 0xd2d3ca, skin);
        roof.beam(point(t, u), point(t, w), .19, .38, iron);
      }
      roof.beam(point(t, 0), point(t, 1, -1.44), .094, .088, silver);
    }
  }
  // A pair of deep, silver bowstrings suspends the fixed roofing.
  for (const k of signs) {
    const at = (t: number, h: number): Point => [43.4 * t, 22.93 + 12.1 * (1 - t * t) + h, k * 26];
    const count = compact ? 12 : 22;
    for (let i = 0; i < count; i++) {
      const a = 2 * i / count - 1, b = a + 2 / count, c = (a + b) / 2;
      roof.beam(at(a, 0), at(b, 0), .47, .49, white);
      roof.beam(at(a, 2.71), at(b, 2.71), .43, .45, white);
      roof.beam(at(a, 0), at(c, 2.71), .22, .24, white);
      roof.beam(at(c, 2.71), at(b, 0), .22, .24, white);
      roof.beam(at(a, 0), [43.4 * a, 24.28, k * 25], .093, .098, silver);
    }
    // Retractable leaves are bunched at either end, above the lights.
    for (let j = 0; j < 5; j++) {
      const z = (25.14 + j * 1.07) * k;
      roof.block(0, 25.83, z, 21, .18, .18, silver);
      roof.sheet([-10.4, 25.86, z], [10.4, 25.86, z], [10.4, 26.63, z + k * .55],
        [-10.4, 26.63, z + k * .55], ivory, white);
      roof.sheet([-10.4, 26.63, z + k * .55], [10.4, 26.63, z + k * .55],
        [10.4, 25.86, z + k * 1.07], [-10.4, 25.86, z + k * 1.07], white, ivory);
    }
    for (const z of [0, 11.4, -11.4]) {
      const rack = (u: number, y: number, d: number): Point => [k * (opening.x - .32 + d), y, z + k * u];
      floodRack(roof, panel, rack, lightY, 6.96, compact ? 6 : 9, 2);
      for (const t of [-2.9, 2.9]) roof.beam(rack(t, lightY, .32), rack(t, 24, .32), .14, .13, iron);
    }
    const rack = (u: number, y: number, d: number): Point => [-k * u, y, k * (opening.z + d - .34)];
    floodRack(roof, panel, rack, 22.57, 13.01, compact ? 8 : 13);
    for (const x of [-5, 0, 5]) roof.beam(rack(x, 22.57, .25), rack(x, 24.09, .25), .17, .18, iron);
  }
}
