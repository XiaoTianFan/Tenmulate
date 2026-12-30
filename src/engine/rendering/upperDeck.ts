import * as THREE from 'three';
import { arenaModel, isClayArenaStyle, isGrassArenaStyle, type ArenaStyle } from '../../domain/environment';
import { ring } from './bowlDetails';
import type { SeatPlacement } from './seatedSpectators';
import { retainLowerSeats } from './seatSectors';
import { ringTerraces, type RingStyle } from './iberianRings';
import { bowls } from './venueSections';
import { VenueTrim, type Point } from './venueTrim';

const bowl = bowls['hard-open-arena']!;
const signs = [-1, 1];
const steel = 0x838c96;
const white = 0xd3d5d5;
const upperWorks = /^(Tier_2_|Concourse_edge_|Concrete_entry_|Curved_external_|External_facade_|Hospitality_window_|Mid-tier_|Recessed_dark_|Upper_hospitality_)/;

export type StandStyle = keyof typeof standsProfile;
export type UpperDeck = Readonly<{ style: StandStyle | RingStyle; seats: readonly SeatPlacement[] }>;
export type Band = (trim: VenueTrim, depth: number, y: number, w: number, h: number, color: number) => void;

type SingleTier = 'adelaide-hard' | 'buenos-aires-clay' | 'estoril-clay'
  | 'oasis-arena' | 'riverbank-arena' | 'steppe-indoor' | 'nordic-indoor' | 'nordic-charcoal'
  | 'nis-indoor' | 'trier-indoor'
  | 'marseille-indoor' | 'metz-indoor' | 'cologne-indoor'
  | 'bluff-indoor' | 'bavarian-clay' | 'adriatic-clay' | 'hill-clay' | 'riviera-clay'
  | 'lake-indoor' | 'lake-clay' | 'neva-indoor' | 'milan-indoor';
export function usesLowerDeck(style?: ArenaStyle): style is StandStyle | SingleTier | RingStyle {
  return style === 'adelaide-hard' || style === 'buenos-aires-clay' || style === 'estoril-clay'
    || style === 'oasis-arena' || style === 'riverbank-arena' || style === 'steppe-indoor'
    || style === 'nis-indoor' || style === 'trier-indoor'
    || style === 'marseille-indoor' || style === 'metz-indoor' || style === 'cologne-indoor'
    || style === 'nordic-indoor' || style === 'nordic-charcoal' || style === 'bluff-indoor'
    || style === 'lake-indoor' || style === 'lake-clay' || style === 'neva-indoor' || style === 'milan-indoor'
    || style === 'hill-clay' || style === 'riviera-clay'
    || style === 'bavarian-clay' || style === 'adriatic-clay' || hasUpperDeck(style);
}

export function hasUpperDeck(style?: ArenaStyle): style is StandStyle | RingStyle {
  return style === 'madrid-ring' || style === 'valencia-ring'
    || style !== undefined && Object.hasOwn(standsProfile, style);
}

/** Strip the shared high bowl before compact seat supports or quality
 * sectors are prepared. Retain the entire lower promenade and slab. */
export function lowerDeck(root: THREE.Group) {
  root.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    if (mesh instanceof THREE.InstancedMesh && /Moulded polypropylene/.test(mesh.material.name)) {
      retainLowerSeats(mesh, bowl.tiers[1].base);
    } else if (upperWorks.test(mesh.name)) {
      mesh.visible = false;
      delete mesh.userData.arenaPart;
    }
  });
  return { ...bowl, tiers: bowl.tiers.slice(0, 1) };
}

export type StandFrame = {
  at: (t: number, y: number, d?: number) => Point;
  yaw: number;
  span: number;
  bays: number;
  count: number;
  side: boolean;
  end: boolean;
  splayed?: boolean;
};

/** Horizontal coordinate read from the court, height and outward setback.
 * The same local axes locate the displays, their mounts and lens arrays. */
export function cornerFrame(sx: number, sz: number, x: number, z: number, normalX = Math.SQRT1_2) {
  const nx = sx * normalX, nz = sz * Math.sqrt(1 - normalX * normalX);
  return (u: number, h: number, d = 0): Point =>
    [sx * x - nz * u + nx * d, h, sz * z + nx * u + nz * d];
}

export function cornerBoard(style: 'maple-arena' | 'park-arena' | 'dune-arena', s: number) {
  if (style === 'maple-arena') {
    return { at: cornerFrame(s, s, 17.74, 50.77, .38), width: 6.25, y: 22.92 };
  }
  if (style === 'park-arena') {
    return { at: cornerFrame(s, s, 24.09, 39.25), width: 8.33, y: 20.11 };
  }
  return { at: cornerFrame(s, s, 22.68, 31.68), width: 7.84, y: 15.02 };
}

function standFrame(x: number, z: number, nx: number, nz: number,
  span: number, bays: number, count: number): StandFrame {
  return {
    at: (t, y, d = 0) => [x + nz * t + nx * d, y, z - nx * t + nz * d],
    yaw: Math.atan2(-nx, -nz), span, bays, count, side: !nz, end: !nx,
  };
}

// Octagonal outer wall, with the same side and end tangents as the
// spectator stands. Galleries and stairs fill the intervening corners.
export function galleryFrames(style: StandStyle) {
  const { x, z, cut } = standsProfile[style];
  const frames: StandFrame[] = [];
  for (const s of signs) {
    frames.push(standFrame(x * s, 0, s, 0, 2 * (z - cut), 0, 0));
    frames.push(standFrame(0, z * s, 0, s, 2 * (x - cut), 0, 0));
    for (const k of signs) frames.push(standFrame((x - cut / 2) * s, (z - cut / 2) * k,
      s * Math.SQRT1_2, k * Math.SQRT1_2, cut * Math.SQRT2, 0, 0));
  }
  return frames;
}

/** Extend the rounded promenade out to a rectangular deck with clipped
 * corners. Project the outer edge along each radius so no seams open up
 * between curved seating and the straight upper stands. */
function promenade(trim: VenueTrim, style: StandStyle) {
  const profile = standsProfile[style];
  const x = profile.x + 5, z = profile.z + 5, cut = profile.cut + (style === 'park-arena' ? 1.5 : 1.6);
  const venue = arenaModel(style);
  const master = bowls[venue]!;
  const lawn = isGrassArenaStyle(style);
  const h = lawn ? 4.7 : isClayArenaStyle(style) ? 11.46 : 11.84;
  const project = (u: number, v: number, y: number): Point => {
    const scale = Math.max(Math.abs(u) / x, Math.abs(v) / z, (Math.abs(u) + Math.abs(v)) / (x + z - cut));
    return [u / scale, y, v / scale];
  };
  ring(master, venue, master.tiers[0].rows * master.depth, ([a, b], [c, d]) => {
    const u = project(a, b, h), v = project(c, d, h);
    trim.sheet([a, h, b], u, v, [c, h, d], 0xaba8a0, steel);
    trim.sheet(u, v, project(c, d, h - .4), project(a, b, h - .4), 0xa9b0b1, 0xa9b0b1);
  });
  for (const { at, span } of galleryFrames(style)) {
    const w = span / 2 + 1.32;
    if (lawn) {
      trim.beam(at(-w, 2.07, 3.01), at(w, 2.07, 3.01), .40, 4.53, profile.fascia, true);
      trim.beam(at(-w, 4.09, 3.15), at(w, 4.09, 3.15), .52, .21, white);
      continue;
    }
    trim.beam(at(-w, 5.69, 3.01), at(w, 5.69, 3.01), .34, 11.75, 0x344957, true);
    for (const y of [.78, 6.33, 11.42]) trim.beam(at(-w, y, 3.15), at(w, y, 3.15), .51, .4, white);
    for (let i = 0; i < 7; i++) {
      const t = w * (2 * i / 7 - 1);
      trim.beam(at(t, -.2, 3.29), at(t, 11.56, 3.29), .38, .39, white);
    }
  }
}

export function stands(style: StandStyle): StandFrame[] {
  // On the newer courts the stair stringers meet at the actual corners
  // of the gallery. The London pavilion takes the place of the west tier.
  const bays = style === 'metropolitan-open' || style === 'metropolitan-hard' || style === 'valley-indoor'
    || style === 'exhibition-black' || style === 'sofia-indoor' || style === 'malaga-indoor'
    || style === 'belgrade-indoor' || style === 'birmingham-indoor' || style === 'glasgow-indoor'
    ? [[3, 21], [2, 20], [2, 17]]
    : style === 'classic-clay' || style === 'benidorm-clay' ? [[4, 22], [3, 18], [1, 24]]
    : style === 'seville-04' || style === 'seville-11' ? [[4, 21], [3, 21], [1, 18]]
    : style === 'antwerp-indoor' ? [[4, 17], [2, 15], [1, 21]]
    : style === 'queens-grandstand' ? [[5, 15], [0, 0], [2, 18]]
    : style === 'los-angeles-hard' ? [[5, 16], [0, 0], [0, 0]]
    : style === 'eastbourne-grass' ? [[5, 15], [3, 14], [0, 0]]
    : style === 'houston-hard' ? [[4, 17], [3, 14], [2, 15]]
    : (style === 'capital-hard' || style === 'bay-stadium' || style === 'bay-blue' || style === 'arch-indoor'
      || style === 'pavilion-indoor')
      ? [[4, 18], [3, 15], [2, 18]]
    : style === 'lagoon-arena' || style === 'lotus-stadium' ? [[4, 16], [2, 20], [2, 20]]
    : style === 'iberian-indoor' || style === 'pacific-bowl' ? [[5, 17], [4, 13], [2, 14]]
    : style === 'westphalia-grass' ? [[4, 17], [2, 18], [1, 22]]
    : style === 'hill-grass' ? [[5, 16], [2, 21], [1, 16]]
    : style === 'club-grass' ? [[5, 15], [3, 15], [1, 16]] : undefined;
  if (bays) {
    return galleryFrames(style)
      .filter(({ end }) => style !== 'seville-04' && style !== 'seville-11' || end)
      .filter(({ side }) => style !== 'antwerp-indoor' || side)
      .filter(({ at }) => style !== 'queens-grandstand' || at(0, 0)[0] < 0)
      .filter(({ at, side }) => style !== 'los-angeles-hard' || side && at(0, 0)[0] > 0)
      .filter(({ at, side, end }) => style !== 'eastbourne-grass' || end || side && at(0, 0)[0] > 0)
      .filter(({ at, side, end }) => style !== 'club-grass' || end || side && at(0, 0)[0] > 0)
      .filter(({ at, side, end }) => style !== 'hill-grass' || side || end && at(0, 0)[2] < 0)
      .filter(({ at, side }) => style !== 'pavilion-indoor' || !side || at(0, 0)[0] < 0)
      .map(frame => {
        const [sections, count] = bays[frame.side ? 0 : frame.end ? 1 : 2];
        return { ...frame, span: frame.span - 1.24, bays: sections, count, splayed: true };
      });
  }
  const frames: StandFrame[] = [];
  for (const s of signs) {
    if (style === 'maple-arena') {
      frames.push(standFrame(36 * s, 0, s, 0, 46, 4, 18), standFrame(0, 45 * s, 0, s, 28, 2, 22));
      for (const k of signs) frames.push(standFrame(25.8 * s, 34.8 * k, s * Math.SQRT1_2, k * Math.SQRT1_2, 23, 2, 18));
    } else if (style === 'park-arena') {
      frames.push(standFrame(35 * s, 0, s, 0, 57, 5, 18), standFrame(0, 44 * s, 0, s, 39, 4, 15));
    } else if (style === 'garden-clay' || style === 'vienna-indoor' || style === 'rotterdam-indoor') {
      // Sideline stands only. The ends carry the club terrace or stage sets.
      const { x, z, cut } = standsProfile[style];
      frames.push(standFrame(x * s, 0, s, 0, 2 * (z - cut), 6, style === 'rotterdam-indoor' ? 17 : 15));
    } else if (style === 'pacific-arena') {
      frames.push(standFrame(35 * s, 0, s, 0, 51, 5, 16), standFrame(0, 44 * s, 0, s, 33, 3, 17));
      for (const k of signs) frames.push(standFrame(26 * s, 35 * k, s * Math.SQRT1_2, k * Math.SQRT1_2, 23, 2, 18));
    } else {
      frames.push(standFrame(35 * s, 0, s, 0, 33, 3, 16), standFrame(0, 44 * s, 0, s, 26, 2, 20));
    }
  }
  return frames;
}

// A single definition drives tread geometry, the seat transforms and
// spectator positions. Do not index the new stands into the old seat map.
const metropolitan = { x: 36, z: 45, cut: 22.5, rows: 20, base: 19.85, rise: .64, tread: .82, inset: 2.16, fascia: 0x1a365d, deck: 0xb3b7bd };
const bay = { x: 35, z: 44, cut: 18, rows: 13, base: 14.23, rise: .57, tread: .83, inset: 1.4, fascia: 0x586576, deck: 0xb5b9b9 };
const temporaryEnds = { x: 33.4, z: 44.4, cut: 13.5, rows: 18, base: 14.42, rise: .55, tread: .8, inset: .86, fascia: 0x264b38, deck: 0x777e77 };
export const standsProfile = {
  'benidorm-clay': { x: 34.6, z: 45.05, cut: 14.1, rows: 19, base: 14.03, rise: .55, tread: .79, inset: .94, fascia: 0x124635, deck: 0x929391 },
  'belgrade-indoor': { x: 34.6, z: 44.15, cut: 19.2, rows: 19, base: 15.73, rise: .58, tread: .78, inset: .77, fascia: 0x97323a, deck: 0x807e7a },
  'glasgow-indoor': { x: 34.6, z: 43.4, cut: 19.5, rows: 9, base: 14.47, rise: .51, tread: .82, inset: 1.05, fascia: 0x132b52, deck: 0x586474 },
  'birmingham-indoor': { x: 35.15, z: 44.8, cut: 21, rows: 17, base: 16.2, rise: .6, tread: .8, inset: .85, fascia: 0x55453e, deck: 0x9c8f81 },
  'seville-04': temporaryEnds,
  'seville-11': { ...temporaryEnds, rows: 15, fascia: 0x165442 },
  'antwerp-indoor': { x: 34.6, z: 43.6, cut: 19.1, rows: 6, base: 14.02, rise: .58, tread: .81, inset: .81, fascia: 0x1c3156, deck: 0x464f60 },
  'sofia-indoor': { x: 34.4, z: 44, cut: 19.2, rows: 17, base: 15.46, rise: .585, tread: .785, inset: .93, fascia: 0x20344f, deck: 0x757d86 },
  'malaga-indoor': { x: 35.8, z: 45, cut: 22, rows: 13, base: 17.64, rise: .64, tread: .82, inset: 1.3, fascia: 0x0a3f38, deck: 0x56656c },
  'classic-clay': { x: 33.4, z: 44.4, cut: 12.5, rows: 18, base: 14.51, rise: .575, tread: .82, inset: 1.03, fascia: 0x4b7067, deck: 0xb2afa5 },
  'queens-grandstand': { x: 34, z: 43, cut: 18, rows: 12, base: 13.65, rise: .52, tread: .78, inset: .84, fascia: 0x1c355c, deck: 0xb4bac3 },
  'los-angeles-hard': { x: 34, z: 43, cut: 17, rows: 11, base: 13.86, rise: .49, tread: .81, inset: .82, fascia: 0x244a79, deck: 0xb5b3a9 },
  'eastbourne-grass': { x: 22.7, z: 32.5, cut: 8.3, rows: 12, base: 6.69, rise: .48, tread: .77, inset: .73, fascia: 0x224775, deck: 0xadb6ba },
  'houston-hard': { x: 35, z: 44, cut: 17.2, rows: 9, base: 14.3, rise: .5, tread: .81, inset: .67, fascia: 0x153e34, deck: 0x828b84 },
  'maple-arena': { x: 36, z: 45, cut: 20.4, rows: 18, base: 17.78, rise: .52, tread: .81, inset: 2.1, fascia: 0x20304b, deck: 0x9cabb8 },
  'park-arena': { x: 35, z: 44, cut: 15.5, rows: 16, base: 16.91, rise: .49, tread: .84, inset: 1.7, fascia: 0x202744, deck: 0xbfb8ae },
  'dune-arena': { x: 35, z: 44, cut: 21, rows: 11, base: 15.34, rise: .58, tread: .82, inset: .62, fascia: 0x172f74, deck: 0xe0d7c4 },
  'vienna-indoor': { x: 35, z: 44, cut: 14, rows: 16, base: 15.7, rise: .58, tread: .84, inset: .66, fascia: 0x133072, deck: 0x263e65 },
  'rotterdam-indoor': { x: 35, z: 44, cut: 11, rows: 19, base: 16.35, rise: .55, tread: .81, inset: 1.42, fascia: 0x0d3337, deck: 0x232d31 },
  'pacific-arena': { x: 35, z: 44, cut: 18, rows: 14, base: 14.42, rise: .57, tread: .82, inset: .63, fascia: 0x1846a2, deck: 0xe1d2bd },
  'garden-clay': { x: 33.2, z: 44.2, cut: 14.2, rows: 11, base: 14.26, rise: .51, tread: .82, inset: .64, fascia: 0x1a3152, deck: 0xb7bdc1 },
  'metropolitan-hard': metropolitan,
  'metropolitan-open': metropolitan,
  'capital-hard': { x: 35, z: 44, cut: 18, rows: 10, base: 15.27, rise: .54, tread: .83, inset: .8, fascia: 0x195385, deck: 0xb2b8b0 },
  'iberian-indoor': { x: 35, z: 44, cut: 14, rows: 14, base: 14.68, rise: .57, tread: .81, inset: .89, fascia: 0x303142, deck: 0x55535f },
  'westphalia-grass': { x: 23, z: 32.8, cut: 9, rows: 22, base: 9.18, rise: .49, tread: .78, inset: 1.42, fascia: 0x123e36, deck: 0x8d998d },
  'club-grass': { x: 23, z: 32.8, cut: 9, rows: 21, base: 7.28, rise: .53, tread: .78, inset: .94, fascia: 0x123e70, deck: 0x8792a5 },
  'hill-grass': { x: 23, z: 32.8, cut: 9, rows: 18, base: 7.55, rise: .54, tread: .78, inset: .8, fascia: 0x333837, deck: 0xb0b9ba },
  'lagoon-arena': { x: 35, z: 44, cut: 20.5, rows: 13, base: 14.15, rise: .54, tread: .8, inset: .78, fascia: 0x50636c, deck: 0xbab9af },
  'bay-stadium': bay,
  'bay-blue': bay,
  'lotus-stadium': { x: 35, z: 44, cut: 20.5, rows: 14, base: 14.65, rise: .58, tread: .8, inset: .72, fascia: 0x627181, deck: 0xc0c4c4 },
  'arch-indoor': { x: 36, z: 45, cut: 17, rows: 18, base: 19.85, rise: .59, tread: .82, inset: 2.31, fascia: 0x152041, deck: 0x243252 },
  'pavilion-indoor': { x: 35, z: 44, cut: 18, rows: 16, base: 15.9, rise: .57, tread: .82, inset: 1.5, fascia: 0x593225, deck: 0x655646 },
  'valley-indoor': { x: 36, z: 45, cut: 22.5, rows: 18, base: 18.8, rise: .62, tread: .82, inset: 2.05, fascia: 0x234454, deck: 0x738286 },
  'exhibition-black': { x: 36, z: 45, cut: 22.5, rows: 19, base: 19.6, rise: .62, tread: .82, inset: 2.05, fascia: 0x171824, deck: 0x434652 },
  'pacific-bowl': { x: 35, z: 44, cut: 14, rows: 16, base: 16.7, rise: .59, tread: .82, inset: 1.35, fascia: 0x203a6d, deck: 0xc1c1ba },
};

function terrace(batch: VenueTrim, frame: StandFrame, style: StandStyle, compact: boolean, seats: SeatPlacement[]) {
  const { rows, base, rise, tread, inset, fascia, deck } = standsProfile[style];
  const { at, span, count, bays, yaw } = frame;
  const bay = span / bays, w = span / 2;
  const edge = style === 'park-arena' ? 0xad532f : steel;
  const rear = inset + rows * tread;
  const last = base + (rows - 1) * rise;
  const maple = style === 'maple-arena';
  const lawn = isGrassArenaStyle(style);
  const level = lawn ? 4.44 : 11.58;
  const place = (h: number, d: number) => {
    for (let section = 0; section < bays; section++) {
      const centre = -w + bay * (section + .5);
      for (let j = 0; j < count; j++) {
        const t = centre + (bay - 1.49) * ((j + .5) / count - .5);
        const [x, , z] = at(t, h, d);
        seats.push([x, h, z, yaw]);
      }
    }
  };
  if (maple || style === 'park-arena') {
    // Two rows sit inside the shaded suite balcony in front of the glazing.
    for (let i = 0; i < 2; i++) {
      const y = 14.02 + i * .21, d = -.84 + i * .89;
      batch.beam(at(-w, y - .13, d), at(w, y - .13, d), .91, .26, deck, true);
      batch.beam(at(-w, y + .2, d), at(w, y + .2, d), .21, .44, steel);
      place(y, d);
    }
  }
  if (style === 'metropolitan-hard' || style === 'metropolitan-open') {
    // Two levels of front-row boxes below the upper promenade. Register
    // individual seats here so the gallery can wrap the same sight lines.
    for (const [y, d] of [[14.06, 0], [16.88, 1.16]]) {
      batch.beam(at(-w, y - .13, d), at(w, y - .13, d), .94, .26, deck, true);
      batch.beam(at(-w, y + .20, d), at(w, y + .20, d), .21, .44, steel);
      place(y, d);
    }
  }
  for (let i = 0; i < rows; i++) {
    const h = base + rise * i, d = inset + i * tread;
    const a = at(-w, h, d), b = at(w, h, d);
    batch.sheet(a, b, at(w, h, d + tread), at(-w, h, d + tread), deck, deck);
    batch.sheet(a, b, at(w, h - rise, d), at(-w, h - rise, d), steel, steel);
    // Rails support all shells, including the lightweight seat cards.
    for (let n = 0; n < bays; n++) {
      const t = -w + n * bay;
      batch.beam(at(t + .7, h + .215, d + .43), at(t + bay - .7, h + .215, d + .43), .17, .45, fascia);
    }
    place(h, d + .43);
    for (let n = 0; n <= bays; n++) {
      const t = -w + n * bay;
      const depth = d + tread * .74;
      batch.beam(at(t - .61, h + rise * .25, depth), at(t + .61, h + rise * .25, depth),
        tread * .52, rise * .5, white);
    }
  }
  for (let n = 0; n <= bays; n++) {
    const t = -w + n * bay;
    const rail = n === 0 || n === bays;
    const v = rail ? t : t + .54;
    batch.beam(at(v, base + .79, inset), at(v, last + 1.19, rear), .082, .089, edge, true);
    for (let i = 0; i < rows; i += compact ? 6 : 4) {
      const y = base + i * rise, d = inset + i * tread;
      batch.beam(at(v, y, d), at(v, y + .89, d), .068, .071, edge);
    }
    batch.beam(at(v, last, rear), at(v, last + 1.16, rear), .13, .14, steel);
    batch.beam(at(t, base - .51, inset), at(t, last - .28, rear), .31, .48, steel);
    batch.beam(at(t, -.23, rear), at(t, last - .34, rear), .36, .39, steel);
    batch.beam(at(t, level, 2.94), at(t, level, rear), .49, .55, steel);
    batch.beam(at(t, lawn ? 2.36 : 6.29, 2.94), at(t, level - .02, rear), .25, .23, steel);
    batch.beam(at(t, level + .27, rear), at(t, base - .52, inset + 3.67), .22, .21, steel);
  }
  // Exposed diagonal soffits between the front and rear supports.
  batch.sheet(at(-w, base - .58, inset), at(w, base - .58, inset),
    at(w, last - .34, rear), at(-w, last - .34, rear), steel, 0x707b80);
  for (const k of signs) {
    const x = k * w;
    batch.sheet(at(x, base - .69, inset), at(x, last - .55, rear),
      at(x, last + .23, rear), at(x, base + .25, inset), fascia, fascia);
    if (frame.splayed) {
      // The straight stair and seat groups leave a widening wedge at
      // every 45 degree turn. Mitre each wedge at the common bisector.
      const front = k * galleryEdge(span + 1.24, inset);
      const back = k * galleryEdge(span + 1.24, rear);
      batch.sheet(at(x, base - .16, inset), at(front, base - .16, inset),
        at(back, last, rear), at(x, last, rear), deck, fascia);
      batch.beam(at(front, base - .15, inset), at(back, last, rear), .21, .34, fascia);
      batch.beam(at(x, last + .52, rear), at(back, last + .52, rear), .18, 1.34, fascia);
      batch.beam(at(x, last + 1.24, rear), at(back, last + 1.24, rear), .23, .12, white);
      batch.beam(at(back, -.25, rear), at(back, last + 1.03, rear), .46, .46, steel);
    }
  }
  batch.beam(at(-w, last + .52, rear), at(w, last + .52, rear), .18, 1.34, fascia, true);
  batch.beam(at(-w, last + 1.24, rear), at(w, last + 1.24, rear), .23, .12, white, true);
  if (maple) {
    // Rear wind screens are broken up by exposed scaffold gaps.
    for (let n = 0; n < bays; n++) {
      const t = -w + n * bay;
      batch.beam(at(t + .48, last + 1.61, rear), at(t + bay - .48, last + 1.61, rear), .16, .83, n % 2 ? 0x96362d : fascia);
    }
  }
}

/** Half-length of an octagonal wall face at a parallel setback. */
export function galleryEdge(span: number, setback: number) {
  return span / 2 + setback * (Math.SQRT2 - 1);
}

/** Fill the vacated instance slots, preserving the art and material of
 * each original mould. Quality and compact seats use different pan axes. */
export function fitDeckSeats(root: THREE.Group, seats: readonly SeatPlacement[], compact: boolean) {
  const shells: THREE.InstancedMesh[] = [];
  root.traverse(n => {
    if (n instanceof THREE.InstancedMesh && n.instanceMatrix.count > n.count
      && /Moulded polypropylene|Laminated ash seating|Moulded garden green/.test(n.material.name)) shells.push(n);
  });
  if (!shells.length) return;
  const scale = new THREE.Vector3(), matrix = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3();
  const material = shells[0].material;
  const clay = !Array.isArray(material) && material.name.startsWith('Laminated ash seating');
  const grass = !Array.isArray(material) && material.name.startsWith('Moulded garden green');
  const offset = compact ? .015 : clay ? .0427 : grass ? .038 : .032;
  const pan = compact ? .655 : clay ? .635 : grass ? .6375 : .645;
  const axis = new THREE.Vector3(0, 1, 0);
  // Read the exported scale even for a shell used only in the upper tier.
  const frames = shells.map(mesh => {
    mesh.getMatrixAt(0, matrix);
    matrix.premultiply(mesh.matrixWorld).decompose(pos, q, scale);
    return { mesh, size: scale.clone(), inverse: mesh.matrixWorld.clone().invert() };
  });
  // The four moulds don't have identical capacities. A deep gallery
  // can fill one colour while hundreds of other slots remain available.
  const available = shells.reduce((sum, mesh) => sum + mesh.instanceMatrix.count - mesh.count, 0);
  if (seats.length > available) throw new Error('Upper stand exceeds shell capacity');
  let cursor = 0;
  for (let i = 0; i < seats.length; i++) {
    while (shells[cursor].count >= shells[cursor].instanceMatrix.count) cursor = (cursor + 1) % shells.length;
    const { mesh, size, inverse } = frames[cursor];
    cursor = (cursor + 1) % shells.length;
    const [x, y, z, yaw] = seats[i];
    pos.set(x - offset * Math.sin(yaw), y + pan, z - offset * Math.cos(yaw));
    matrix.compose(pos, q.setFromAxisAngle(axis, yaw), size).premultiply(inverse);
    mesh.setMatrixAt(mesh.count++, matrix);
  }
  for (const mesh of shells) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.boundingSphere = mesh.boundingBox = null;
  }
}

export function buildUpperDeck(root: THREE.Group, style: StandStyle | RingStyle, compact: boolean): UpperDeck {
  const hardware = new VenueTrim();
  const seats: SeatPlacement[] = [];
  if (style === 'madrid-ring' || style === 'valencia-ring') ringTerraces(hardware, style, seats);
  else {
    promenade(hardware, style);
    for (const side of stands(style)) terrace(hardware, side, style, compact, seats);
  }
  const tiers = hardware.install(root);
  if (tiers) {
    tiers.name = 'Upper stand terraces';
    tiers.castShadow = true;
  }
  fitDeckSeats(root, seats, compact);
  return { style, seats };
}
