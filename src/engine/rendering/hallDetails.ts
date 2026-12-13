import type { VenueId } from '../../domain/environment';
import type { Hall } from './venueSections';
import { VenueTrim } from './venueTrim';

const signs = [-1, 1];
const steel = 0x788489;
const dark = 0x364149;
const bronze = 0x805832;

function detailEnds(trim: VenueTrim, hall: Hall, venue: VenueId) {
  const { x, z, eave } = hall;
  const wood = venue === 'timber-hall';
  const frame = wood ? bronze : dark;
  for (const k of signs) {
    // A projecting sill and shadow gap connect the absorbers to the glass.
    const wall = k * (z - .32);
    trim.block(0, 2.48, wall, x * 2 - .86, .075, .18, frame);
    trim.block(0, 3.94, wall, x * 2 - .86, .12, .26, frame);
    trim.block(0, 4.015, wall, x * 2 - .88, .035, .29, steel);
    trim.block(0, 4 + (eave - 5.3) * .62, wall, x * 2 - .8, .056, .08, dark);
    trim.block(0, eave - 1.27, wall, x * 2 - .78, .13, .18, dark);
    trim.block(0, eave - .05, wall, x * 2 - .78, .16, .21, frame);
    trim.block(0, .09, wall, x * 2 - .95, .18, .08, dark);
    const n = Math.floor((x - 1) / 3.8);
    for (let j = -n; j <= n; j++) {
      trim.block(j * 3.8, 3.2, wall, .07, 1.45, .075, frame);
    }
    // Linear ventilation slots live under the end truss, clear of the
    // sightline. A few deeper bays distinguish housings from a painted line.
    for (const side of signs) {
      const dx = x * .54 * side;
      trim.block(dx, eave - .64, wall, 5.14, .50, .17, frame);
      trim.block(dx, eave - .64, wall - k * .10, 4.93, .37, .06, 0x182129);
      for (let j = -1; j <= 1; j++) {
        trim.block(dx, eave - .62 + j * .105, wall - k * .15, 4.94, .035, .07, steel);
      }
    }
    // The freestanding padding ends before the doors and stands.
    trim.block(0, 1.33, k * 21.4, 24.43, .044, .22, 0x2c4141);
    trim.block(k * (x - .18), .092, 0, .09, .184, 36, dark);
    for (const end of signs) {
      trim.block(end * 12.19, .66, k * 21.4, .06, 1.32, .216, 0x344746);
      // The timber portal is at 20.48 m. A centred 2.6 m pair of door
      // leaves would swing through it. Keep a fixed sidelight at the post
      // and set both moving leaves in the remaining clear opening.
      const timber = venue === 'timber-hall';
      const width = timber ? 1.95 : 2.56;
      const door = (timber ? 19.14 : 19.5) * end;
      trim.block(k * (x - .18), .092, end * (z + 20.8) / 2, .09, .184, z - 21.2, dark);
      trim.block(k * (x - .28), 2.86, door, .12, .28, .76, 0x12634a);
      trim.block(k * (x - .35), 2.86, door, .04, .095, .38, 0xedeed1);
      trim.block(k * (x - .28), 1.25, 19.5 * end, .13, 2.5, 3.01, 0x283840);
      trim.block(k * (x - .38), 2.43, door, .10, .12, width + .22, 0x47575b);
      for (const s of signs) {
        trim.block(k * (x - .38), 1.19, door + s * (width / 2 + .055), .10, 2.38, .11, 0x47575b);
        const leaf = door + s * width / 4;
        trim.block(k * (x - .36), 1.19, leaf, .044, 2.34, width / 2 - .03, 0x425157);
        trim.block(k * (x - .421), 1.02, leaf, .085, .068, width / 2 - .10, steel);
        trim.block(k * (x - .397), 1.60, leaf, .052, .64, .25, 0x25343c);
        trim.block(k * (x - .425), 1.60, leaf, .018, .56, .16, 0x6b838d);
      }
    }
  }
}

function standCaps(trim: VenueTrim, hall: Hall, compact: boolean) {
  for (const k of signs) for (const [start, end] of [[-17.6, -6.6], [-5.2, 5.2], [6.6, 17.6]]) {
    trim.block(k * 12.15, 1.05, (start + end) * .5, .21, .045, end - start, 0x405653);
    const x = 12.8 + (hall.rows - 1) * .82;
    const y = .34 * hall.rows + .90;
    for (const z of [start + .10, end - .10]) {
      trim.beam([k * 12.6, .34, z], [k * 12.6, 1.21, z], .042, .042, steel);
      trim.beam([k * x, y - .91, z], [k * x, y, z], .042, .042, steel);
      if (compact) trim.beam([k * 12.6, 1.2, z], [k * x, y, z], .048, .049, steel);
    }
  }
}

export function detailHall(trim: VenueTrim, roof: VenueTrim, hall: Hall, venue: VenueId, compact: boolean) {
  detailEnds(trim, hall, venue);
  standCaps(trim, hall, compact);
  const { x, z, eave, crown } = hall;
  const arch = venue === 'covered-grass-arena';
  const truss = venue === 'clay-stadium';
  const paint = arch ? 0xb7c0ac : truss ? 0x62757f : 0x655345;
  const height = (u: number) => eave + (crown - eave)
    * (arch ? Math.sqrt(Math.max(0, 1 - (u / x) ** 2)) : 1 - Math.abs(u) / x);
  const reach = z - .4;
  const span = reach / 5;
  // Mullions in the end caps stay attached to the hall during roof review.
  for (const k of signs) {
    for (let j = -9; j <= 9; j++) {
      const u = j * 1.9;
      const h = height(u) - eave - .20;
      if (h > 0) trim.block(u, eave + h / 2, k * (z - .27), .064, h, .09, paint);
    }
    if (arch) for (const dy of [2.4, 4.8]) {
      const run = x * Math.sqrt(1 - (dy / (crown - eave)) ** 2);
      trim.block(0, eave + dy, k * (z - .26), run * 2 - .34, .063, .08, paint);
    }
    // Suspended fixtures were hung from the roof lining. A shallow
    // service channel seats both suspension rods against each portal.
    for (const u of [6.4, 7.6, x * .73]) {
      roof.block(k * u, height(u) - .50, 0, .12, .115, 2 * reach, paint);
    }
    roof.block(k * (x - .50), eave - .33, 0, .14, .16, 2 * reach, paint);
    for (let i = -5; i <= 5; i++) {
      const v = i * span;
      roof.block(k * (x - .51), eave - .28, v, .096, .62, .55, paint);
      if (!arch) {
        // Triangular knee braces bridge the vertical column into the rafter.
        roof.beam([k * (x - .39), eave - 1.06, v], [k * (x - 2.12), height(x - 2.12) - .44, v],
          .11, .136, paint);
      }
      if (truss && compact) {
        for (let t = 0; t < 6; t++) {
          const u = (t % 2 ? t + 1 : t) * x / 6;
          const w = (t % 2 ? t : t + 1) * x / 6;
          roof.beam([k * u, eave - .3, v], [k * w, height(w) - .32, v], .068, .07, paint);
        }
      }
    }
  }
}
