import { clubLights } from './clubLights';
import { galleryBand } from './galleryDetails';
import { galleryEdge, galleryFrames, standsProfile, type Band } from './upperDeck';
import { clubCourts, palm, treeRow } from './venueGrounds';
import type { Point, VenueTrim } from './venueTrim';

const sides = [-1, 1];
const iron = 0x66767f, white = 0xe5e5df, stone = 0xbdb7a8, blue = 0x173d70;
const glass = 0x33495a, green = 0x21583d, slate = 0x374652;
export const campusLights = clubLights(32.4, 40.8, 27.1, 8, 0xbac2c2);
export const parkLights = clubLights(25.92, 33.4, 20.1, 5, 0x9caaad);

// Both parks add free-standing bleachers to a low promenade. In LA
// only the east side has a second tier. In Eastbourne the west side
// remains open to the clubhouse, and the two ends carry upper banks.
function stands(trim: VenueTrim, compact: boolean, style: 'los-angeles-hard' | 'eastbourne-grass') {
  const grass = style === 'eastbourne-grass';
  const { rows, rise, inset, tread, base, fascia } = standsProfile[style];
  const rear = rows * tread + inset, top = base + (rows - 1) * rise, deck = grass ? 4.7 : 11.84;
  for (const frame of galleryFrames(style)) {
    const { at, span, side, end } = frame;
    const band = galleryBand(trim, frame);
    band(deck + .35, -.32, .25, 1.23, fascia);
    band(deck + 1.02, -.32, .28, .11, white);
    if (!(side && at(0, 0)[0] > 0 || end && grass)) continue;
    band(base - .73, .11, .49, 1.64, fascia);
    band(base + .13, .12, .51, .16, grass ? white : 0xeac867);
    band(top + .57, rear, .34, 1.65, blue);
    band(top + 1.44, rear, .38, .13, white);
    const w = galleryEdge(span, rear), n = Math.ceil(w / 2.44);
    for (let j = -n; j <= n; j++) {
      const u = j * w / n;
      trim.beam(at(u, -.2, rear), at(u, top + .36, rear), .24, .27, iron);
      trim.beam(at(u, deck - .6, rear), at(u * .83, base - .13, .46), .23, .22, iron);
      if (j === n) continue;
      trim.beam(at(u, 1.1, rear), at(u + w / n, top - .48, rear), .14, .14, iron);
      if (!compact) trim.beam(at(u, top - .48, rear + .1), at(u + w / n, 1.1, rear + .1), .12, .13, iron);
    }
    for (const s of sides) {
      const a = at(s * galleryEdge(span, inset), base + .12, inset);
      const b = at(s * w, top + .15, rear);
      trim.beam(a, b, .23, .96, fascia, true);
      trim.beam([a[0], a[1] + .53, a[2]], [b[0], b[1] + .53, b[2]], .11, .12, white);
    }
  }
}

// Sunken campus stadium, blond concrete and blue railings facing a high
// east grandstand. Behind the press walk are the university's courts.
export function campusGallery(trim: VenueTrim, compact: boolean, band: Band) {
  trim.block(0, -.77, 0, 538, .84, 538, 0x557449);
  trim.block(0, -.5, 0, 116, .49, 111, stone);
  stands(trim, compact, 'los-angeles-hard');
  band(trim, 16.5, 11.52, 1.4, .62, stone);
  band(trim, 16.65, 12.04, .23, .74, blue);
  band(trim, 16.65, 12.46, .26, .09, white);
  for (const s of sides) {
    clubCourts(trim, -72, s * 20, 3, 0x3d70a2, green);
    treeRow(trim, compact, s * 51, -54, 0, 10.7, 11, 2.72);
    for (let j = -3; j <= 3; j++) {
      const x = j * 10.44;
      palm(trim, compact, x + 4.19, s * (48.82 + j % 2), -.27, 17.53 + 3.15 * Math.sin(j * 5.01 + s));
    }
    trim.block(0, 15.07, s * 44.4, 8.17, 3.61, .68, blue);
    for (const k of sides) {
      trim.block(k * 3.4, 13.3, s * 44.54, .23, 3.65, .33, iron);
      trim.block(k * 9.53, 13.36, s * 44.32, 8.57, 1.07, .32, 0x244e7a);
      trim.block(k * 9.53, 13.96, s * 44.26, 8.57, .11, .39, 0xdeb548);
      // Ochre brick teaching buildings and projecting stone mullions.
      const x = 26.4 * k, z = (69 + 6 * k) * s, floors = s === k ? 6 : 4;
      trim.block(x, 2 * floors - .3, z, 38, 4 * floors, 19, 0xbb795f);
      trim.block(x, 4 * floors, z, 39.2, .67, 20.44, 0xe2d0ac);
      for (let n = 0; n < floors; n++) {
        trim.block(x, 2.4 + n * 4, z - s * 9.67, 36.6, 1.88, .44, glass);
        trim.block(x, 1.33 + n * 4, z - s * 9.73, 37.93, .27, .82, stone);
      }
      for (let i = -6; i <= 6; i++) trim.block(x + i * 3.02, 2 * floors, z - 9.85 * s, .39, 4 * floors, .35, 0xd4b398);
    }
  }
  trim.block(-35.08, 13.49, 0, 3.68, 3.21, 30.51, 0xd6cdbc);
  trim.block(-33.22, 13.86, 0, .17, 1.91, 29.62, glass);
  trim.block(-34.54, 15.21, 0, 5.96, .38, 31.61, stone);
  for (let j = -5; j <= 5; j++) trim.block(-33, 13.85, j * 2.93, .26, 2.13, .24, white);
  campusLights.masts(trim);
}

// Hipped slate roof, cream veranda, twin projecting bays and a central
// gable. The clubhouse is visible through the gap in the upper stands.
function pavilion(trim: VenueTrim, compact: boolean) {
  trim.block(-29.7, 4.9, 0, 9.46, 10.62, 42, 0xe4dbc7);
  for (const z of [-16, -8, 0, 8, 16]) {
    const centre = z === 0, wing = Math.abs(z) === 16;
    const x = centre || wing ? -24.2 : -24.95, h = centre ? 12.92 : wing ? 11.51 : 10.29;
    trim.block(x - .93, h / 2, z, 2.18, h, 7.95, 0xe7e3d8);
    for (const y of [6.38, 9.07]) {
      trim.block(x + .23, y, z, .16, 1.94, 7.36, glass);
      trim.block(x + .46, y - 1.08, z, .69, .2, 8.01, white);
      for (let i = -3; i <= 3; i++) trim.block(x + .42, y, z + i * 1.14, .18, 2.05, .135, white);
    }
    trim.block(x + .83, 8.1, z, 1.97, .23, 8.23, white);
    for (const s of sides) {
      const line = (k: number, i: number): Point => [x + 1.2 - i * 11.61, h + k * 2.19, z + 4.17 * s * (1 - k)];
      trim.sheet(line(0, 0), line(0, 1), line(1, 1), line(1, 0), slate, slate);
      trim.sheet(line(0, 0), line(1, 0), [x + 1.2, h, z + .01 * s], [x + 1.2, h, z + 2.29 * s], white, white);
      trim.beam(line(0, 0), line(1, 0), .21, .31, white);
      if (!compact && (wing || centre)) trim.block(x + 1.29, h + .78, z + s * .51, .15, 1.16, .62, glass);
    }
    if (centre) {
      trim.block(x, h + 3.39, 0, .1, 4.47, .1, iron);
      trim.beam([x, h + 4.94, 0], [x - .39, h + 4.74, 2.33], .054, 1.19, blue, true);
    }
  }
  for (const s of sides) trim.block(-31.43, 11.29, s * 17.84, 1.76, 5.97, .81, 0xb8755d);
}

export function eastbourneGallery(trim: VenueTrim, compact: boolean) {
  trim.block(0, -.73, 0, 538, .74, 538, 0x5b7d50);
  trim.block(0, -.43, 0, 86, .42, 94, stone);
  stands(trim, compact, 'eastbourne-grass');
  pavilion(trim, compact);
  for (const s of sides) {
    clubCourts(trim, 60 * s, 4, 2, 0x6f944b, green);
    treeRow(trim, compact, -44, s * 53, 7.56, 0, 13, 2.52);
    treeRow(trim, compact, s * 39, -35, 0, 7.1, 11, 2.04);
    trim.block(0, 15.17, s * 43.07, 6.53, 2.88, .52, blue);
    for (const k of sides) trim.block(2.7 * k, 13.41, s * 43.05, .15, 2.49, .25, iron);
    for (let j = -5; j <= 5; j++) {
      const x = j * 8.37, y = 11.46 + 3.43 * Math.sin(j + s);
      trim.block(x, y / 2, 69 * s, 8.36, y, 13.29, (j + s) % 3 ? 0xe3d9c7 : 0xbc7964);
      trim.block(x, y + .21, 69 * s, 8.39, .49, 13.64, white);
      trim.block(x, y + 1.52, 69 * s, 7.92, 2.16, 11.34, slate);
      trim.block(x - 2.55, y + 2, 69 * s, 1.03, 4.62, .62, 0xb87a5f);
      if (!compact) for (let i = 0; i < 3; i++) trim.block(x, y - 1.63 - i * 3.1, s * 62.34, 6.36, 1.68, .18, glass);
    }
    // Beds of seaside planting run along the short end rails.
    for (let j = -8; j <= 8; j++) {
      trim.block(j * .7, 3.23, s * 21.69, .69, .16, .34, green);
      for (let i = 0; i < 3; i++) trim.block(j * .7 + (i - 1) * .23, 3.36 + .04 * Math.cos(j * i), s * 21.6,
        .22, .13, .26, (j + i) % 3 ? 0x8e7bb3 : white);
    }
  }
  parkLights.masts(trim);
}
