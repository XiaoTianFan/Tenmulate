import * as THREE from 'three';
import type { ArenaStyle, AudienceOccupancy, VenueId } from '../../domain/environment';
import { bayVault, lagoonShade, queensShade, roofOpenings, stadiumCovers } from './venueSections';

export type SeatPlacement = readonly [number, number, number, number];
export const seatCoordinateLimit = 150;
const sector = 2 * Math.PI * lagoonShade.sideSections / lagoonShade.sections;
const sectorSine = Math.sin(sector), sectorCosine = Math.cos(sector);

// Angular obstruction of the sky towards the nearest soffit. Evaluate
// at seated head height once, including the offset clay roof opening.
function cover(venue: VenueId, x: number, y: number, z: number, style?: ArenaStyle) {
  // Open bleachers have no overhanging canopy. Only the two low gallery
  // rows below the balcony see sustained shade from their own stand.
  if (style === 'maple-arena' || style === 'park-arena') return y > 14 && y < 14.3 ? .71 : 0;
  if (style === 'madrid-ring' || style === 'valencia-ring') {
    // The circular eaves cover both gallery levels but leave the
    // temporary lower bleachers in direct sun.
    return y > 13 ? .69 : .22 * THREE.MathUtils.smoothstep(Math.hypot(x, z), 40, 47);
  }
  if (style === 'seville-04' || style === 'seville-11') {
    const roof = stadiumCovers[style];
    const inset = Math.min(roof.x - Math.abs(x), roof.z - Math.abs(z));
    return THREE.MathUtils.lerp(roof.extension ? .29 : 0, .5, THREE.MathUtils.smoothstep(inset, -7, 7));
  }
  if (style === 'queens-grandstand') {
    const u = (x - queensShade.centre) / queensShade.x, v = z / queensShade.z;
    if (Math.abs(Math.atan2(v, u)) < queensShade.opening) return 0;
    return .61 * THREE.MathUtils.smoothstep(Math.hypot(u, v), .94, 1.17);
  }
  if (style === 'sydney-open') {
    const radial = Math.hypot(x / 35.16, z / 44.16);
    return .64 * THREE.MathUtils.smoothstep(radial, .89, 1.13);
  }
  if (style === 'buenos-aires-clay' || style === 'estoril-clay' || style === 'los-angeles-hard'
    || style === 'eastbourne-grass') return 0;
  if (style === 'dune-arena' || style === 'pacific-arena' || style === 'capital-hard'
    || style === 'hill-clay' || style === 'riviera-clay'
    || style === 'classic-clay' || style === 'houston-hard' || style === 'benidorm-clay'
    || style === 'adriatic-clay' || style === 'bavarian-clay' || style === 'pacific-bowl'
    || style === 'metropolitan-open' || style === 'club-grass' || style === 'hill-grass') return 0;
  if (style === 'lagoon-arena') {
    // The strip of white shade covers one 105° sector of the round bowl.
    const inset = Math.min(Math.hypot(x, z) - lagoonShade.lip, sectorSine * z - sectorCosine * Math.abs(x));
    return .55 * THREE.MathUtils.smoothstep(inset, -6, 8);
  }
  if (style === 'bay-stadium' || style === 'bay-blue') {
    // The two vaults park along the sidelines, with sky at both ends.
    const { eave, rise, truss, halfDepth, edge } = bayVault;
    const beam = eave + rise * (1 - (z / halfDepth) ** 2) - truss;
    return .57 * THREE.MathUtils.smoothstep((Math.abs(x) - edge) / (beam - y - 1.08), -.35, 1.45);
  }
  const opening = roofOpenings[style === 'diamond-stadium' || style === 'metropolitan-hard'
    || style === 'lotus-stadium' || style === 'melbourne-green'
    || style === 'westphalia-grass' ? style : venue];
  if (!opening) return 0;
  const [width, depth, centre, height] = opening;
  const overhang = Math.max(Math.abs(x) - width * .5, Math.abs(z - centre) - depth * .5);
  const slope = overhang / Math.max(.8, height - y - 1.08);
  // The hard bowl already has a fully opaque roof and less sky fill.
  const strength = venue === 'hard-open-arena' || style === 'westphalia-grass' ? .57 : 1;
  return strength * THREE.MathUtils.smoothstep(slope, -.35, 1.45);
}

export const seatHash = (index: number): number => {
  let x = (index + 1031) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) >>> 0;
};

/** Most neighbouring tickets in the authored rows are consecutive. Give pairs
 * some preference at half attendance, keeping the exact count and subset. */
export function occupiedSeatIndices(count: number, occupancy: AudienceOccupancy): number[] {
  if (occupancy === 'empty') return [];
  const indices = Array.from({ length: count }, (_, i) => i);
  if (occupancy === 'full') return indices;
  const rank = indices.map(i => seatHash(i) + 1.25 * seatHash((i >> 1) + 0x10000));
  return indices.sort((a, b) => rank[a]! - rank[b]!).slice(0, Math.floor(count / 2));
}

const seated = [0, 1, 2, 4, 6, 7, 8, 9, 11, 12, 13, 14];
const waving = [3, 5, 10, 15];
const raisedHands = waving.reduce((mask, pose) => mask | (1 << pose), 0);

/** Assign before applying occupancy so switching attendance or detail level
 * preserves every guest. A small spatial neighbourhood also covers adjacent
 * rows and corners where the export changes numbering direction. */
export function spectatorPoses(seats: readonly SeatPlacement[]): Uint8Array {
  const poses = new Uint8Array(seats.length);
  // One-based linked lists in a 1.5 m grid. Validated coordinates are
  // bounded to ±150 m, with at most 20,000 seats in the registration.
  const radius = 1.5;
  const origin = Math.ceil(seatCoordinateLimit / radius) + 1;
  const stride = 2 * origin + 1;
  const heads = new Uint16Array(stride * stride);
  const next = new Uint16Array(seats.length);
  for (let i = 0; i < seats.length; i++) {
    const [x, , z] = seats[i]!;
    const key = origin + Math.floor(x / radius) + stride * (origin + Math.floor(z / radius));
    let nearby = 0;
    let adjacent = 0;
    for (let row = -stride; row <= stride; row += stride) {
      for (let col = -1; col <= 1; col++) {
        for (let j = heads[key + row + col]! - 1; j >= 0; j = next[j]! - 1) {
          const p = seats[j]!;
          const d2 = (p[0] - x) ** 2 + (p[2] - z) ** 2;
          if (d2 < radius * radius) nearby |= 1 << poses[j]!;
          if (d2 < 1.21) adjacent |= 1 << poses[j]!;
        }
      }
    }
    const seed = seatHash(i + seats.length + 0x20000);
    const options = !(nearby & raisedHands) && seed % 23 === 0 ? waving : seated;
    const avoid = (nearby | raisedHands) === 0xffff ? adjacent : nearby;
    let j = seed % options.length;
    for (let k = 1; k < options.length && (avoid & (1 << options[j]!)); k++) j = (j + 1) % options.length;
    poses[i] = options[j]!;
    next[i] = heads[key]!;
    heads[key] = i + 1;
  }
  return poses;
}

// Optical centre, crown and sole in each 256 px cell, measured separately on
// each side of the original atlas. Some figures cross the nominal cell border.
// A shared crop width covers both silhouettes. The last value is the shirt's
// reference colour for preserving fabric detail.
const frames = ([
  [146, 24, 261, 134, 20, 256, 104, 0x2f3a49],
  [128, 32, 260, 122, 31, 256, 86, 0xeee6d9],
  [119, 25, 261, 119, 25, 256, 106, 0xad4d3d],
  [103, 30, 261, 101, 31, 257, 138, 0x446572],
  [144, 18, 248, 132, 20, 249, 96, 0x706a4a],
  [124, 17, 247, 117, 20, 249, 174, 0xdb9925],
  [116, 20, 248, 112, 22, 249, 92, 0x557487],
  [97, 16, 249, 100, 18, 250, 112, 0xe9e3d7],
  [135, 9, 237, 131, 10, 238, 92, 0xab4942],
  [120, 6, 237, 117, 6, 238, 108, 0x395f60],
  [115, 8, 237, 108, 13, 238, 160, 0x293645],
  [95, 7, 237, 103, 8, 238, 108, 0x212a35],
  [136, -6, 231, 132, -4, 234, 108, 0x2b384b],
  [117, -5, 231, 118, -1, 234, 92, 0xece1d5],
  [110, -8, 231, 112, -5, 235, 108, 0x706848],
  [89, -8, 231, 101, -4, 235, 144, 0xd5992d],
] as const).map(([x, head, foot, backX, backHead, backFoot, width, shirt], i) => {
  const left = (i % 4) * 256;
  const top = 1024 - Math.floor(i / 4) * 256;
  const cloth = new THREE.Color(shirt);
  return {
    atlas: [left + x, top - foot - 2, left + backX, top - backFoot - 2],
    height: foot - head + 4, backHeight: backFoot - backHead + 4,
    width, cloth,
    inverse: [1 / cloth.r, 1 / cloth.g, 1 / cloth.b],
  };
});

const palette = (colours: number[]) => colours.map(hex => new THREE.Color(hex));
const neutral = palette([0xf2f1ec, 0xd4d0c9, 0x8ba4b4, 0x233243, 0x33343b, 0xecdfcb, 0x7991a5, 0x425764, 0xb9a89c, 0xeee8d9]);
const summer = palette([0x2b73a4, 0xf4b640, 0x238e95, 0xf2fafc, 0xc94840, 0x4f78b5, 0xd97752, 0xa2c6de]);
const garden = palette([0x294d46, 0xfaf6ee, 0xcdaeb0, 0x687b58, 0x777698, 0xd4dcc0, 0x37627f, 0xe5e3ef]);
const terrace = palette([0xf5f6f5, 0x476889, 0xe3a284, 0xc5dfeb, 0xfffffb, 0xece8df,
  0x96b5c5, 0x182838, 0xe1c7ba, 0xf7f3ed, 0xde5f59, 0xf4f9fe]);
const warm = palette([0xc94f41, 0xde8e79, 0x864040, 0xd08252, 0x74414b, 0xe7af75, 0x9e5247, 0xe0a590]);

// Scale the palette to a compatible fabric value before limiting individual
// channels. This keeps both the selected hue and the original collar detail.
const value = (c: THREE.Color) => .2126 * c.r + .7152 * c.g + .0722 * c.b;
const tint = (base: number, target: number, limit: number) =>
  255 * THREE.MathUtils.clamp(target, base * .30, Math.min(1, base * limit));

/** The riser top is the placement origin. Keep shins in front of the 22 cm
 * seat pan and fold the lap back to the waist. Soft transverse normals give
 * directional light a rounded form, including at grazing court views. */
function seatedGeometry(distant: boolean): THREE.BufferGeometry {
  // Height, forward distance, transverse/upward normal and atlas height.
  // The upper decks in Performance retain just the crown-to-shoe slope.
  const profile = distant
    ? [[1.315, .092, 1.8, .26, 1], [-.006, .37, .8, -.2, 0]]
    : [[1.315, .06, 1.8, .26, 1], [.617, .15, 1.2, .12, .465],
      [.481, .325, 1.2, .40, .36], [-.006, .32, .8, -.2, 0]];
  const geometry = new THREE.PlaneGeometry(.62, 1, 1, profile.length - 1);
  const { position, normal, uv } = geometry.attributes;
  profile.forEach(([y, z, nx, ny, v], row) => {
    for (let side = 0; side < 2; side++) {
      const index = row * 2 + side;
      position.setY(index, y).setZ(index, z);
      normal.setXYZ(index, side ? nx : -nx, ny, 1);
      uv.setY(index, v);
    }
  });
  return geometry;
}

export function spectatorSection(venue: VenueId, material: THREE.Material, seats: readonly SeatPlacement[],
  poses: Uint8Array, indices: readonly number[], distant: boolean, arenaStyle?: ArenaStyle): THREE.InstancedMesh {
  const colours = venue === 'hard-open-arena' ? summer : venue === 'grass-center-court' ? garden : terrace;
  const pale = venue === 'clay-sunset-arena';
  const limit = pale ? 10 : 4.2;
  const geometry = seatedGeometry(distant);
  const mesh = new THREE.InstancedMesh(geometry, material, indices.length);
  // Store texel coordinates as integers across both delivery resolutions.
  // Width sign mirrors the paired views and posture sign opts into motion.
  const registration = new Uint16Array(indices.length * 4);
  const styles = new Int16Array(indices.length * 4);
  const fabric = new Float32Array(indices.length * 4);
  const dye = new Uint8Array(indices.length * 4);
  const shade = new Uint8Array(indices.length);
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const bounds = new THREE.Box3();
  const position = new THREE.Vector3();
  indices.forEach((id, i) => {
    const [x, y, z, yaw] = seats[id]!;
    shade[i] = 255 * cover(venue, x, y, z, arenaStyle);
    const rig = frames[poses[id]!]!;
    const h = seatHash(id + 0x30000);
    const style = seatHash(id + 0x40000);
    const width = .92 + (h & 31) * .004;
    const height = .938 + ((h >> 5) & 63) * .002;
    const turn = THREE.MathUtils.clamp((z * Math.sin(yaw) - x * Math.cos(yaw)) / Math.hypot(x, z, 1), -.55, .55);
    const legLength = .93 + ((h >>> 25) & 63) * .0022;
    matrix.makeRotationY(yaw + turn * .20 + (((h >> 11) & 31) - 15) * .006);
    matrix.scale(scale.set(width, height, legLength)).setPosition(x, y, z);
    mesh.setMatrixAt(i, matrix);
    bounds.expandByPoint(position.set(x, y, z));
    const { cloth } = rig;
    // Warm, saturated shirts have a narrow blue channel in the source.
    // Keep those dyes in gamut across both light and shadow.
    const colourway = cloth.r > cloth.g * 1.9 ? warm : (style & 3) < (pale ? 3 : 2) ? colours : neutral;
    const shirt = cloth.g > cloth.b * 6 ? cloth : colourway[(style >>> 2) % colourway.length]!;
    const exposure = ((pale ? 1.12 : 1.03) + ((style >>> 16) & 31) * .016)
      * (1 - (pale ? .04 : .20) * THREE.MathUtils.smoothstep(y, 5, 21));
    registration.set(rig.atlas, i * 4);
    const posture = h % 1001;
    styles.set([rig.height, rig.backHeight, h & 0x10000 ? rig.width : -rig.width, h % 5 ? -posture : posture], i * 4);
    fabric.set(rig.inverse, i * 4);
    fabric[i * 4 + 3] = (((h >>> 19) & 63) - 31) * .0012;
    const ratio = value(shirt) / value(cloth);
    const gain = THREE.MathUtils.clamp(ratio, .4, pale ? 7 : 2.95) / ratio;
    dye.set([tint(cloth.r, shirt.r * gain, limit), tint(cloth.g, shirt.g * gain, limit),
      tint(cloth.b, shirt.b * gain, limit), exposure * 127.5], i * 4);
  });
  geometry.setAttribute('audienceFrame', new THREE.InstancedBufferAttribute(registration, 4));
  geometry.setAttribute('audienceStyle', new THREE.InstancedBufferAttribute(styles, 4));
  geometry.setAttribute('audienceFabric', new THREE.InstancedBufferAttribute(fabric, 4));
  geometry.setAttribute('audienceDye', new THREE.InstancedBufferAttribute(dye, 4, true));
  geometry.setAttribute('audienceCover', new THREE.InstancedBufferAttribute(shade, 1, true));
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  // Include the longest raised arm, upper-body lean and the full shoe depth.
  bounds.min.addScalar(-.65);
  bounds.max.addScalar(.65);
  bounds.max.y += .80;
  mesh.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
  return mesh;
}
