import type { ArenaStyle, VenueId } from '../../domain/environment';
import type { CourtOcclusion } from './courtOcclusion';
import type { FixtureBatch, Point } from './fixtureBatch';

// Distances measured outwards from centre court. The indoor player benches
// are on the opposite side. Keep the entire assembly outside the competition
// runoff, including space for the opponent's last step at full stretch.
const hard = { style: 'hard', side: -1, oldSeat: 10.5, seat: 10.9, oldTower: 8.7, tower: 10.68,
  paint: 0x205493, trim: 0x4196ce, metal: 0x9caeb9, cushion: 0x356ca5 };
const clay = { style: 'clay', side: -1, oldSeat: 9.75, seat: 10.60, oldTower: 8.1, tower: 10.59,
  paint: 0x164b3c, trim: 0x50826b, metal: 0x9fa89f, cushion: 0x174e3d };
const grass = { style: 'grass', side: -1, oldSeat: 9.4, seat: 10.34, oldTower: 8.1, tower: 10.44,
  paint: 0x1a4435, trim: 0x537663, metal: 0x34433b, cushion: 0x183d32 };
const hall = { style: 'hall', side: 1, oldSeat: 9.33, seat: 10.67, oldTower: 8.35, tower: 10.62,
  paint: 0x273e47, trim: 0x668389, metal: 0x344147, cushion: 0xa37650 };

type Layout = typeof hard & { benchCanopy?: boolean };

export function courtsideLayout(venue: VenueId, arenaStyle?: ArenaStyle): Layout {
  if (arenaStyle === 'indoor-finals') return { ...hard, paint: 0x1b224b, trim: 0x6083bf, cushion: 0x344569 };
  if (arenaStyle === 'london-indoor') return { ...hard, paint: 0xc4ccdd, trim: 0x74b6d9, cushion: 0x072f55 };
  if (arenaStyle === 'basel-indoor') return { ...hard, paint: 0xf5f5ef, trim: 0xb2c0cb, cushion: 0x182958 };
  if (arenaStyle === 'paris-indoor') return { ...hard, paint: 0x172026, trim: 0x6d8582, cushion: 0x162b29 };
  if (arenaStyle === 'harbour-arena') return { ...hard, paint: 0x232748, trim: 0x4167e2, cushion: 0x433f91 };
  if (arenaStyle === 'vienna-indoor') return { ...hard, paint: 0xf4f7fa, trim: 0x2466b6, cushion: 0x0e2361 };
  if (arenaStyle === 'rotterdam-indoor') return { ...hard, paint: 0xe8efe8, trim: 0x12b8b5, cushion: 0x173f40 };
  if (arenaStyle === 'desert-arena') return { ...hard, paint: 0x214135, trim: 0x627b63, cushion: 0x294838 };
  if (arenaStyle === 'petal-stadium') return { ...hard, paint: 0x205135, trim: 0xf4f2e1, cushion: 0x1c4034 };
  if (arenaStyle === 'river-arena') return { ...hard, paint: 0xf1f0e9, trim: 0x183867, cushion: 0x224a86 };
  if (arenaStyle === 'island-arena') return { ...hard, paint: 0x284638, trim: 0xe4dac9, cushion: 0x4d326a };
  if (arenaStyle === 'canopy-arena') return { ...hard, paint: 0xeff8f5, trim: 0x138998, cushion: 0x0c4575 };
  if (arenaStyle === 'oasis-arena') return { ...hard, paint: 0x193e67, trim: 0xf0e5ca, cushion: 0x264e77 };
  if (arenaStyle === 'maple-arena') return { ...hard, paint: 0x202e4b, trim: 0xacb9c4, cushion: 0x172c50 };
  if (arenaStyle === 'park-arena') return { ...hard, paint: 0x152951, trim: 0xb66537, cushion: 0x243b5f };
  if (arenaStyle === 'diamond-stadium') return { ...hard, paint: 0xe1e5eb, trim: 0x214ca0, cushion: 0x833140 };
  if (arenaStyle === 'dune-arena') return { ...hard, paint: 0xf1f3eb, trim: 0x3173ab, cushion: 0x19549a };
  if (arenaStyle === 'pacific-arena') return { ...hard, paint: 0xe9eef6, trim: 0x2562ba, cushion: 0xd06b24 };
  if (arenaStyle === 'melbourne-green') return { ...hard, paint: 0xe6e6db, trim: 0x1d3a5b, cushion: 0x174282 };
  if (arenaStyle === 'sydney-open') return { ...hard, paint: 0x124e49, trim: 0xc7d4c9, cushion: 0x163c33 };
  if (arenaStyle === 'adelaide-hard') return { ...hard, paint: 0x133963, trim: 0x448ab7, cushion: 0x183248 };
  if (arenaStyle === 'queens-grandstand') return { ...hard, paint: 0x142950, trim: 0x4477ad, cushion: 0x1a2841 };
  if (arenaStyle === 'los-angeles-hard') return { ...hard, paint: 0x1e416a, trim: 0xdabc66, cushion: 0x1c2b47 };
  if (arenaStyle === 'buenos-aires-clay') return { ...clay, paint: 0x173368, trim: 0xe2e4dc, cushion: 0x1b325b };
  if (arenaStyle === 'estoril-clay') return { ...clay, paint: 0x214139, trim: 0xdcddd9, cushion: 0xbc432d };
  if (arenaStyle === 'eastbourne-grass') return { ...grass, paint: 0x203d6d, trim: 0xe2e2dc, cushion: 0x315387 };
  if (arenaStyle === 'houston-hard') return { ...hard, paint: 0x1f3d64, trim: 0xe1e4dc, cushion: 0x132d4b };
  if (arenaStyle === 'classic-clay') return { ...clay, paint: 0x19433f, trim: 0x6aada0, cushion: 0x1c4a40 };
  if (arenaStyle === 'hill-clay') return { ...clay, paint: 0x214778, trim: 0xf0eee8, cushion: 0xdadcdc };
  if (arenaStyle === 'riviera-clay') return { ...clay, paint: 0x2054a6, trim: 0xe6eafa, cushion: 0x2462ae };
  if (arenaStyle === 'seville-04' || arenaStyle === 'seville-11'
    || arenaStyle === 'madrid-ring' || arenaStyle === 'valencia-ring' || arenaStyle === 'benidorm-clay')
    return { ...clay, paint: 0x124634, trim: 0xf5f2df, cushion: 0xf0eddc };
  if (arenaStyle === 'metropolitan-open' || arenaStyle === 'metropolitan-hard')
    return { ...hard, paint: 0x172d51, trim: 0xd8e4eb, cushion: 0x1b345a };
  if (arenaStyle === 'capital-hard') return { ...hard, paint: 0xf1f1e3, trim: 0x1c4a89, cushion: 0x1b4285 };
  if (arenaStyle === 'iberian-indoor') return { ...hard, paint: 0xebe9fa, trim: 0x576bbc, cushion: 0xb12631 };
  if (arenaStyle === 'westphalia-grass') return { ...grass, paint: 0x0b423a, trim: 0xe6e8e1, cushion: 0x154f41 };
  if (arenaStyle === 'club-grass') return { ...grass, paint: 0x145b9c, trim: 0xd9e5ef, cushion: 0x2a66b4 };
  if (arenaStyle === 'hill-grass') return { ...grass, paint: 0x333431, trim: 0xeee8db, cushion: 0xc7c3b7 };
  if (arenaStyle === 'riverbank-arena') return { ...hard, paint: 0x15468a, trim: 0x3079d0, cushion: 0x192639 };
  if (arenaStyle === 'steppe-indoor') return { ...hard, paint: 0x162657, trim: 0xb4d1ee, cushion: 0x29336e };
  if (arenaStyle === 'arch-indoor') return { ...hard, paint: 0x0e191e, trim: 0x2b8471, cushion: 0x1e2c31 };
  if (arenaStyle === 'nordic-indoor' || arenaStyle === 'nordic-charcoal')
    return { ...hard, paint: 0x12392a, trim: 0x79bfab, cushion: 0x785333 };
  if (arenaStyle === 'pavilion-indoor') return { ...hard, paint: 0x234481, trim: 0x9acfe2, cushion: 0x373677 };
  if (arenaStyle === 'valley-indoor') return { ...hard, paint: 0x142b47, trim: 0x5da3ad, cushion: 0x1a3f45 };
  if (arenaStyle === 'bluff-indoor') return { ...hard, paint: 0x233762, trim: 0xb7d0de, cushion: 0x384676 };
  if (arenaStyle === 'exhibition-black') return { ...hard, paint: 0x19191b, trim: 0xa5acb4, cushion: 0x2b2c33 };
  if (arenaStyle === 'neva-indoor') return { ...hard, paint: 0x1b4284, trim: 0xd2dce6, cushion: 0x2867ba };
  if (arenaStyle === 'antwerp-indoor') return { ...hard, paint: 0x142f63, trim: 0xf5f6f7, cushion: 0xe7edf1 };
  if (arenaStyle === 'marseille-indoor') return { ...hard, paint: 0xe7e9ec, trim: 0x253450, cushion: 0x536489 };
  if (arenaStyle === 'metz-indoor') return { ...hard, paint: 0xf4f5f8, trim: 0x26368c, cushion: 0x365ea7 };
  if (arenaStyle === 'sofia-indoor') return { ...hard, paint: 0x273c6c, trim: 0xd3dee7, cushion: 0x5384af };
  if (arenaStyle === 'cologne-indoor') return { ...hard, paint: 0x1c212e, trim: 0x729cd3, cushion: 0x445164 };
  if (arenaStyle === 'malaga-indoor') return { ...hard, paint: 0x111c24, trim: 0x50cc96, cushion: 0x083d33 };
  if (arenaStyle === 'trier-indoor')
    return { ...hard, paint: 0x113c28, trim: 0xe6eadb, cushion: 0x113323, benchCanopy: false };
  if (arenaStyle === 'belgrade-indoor' || arenaStyle === 'nis-indoor')
    return { ...hard, paint: 0x144331, trim: 0xf6f5e8, cushion: 0x9b2934 };
  if (arenaStyle === 'glasgow-indoor' || arenaStyle === 'birmingham-indoor')
    return { ...hard, paint: 0x164737, trim: 0xf7f3dc, cushion: 0x1e385d };
  if (arenaStyle === 'milan-indoor') return { ...hard, paint: 0x111423, trim: 0x35a4df, cushion: 0x2676d3 };
  if (arenaStyle === 'lake-indoor' || arenaStyle === 'lake-clay') {
    return { ...(arenaStyle === 'lake-clay' ? clay : hard), paint: 0x154536, trim: 0xe7e2d9, cushion: 0x214b39 };
  }
  if (arenaStyle === 'pacific-bowl') return { ...hard, paint: 0xe0e4ea, trim: 0x294986, cushion: 0x1f337a };
  if (arenaStyle === 'lagoon-arena') return { ...hard, paint: 0x177949, trim: 0xe9f3d9, cushion: 0x286958 };
  if (arenaStyle === 'bay-stadium') return { ...hard, paint: 0x9c2731, trim: 0xe6dfd3, cushion: 0x602734 };
  if (arenaStyle === 'bay-blue') return { ...hard, paint: 0x1a469b, trim: 0xe3edfb, cushion: 0x26558e };
  if (arenaStyle === 'lotus-stadium') return { ...hard, paint: 0x122970, trim: 0x3ca1c7, cushion: 0x304d96 };
  if (arenaStyle === 'roman-clay') return { ...clay, paint: 0x424857, trim: 0xd8dbd3, cushion: 0x252d3c };
  if (arenaStyle === 'coastal-clay') return { ...clay, paint: 0x155639, trim: 0xb6bdab, cushion: 0x22593e };
  if (arenaStyle === 'metal-clay') return { ...clay, paint: 0x28323b, trim: 0xe8e9df, cushion: 0x2479a2 };
  if (arenaStyle === 'blue-clay') return { ...clay, paint: 0x314578, trim: 0xf2f0e6, cushion: 0xdbb738 };
  if (arenaStyle === 'garden-clay') return { ...clay, paint: 0x1b345d, trim: 0x658aaa, cushion: 0x335789 };
  if (arenaStyle === 'bavarian-clay') return { ...clay, paint: 0x172954, trim: 0xe4e2dc, cushion: 0x334479 };
  if (arenaStyle === 'adriatic-clay') return { ...clay, paint: 0xe4e8ed, trim: 0x1c5eb7, cushion: 0x326eac };
  if (arenaStyle === 'canopy-clay') return { ...clay, paint: 0xe8e6dd, trim: 0xa73836, cushion: 0x192943 };
  switch (venue) {
    case 'hard-open-arena': return hard;
    case 'clay-sunset-arena': return clay;
    case 'grass-center-court': return grass;
    default: return hall;
  }
}

const rubber = 0x1a2328, silver = 0xaab4b4, cloth = 0xe5e6dc;

function umpire(batch: FixtureBatch, contact: CourtOcclusion, layout: Layout, seats: boolean) {
  const { style, tower: x, side, paint, metal, trim, cushion } = layout;
  const indoor = style === 'hall', arena = style === 'hard';
  const height = indoor ? 2.05 : style === 'grass' ? 2.12 : 2.10;
  const width = indoor ? .34 : arena ? .48 : .43;
  const depth = indoor ? .275 : arena ? .45 : .40;
  const base = indoor ? x - .025 : x;
  const front = base - depth - .04;
  const top = height - .08;
  contact.spot(side * base, 0, .93, .87, .26);
  for (const end of [-1, 1]) {
    for (const foot of [base - depth, base + depth]) {
      batch.box([foot, .025, end * width], [.107, .05, .107], rubber);
      contact.spot(side * foot, end * width, .18, .18, .55);
    }
    // Tapered side shields follow the ladder. Keep the back open for access.
    const a = end * (width + .034), b = end * (width + .022);
    batch.panel([front, .18, a], [x + depth * .72, .18, a],
      [x + depth * .55, top, b], [x - .32, top, b], paint, .48, .91);
    batch.rod([front, .17, a], [x - .32, top, b], .017, trim);
    batch.rod([x + depth * .72, .17, a], [x + depth * .55, top, b], .017, metal);
    // Rail returns support the backrest and the front console.
    const z = end * (width - .035);
    batch.rod([x + .27, height - .1, z], [x + .27, height + .42, z], .021, metal);
    batch.rod([x + .27, height + .25, z], [x - .51, height + .25, z], .023, metal);
    batch.rod([x - .26, height - .1, z], [x - .46, height + .25, z], .022, metal);
    if (indoor) batch.rod([x + .30, .02, z], [x + .30, height, z], .03, metal);
  }
  batch.panel([front, .18, -width - .034], [front, .18, width + .034],
    [x - .32, top, width + .022], [x - .32, top, -width - .022], paint, .51, 1.16);
  // Transfer a small T to the fitted cover, following the slope of the fabric.
  function transfer(y: number, h: number, half: number) {
    const at = (v: number) => front + (x - .32 - front) * (v - .18) / (top - .18) - .003;
    batch.panel([at(y), y, -half], [at(y), y, half], [at(y + h), y + h, half], [at(y + h), y + h, -half], cloth);
  }
  transfer(1.13, .083, .166);
  transfer(.88, .25, .046);
  batch.box([front + .01, .19, 0], [.06, .042, width * 2 + .09], trim);
  batch.box([x - .41, height - .12, 0], [.31, .05, width * 2 + .08], rubber);
  batch.box([x - .46, height + .28, 0], [.29, .04, width * 2 + .06], paint);
  // Scoring tablet faces the chair. Run its stem and the microphone
  // down to the desk, with the windscreen clear of the touch panel.
  batch.box([x - .47, height + .361, -.04], [.044, .16, .28], rubber, .33);
  batch.box([x - .447, height + .369, -.04], [.008, .137, .253], 0x304755, .33);
  batch.box([x - .492, height + .352, -.04], [.006, .035, .073], metal, .33);
  batch.rod([x - .42, height + .3, .195], [x - .42, height + .478, .195], .018, rubber);
  batch.rod([x - .42, height + .474, .195], [x - .221, height + .613, .15], .009, rubber);
  batch.rod([x - .24, height + .599, .154], [x - .161, height + .655, .136], .028, 0x22292c, 'fabric');
  // A thin binding follows the lower and upper hems of the judge's cover.
  batch.box([x - .327, top - .035, 0], [.023, .028, 2 * width + .05], trim);
  batch.box([front - .002, .255, 0], [.018, .022, 2 * width + .066], trim);
  if (!seats) {
    batch.box([x, height, 0], [.66, .11, width * 2 - .06], cushion);
    if (!indoor) batch.box([x + .32, height + .32, 0], [.07, .58, .90], cushion);
  }
}

// Fill in the slats dropped with the spectator seats in the compact asset.
// The original frame feet, seat heights and spacing remain the attachment points.
function bench(batch: FixtureBatch, contact: CourtOcclusion, layout: Layout, seats: boolean, z: number) {
  const { seat: x, side, cushion, metal, style } = layout;
  const indoor = style === 'hall';
  const half = indoor ? 1 : 1.30, support = indoor ? .80 : 1.1;
  contact.spot(side * x, z, .79, half + .51, .25);
  for (const s of [-1, 1]) {
    const leg = z + support * s;
    batch.box([x, .415, leg], [indoor ? .50 : .69, .047, .064], metal);
    const back = x + (indoor ? .29 : .38);
    batch.box([back + .027, .63, leg], [.056, .577, .049], metal);
    batch.box([x + .253, .397, leg], [indoor ? .181 : .35, .053, .042], metal);
    if (indoor) contact.spot(side * x, leg, .42, .18, .48);
    else for (const foot of [x - .3, x + .3]) {
      batch.box([foot, .02, leg], [.084, .04, .084], rubber);
      contact.spot(side * foot, leg, .14, .14, .52);
    }
  }
  if (!seats) {
    for (let j = 0; j < 5; j++) {
      const slat = x + (indoor ? -.23 + j * .105 : -.30 + j * .14);
      batch.box([slat, indoor ? .47 : .46, z], [indoor ? .08 : .11, indoor ? .065 : .045, 2 * half], cushion);
    }
    const spacing = (indoor ? .34 : .45) / 3;
    for (const i of [-1, 0, 1]) {
      batch.box([x + (indoor ? .29 : .38), .78 + spacing * i, z],
        [.075, spacing - .012, 2 * half], i === 0 && indoor ? 0x946a47 : cushion);
    }
  }
}

function chair(batch: FixtureBatch, contact: CourtOcclusion, layout: Layout, z: number) {
  const { seat: x, side, style, metal, trim } = layout;
  const grass = style === 'grass';
  const dx = grass ? .25 : .26, dz = grass ? .26 : .28;
  contact.spot(side * x, z, .63, .67, .23);
  // Upholstery stands proud of the rectangular seat insert. Pinch the
  // welts at both sides and darken the crease where the two pads meet.
  const back = x + (grass ? .25 : .21), seat = grass ? .54 : .525;
  const h = grass ? .56 : .535, w = grass ? .33 : .34;
  const pad = (u: number, v: number): Point => [
    back - .001 - .029 * (1 - u ** 4) * (1 - (2 * v - 1) ** 4),
    seat + h * v, z + w * u,
  ];
  const span = [-1, -.935, -.79, 0, .79, .935, 1];
  const levels = [0, .075, .31, .83, .956, 1];
  for (let i = 1; i < span.length; i++) {
    const a = span[i - 1], b = span[i];
    const tint = i === 1 || i === span.length - 1 ? layout.cushion : layout.paint;
    for (let j = 1; j < levels.length; j++) {
      const lo = levels[j - 1], hi = levels[j];
      batch.panel(pad(a, lo), pad(b, lo), pad(b, hi), pad(a, hi), tint, .32 + .76 * Math.sqrt(lo), .32 + .76 * Math.sqrt(hi));
    }
  }
  batch.box([x - (grass ? .325 : .315), seat - .025, z], [.01, .011, 2 * w - .018], trim);
  for (const sign of [-1, 1]) {
    for (const foot of [x - dx, x + dx]) {
      batch.box([foot, .019, z + sign * dz], [.058, .038, .058], rubber);
      contact.spot(side * foot, z + sign * dz, .12, .12, .51);
    }
    const arm = z + sign * (grass ? .36 : .39);
    batch.box([x, .39, z + sign * dz], [.58, .062, .057], metal);
    batch.rod([x + dx, .39, z + sign * dz], [x + dx, .69, arm], .022, metal);
    batch.rod([x - dx, .39, z + sign * dz], [x - dx, .66, arm], .022, metal);
    batch.box([x, .681, arm], [.59, .039, .074], grass ? 0xa48f67 : trim);
    batch.box([x, grass ? .527 : .512, z + sign * .33], [.634, .026, .018], trim);
  }
}

function cooler(batch: FixtureBatch, contact: CourtOcclusion, layout: Layout, seats: boolean, sign: number) {
  const { seat, side, style, trim, cushion } = layout;
  const indoor = style === 'hall', grass = style === 'grass';
  const z = sign * (indoor ? 2.35 : style === 'hard' ? 5.6 : 6);
  const x = seat + (indoor ? .12 : grass ? .10 : style === 'hard' ? -.1 : .05);
  const h = indoor ? .70 : grass ? .64 : .60, w = indoor ? .60 : .70, d = indoor ? .55 : grass ? .62 : .6;
  if (!seats) batch.box([x, h / 2, z], [w, h, d], cushion);
  contact.spot(side * x, z, .67, .61, .44);
  batch.box([x, .031, z], [w + .018, .062, d + .018], rubber);
  batch.box([x, h - .02, z], [w + .015, .025, d + .015], rubber);
  batch.box([x, h + .018, z], [w + .03, .056, d + .03], indoor ? trim : cloth);
  const front = x - w * .5;
  batch.box([front, h - .08, z], [.014, .069, .192], rubber);
  batch.box([front - .036, h - .072, z], [.021, .026, .19], silver);
  for (const end of [-1, 1]) {
    batch.box([front - .019, h - .075, z + end * .09], [.042, .037, .022], silver);
    batch.box([front - .011, h - .036, z + end * d * .358], [.022, .102, .044], rubber);
    batch.box([front - .025, h - .031, z + end * d * .358], [.013, .058, .039], silver);
  }
  batch.bottle([x + .054 * sign, h + .046, z - .109], 0xe5983c, 0x273441);
  batch.bottle([x - .064 * sign, h + .046, z + .079], 0x75aabc, trim);
}

function towel(batch: FixtureBatch, layout: Layout, z: number) {
  const { style, seat, trim } = layout;
  const top = style === 'grass' ? .54 : style === 'clay' ? .525 : style === 'hard' ? .4825 : .5025;
  const x = seat - (style === 'hall' ? .275 : style === 'grass' ? .33 : style === 'hard' ? .358 : .32);
  batch.box([x + .154, top + .009, z], [.306, .018, .30], 0xbec4bd);
  const fold = [[.315, .02], [.11, .034], [.02, .031], [-.017, .012], [-.033, -.05],
    [-.034, -.149], [-.034, -.165], [-.037, -.20]] as const;
  function corner(i: number, j: number): Point {
    const [u, v] = fold[i]!;
    const ripple = .009 * Math.sin(1.7 * j) + j * .002;
    return [x + u - ripple, top + v + ripple * (i < 3 ? .42 : .95), z + j * .064 - .16];
  }
  for (let i = 1; i < fold.length; i++) {
    for (let j = 0; j < 5; j++) {
      batch.panel(corner(i - 1, j), corner(i - 1, j + 1), corner(i, j + 1), corner(i, j),
        i === 6 ? trim : cloth, .96, i > 4 ? .79 : 1);
    }
  }
}

// Soft-sided racket bag. Join the rounded cross-sections with a dark
// undercut, two wraparound straps and a short lifting handle.
function racketBag(batch: FixtureBatch, contact: CourtOcclusion, layout: Layout, sign: number) {
  const { seat: x, side, style, trim } = layout;
  const z = sign * (style === 'hall' ? 1.34 : 1.98);
  const color = sign < 0 ? 0x324654 : 0x85473d;
  const path = [[-.52, .105, .19], [-.45, .165, .28], [-.22, .18, .32], [-.18, .18, .325],
    [.065, .179, .33], [.105, .179, .33], [.43, .156, .227], [.52, .092, .135]] as const;
  const profile = [[-.77, 0], [-1, .18], [-1, .72], [-.70, 1], [.70, 1], [1, .72], [1, .18], [.77, 0]] as const;
  const rings = path.map(([offset, w, h]) => profile.map(([u, v]) =>
    [x + u * w, .004 + v * h, z + sign * offset] as Point));
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1]!, b = rings[i]!;
    for (let j = 1; j < profile.length; j++) {
      const paint = i === 3 || i === 5 ? rubber : (i === 6 && j === 3) ? trim : color;
      batch.panel(a[j - 1]!, b[j - 1]!, b[j]!, a[j]!, paint, j < 3 ? .51 : .98, j > 5 ? .51 : .98);
    }
  }
  for (const end of [rings[0]!, rings[rings.length - 1]!]) {
    for (let j = 1; j < 4; j++) batch.panel(end[j - 1]!, end[8 - j]!, end[7 - j]!, end[j]!, color, .64, .91);
  }
  batch.rod([x, .323, z - sign * .20], [x, .40, z], .016, rubber, 'fabric');
  batch.rod([x, .40, z], [x, .33, z + sign * .085], .016, rubber, 'fabric');
  contact.spot(side * x, z, .43, .79, .47);
}

function playerShade(batch: FixtureBatch, contact: CourtOcclusion, layout: Layout, z: number) {
  const { seat: x, side, paint, trim, metal } = layout;
  const arc = [[.62, 2.06], [.34, 2.25], [-.14, 2.31], [-.67, 2.25], [-.98, 2.12], [-.98, 1.99]] as const;
  for (let i = 1; i < arc.length; i++) {
    const [a, h] = arc[i - 1]!, [b, k] = arc[i]!;
    batch.panel([x + a, h, z - 1.45], [x + a, h, z + 1.45], [x + b, k, z + 1.45], [x + b, k, z - 1.45],
      i === arc.length - 1 ? trim : paint, .81, 1.07);
  }
  for (const sign of [-1, 1]) {
    const end = z + 1.37 * sign;
    batch.rod([x + .54, .025, end], [x + .54, 2.12, end], .036, metal);
    batch.rod([x + .54, 1.74, end], [x - .61, 2.25, end], .025, metal);
    batch.rod([x + .54, 2.11, end], [x - .98, 2.11, end], .025, metal);
    batch.box([x + .54, .04, end], [.16, .08, .16], rubber);
    contact.spot(side * (x + .54), end, .25, .25, .49);
  }
  batch.rod([x - .98, 1.99, z - 1.45], [x - .98, 1.99, z + 1.45], .014, cloth);
}

/** Remote service-line cameras opposite the benches. All coordinates
 * here are local to the mirrored furniture batch except contact spots. */
function serviceCamera(batch: FixtureBatch, contact: CourtOcclusion, layout: Layout, sign: number) {
  const x = layout.style === 'hard' ? -11.98 : -11.25, z = sign * 5.92;
  const graphite = 0x252f35, collar = 0x485055;
  contact.spot(layout.side * x, z, .62, .56, .32);
  for (const a of [0, 2 * Math.PI / 3, 4 * Math.PI / 3]) {
    const dx = Math.cos(a), dz = Math.sin(a);
    const leg = (r: number, h: number): Point => [x + dx * r, h, z + dz * r];
    batch.box(leg(.423, .024), [.11, .048, .115], rubber);
    batch.rod(leg(.423, .042), leg(.26, .46), .021, collar);
    batch.rod(leg(.26, .45), leg(.068, .943), .032, graphite);
    contact.spot(layout.side * (x + .423 * dx), z + .423 * dz, .14, .13, .68);
  }
  // Pan bearing, rain cover and yoke. A recessed blue lens sits inside
  // the black hood, with a brushed ring between the zoom and focus grips.
  batch.rod([x, .904, z], [x, 1.02, z], .128, graphite);
  batch.box([x, 1.05, z], [.25, .065, .35], collar);
  for (const side of [-1, 1]) {
    batch.box([x, 1.135, z + side * .15], [.105, .179, .045], graphite);
    batch.box([x - .144, 1.19, z + side * .123], [.058, .095, .009], layout.trim);
    batch.box([x - .144, 1.245, z + side * .123], [.058, .012, .009], cloth);
  }
  batch.box([x - .02, 1.195, z], [.39, .213, .24], graphite);
  batch.box([x - .03, 1.304, z], [.397, .023, .25], collar);
  batch.box([x + .06, 1.33, z], [.062, .035, .045], 0x992c1e);
  const lens = (a: number, b: number, r: number, color: number) =>
    batch.rod([x + a, 1.2, z], [x + b, 1.2, z], r, color, 'polymer');
  lens(.17, .285, .094, rubber);
  lens(.25, .263, .097, 0x858d8e);
  lens(.284, .383, .11, graphite);
  lens(.382, .388, .094, 0x0c1419);
  lens(.387, .39, .069, 0x20435a);
  batch.box([x + .382, 1.312, z], [.168, .012, .223], graphite);
}

export function addCourtside(batch: FixtureBatch, contact: CourtOcclusion, layout: Layout, seats: boolean) {
  const { style } = layout;
  umpire(batch, contact, layout, seats);
  for (const sign of [-1, 1]) {
    if (style !== 'hall') serviceCamera(batch, contact, layout, sign);
    if (style === 'hard' || style === 'hall') {
      bench(batch, contact, layout, seats, sign * (style === 'hard' ? 3.8 : 4));
      if (style === 'hard' && layout.benchCanopy !== false) playerShade(batch, contact, layout, sign * 3.8);
    } else {
      chair(batch, contact, layout, sign * (style === 'grass' ? 3.6 : 3.65));
      chair(batch, contact, layout, sign * (style === 'grass' ? 4.6 : 4.7));
    }
    towel(batch, layout, sign * (sign < 0 ? 3.61 : 4.61));
    cooler(batch, contact, layout, seats, sign);
    racketBag(batch, contact, layout, sign);
  }
}
