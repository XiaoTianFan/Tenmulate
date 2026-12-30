import { isIndoorArenaStyle, type ArenaStyle, type VenueId } from '../../domain/environment';

export function suspendedBoards(style: ArenaStyle) {
  return style !== 'vienna-indoor' && style !== 'rotterdam-indoor' && style !== 'iberian-indoor'
    && style !== 'adelaide-hard' && style !== 'riverbank-arena' && style !== 'steppe-indoor' && style !== 'arch-indoor'
    && style !== 'bluff-indoor' && style !== 'nordic-indoor' && style !== 'nordic-charcoal'
    && style !== 'pavilion-indoor' && style !== 'valley-indoor'
    && style !== 'exhibition-black' && style !== 'neva-indoor' && style !== 'milan-indoor'
    && style !== 'lake-indoor' && style !== 'lake-clay'
    && style !== 'antwerp-indoor' && style !== 'seville-04' && style !== 'seville-11'
    && style !== 'marseille-indoor' && style !== 'metz-indoor' && style !== 'sofia-indoor'
    && style !== 'cologne-indoor' && style !== 'malaga-indoor'
    && style !== 'belgrade-indoor' && style !== 'nis-indoor' && style !== 'trier-indoor'
    && style !== 'glasgow-indoor' && style !== 'birmingham-indoor'
    && (isIndoorArenaStyle(style) || style === 'petal-stadium');
}

// Section dimensions in metres. Match the registered Blender masters, in
// gameplay axes (X across court, Y above the slab, Z along the court).
export interface Hall {
  x: number; z: number; eave: number; crown: number; rows: number; lens: number;
}

export interface Bowl {
  x: number; z: number; corner: number; growth: number; depth: number;
  wall: number; thickness: number; padding: number; membraneTransmission: number;
  access: { z: number; width: number; height: number; depth: number };
  tiers: { start: number; base: number; rise: number; rows: number }[];
}

// Width, depth, centre Z, clear height (m). Stay inside the authored inner
// roof lips and the rounded grass corners. The clay membrane covers one end.
export const roofOpenings: Partial<Record<VenueId | ArenaStyle, [number, number, number, number]>> = {
  'hard-open-arena': [32.5, 36.5, 0, 26.8],
  'clay-sunset-arena': [61.5, 29, 16.3, 27],
  // The open-air circuit courts share the same slabs as the authored
  // venues, but their galleries and overhangs have different footprints.
  'roman-clay': [42, 60, 0, 26],
  'coastal-clay': [38, 56, 0, 22],
  'desert-arena': [42, 62, 0, 26],
  'river-arena': [42, 62, 0, 26],
  'island-arena': [42, 62, 0, 26],
  'canopy-arena': [48, 68, 0, 34],
  'oasis-arena': [38, 56, 0, 19],
  'maple-arena': [42, 62, 0, 26],
  'park-arena': [42, 62, 0, 24],
  'diamond-stadium': [44, 52, 0, 29],
  'dune-arena': [38, 56, 0, 21],
  'pacific-arena': [44, 60, 0, 25],
  'pacific-bowl': [54, 68, 0, 30],
  'metropolitan-open': [56, 74, 0, 35],
  'metropolitan-hard': [72, 72, 0, 42],
  'capital-hard': [48, 64, 0, 23],
  'lagoon-arena': [46, 58, 0, 24],
  'bay-stadium': [62, 78, 0, 27],
  'bay-blue': [62, 78, 0, 27],
  'lotus-stadium': [44, 52, 0, 28],
  // Inset the four corners inside the swept edges of the oval aperture.
  'petal-stadium': [24, 32, 0, 31],
  'metal-clay': [44, 66, 0, 26],
  'blue-clay': [44, 66, 0, 26],
  'garden-clay': [42, 60, 0, 22],
  'classic-clay': [62, 80, 0, 24],
  'buenos-aires-clay': [48, 69, 0, 23],
  'estoril-clay': [48, 67, 0, 20],
  'eastbourne-grass': [39, 54, 0, 18],
  'queens-grandstand': [44, 54, 0, 20],
  'los-angeles-hard': [52, 70, 0, 23],
  'sydney-open': [47, 59, 0, 28],
  'hill-clay': [48, 67, 0, 24],
  'riviera-clay': [48, 65, 0, 22],
  'madrid-ring': [54, 72, 0, 24],
  'valencia-ring': [52, 68, 0, 21],
  'benidorm-clay': [62, 82, 0, 25],
  'melbourne-green': [38, 48, 0, 27],
  'houston-hard': [46, 66, 0, 21],
  'bavarian-clay': [48, 66, 0, 23],
  'adriatic-clay': [50, 68, 0, 24],
  'canopy-clay': [34, 44, 0, 24],
  'grass-center-court': [57.6, 64.4, 0, 19.8],
  // The canopy trims 7.2 m off each corner of the central opening.
  'westphalia-grass': [28, 40, 0, 23],
  'club-grass': [37, 54, 0, 18],
  'hill-grass': [39, 55, 0, 18],
};

// The rectangular rain aperture above is conservative. Match the shade
// on individual seats to the actual radial lip and curved steel chords.
export const queensShade = { x: 30.5, z: 40.7, centre: -3.8, opening: Math.PI / 3 };
export const lagoonShade = { sections: 48, sideSections: 7, lip: 38.6 };
export const bayVault = { halfDepth: 68, edge: 35.84, eave: 33.29, rise: 16.82, truss: 3.59 };
// Half spans and vertical section of the temporary space frames. The
// later frame has a separate fabric extension to the stadium eaves.
export const stadiumCovers = {
  'seville-04': { x: 32.7, z: 32.55, low: 22, depth: 3.74, extension: false },
  'seville-11': { x: 27, z: 29.63, low: 20, depth: 3.24, extension: true },
} as const;

export const halls: Partial<Record<VenueId, Hall>> = {
  'timber-hall': { x: 18, z: 26, eave: 8.8, crown: 12.4, rows: 5, lens: 7.9 },
  'clay-stadium': { x: 20, z: 28, eave: 11, crown: 14, rows: 8, lens: 9.7 },
  'covered-grass-arena': { x: 19, z: 27, eave: 7.5, crown: 15.5, rows: 6, lens: 9.7 },
};

export const bowls: Partial<Record<VenueId, Bowl>> = {
  'hard-open-arena': {
    x: 14.3, z: 23.3, corner: 8, growth: 1, depth: .82,
    wall: 2.35, thickness: .32, padding: 0x195485, membraneTransmission: 0,
    access: { z: 10.7, width: 2.8, height: 2.18, depth: 2.09 },
    tiers: [
      { start: 0, base: 2.65, rise: .46, rows: 20 },
      { start: 19.6, base: 13.8, rise: .57, rows: 18 },
    ],
  },
  'clay-sunset-arena': {
    x: 12.2, z: 23.2, corner: 3.2, growth: .4, depth: .78,
    wall: 2.1, thickness: .24, padding: 0x205b45, membraneTransmission: .32,
    access: { z: 16, width: 2.5, height: 2.04, depth: 2.79 },
    tiers: [
      { start: 0, base: 2.47, rise: .39, rows: 24 },
      { start: 22.32, base: 14.15, rise: .55, rows: 16 },
    ],
  },
  'grass-center-court': {
    x: 12.2, z: 22, corner: 3.5, growth: .78, depth: .74,
    wall: 1.3, thickness: 0, padding: 0x1d503b, membraneTransmission: .22,
    access: { z: 16, width: 2.6, height: 2.18, depth: 4.2 },
    tiers: [
      { start: 0, base: 1.5, rise: .29, rows: 12 },
      { start: 10.48, base: 6.1, rise: .41, rows: 26 },
      { start: 30.47, base: 17.44, rise: .43, rows: 6 },
    ],
  },
};
