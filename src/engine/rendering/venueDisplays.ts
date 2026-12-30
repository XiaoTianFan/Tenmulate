import * as THREE from 'three';
import { isClayArenaStyle, isGrassArenaStyle, type ArenaStyle, type VenueId } from '../../domain/environment';
import { VenueTrim, type Point } from './venueTrim';
import { suspendedBoards } from './venueSections';
import { pacificSign } from './pacificBowl';
import { cornerBoard, cornerFrame, standsProfile, usesLowerDeck } from './upperDeck';

const label = /^Section_(\d\d)$/;
const oldScores = /^(Scoreboard_(score|title|identity)|Neutral_score_(title|values))_/;
const screens = new WeakMap<THREE.Object3D, (speed: number | undefined) => void>();
const cuts = [4, 172, 244, 316, 388, 508];
const rowHeight = 112;
const circuitSigns = {
  'indoor-finals': ['INDOOR FINALS', '#071333', '#123fc1', '#73cfff'],
  'london-indoor': ['LONDON ARENA', '#114575', '#1c7ec4', '#a5e6ff'],
  'basel-indoor': ['BASEL HALL', '#101144', '#2c3375', '#bfbde3'],
  'paris-indoor': ['PARIS ARENA', '#0c1b1a', '#205345', '#ceac65'],
  'desert-arena': ['DESERT ARENA', '#122a29', '#27534c', '#efcb97'],
  'petal-stadium': ['PETAL STADIUM', '#17482c', '#3c8156', '#e6cc91'],
  'river-arena': ['RIVER ARENA', '#152c50', '#27609b', '#adddff'],
  'island-arena': ['ISLAND ARENA', '#133a2b', '#3b7355', '#e0bee4'],
  'canopy-arena': ['CANOPY STADIUM', '#103f77', '#0d8ba2', '#ffad85'],
  'oasis-arena': ['OASIS ARENA', '#0d3461', '#206495', '#ebcca0'],
  'maple-arena': ['MAPLE ARENA', '#102039', '#2d5377', '#f4cb82'],
  'park-arena': ['PARK ARENA', '#1a2443', '#284a80', '#ef8766'],
  'diamond-stadium': ['DIAMOND STADIUM', '#132d73', '#1b6eb6', '#a3d6fe'],
  'dune-arena': ['DUNE ARENA', '#0e2d65', '#155bc4', '#62dbc1'],
  'harbour-arena': ['HARBOUR ARENA', '#111637', '#243998', '#739bf2'],
  'vienna-indoor': ['VIENNA HALL', '#1748aa', '#1b6fde', '#b2dbff'],
  'rotterdam-indoor': ['ROTTERDAM HALL', '#102529', '#086068', '#27e7e4'],
  'pacific-arena': ['PACIFIC ARENA', '#16459e', '#2773c1', '#94def7'],
  'roman-clay': ['ROMAN FORUM', '#262837', '#565f76', '#e5dbc3'],
  'coastal-clay': ['COASTAL TERRACE', '#0d3526', '#237250', '#fbdfa2'],
  'metal-clay': ['STEEL COURT', '#069ca8', '#174860', '#122c3e'],
  'garden-clay': ['GARDEN CLUB', '#152b53', '#396592', '#e6e5cc'],
  'classic-clay': ['PARIS CENTRE', '#64a89e', '#92c5b2', '#193c39'],
  'hill-clay': ['HILL CLUB', '#17326a', '#2b5198', '#d9eafc'],
  'riviera-clay': ['RIVIERA CLUB', '#30386a', '#35539b', '#fae9d1'],
  'seville-04': ['SEVILLE', '#124b31', '#295837', '#f4d671'],
  'seville-11': ['SEVILLE', '#10432b', '#215037', '#ede6c1'],
  'antwerp-indoor': ['ANTWERP', '#13244e', '#1d3678', '#aae2fd'],
  'marseille-indoor': ['MARSEILLE', '#161b2a', '#474d5b', '#ffb66f'],
  'metz-indoor': ['METZ', '#151e6b', '#3939a1', '#93d2fa'],
  'cologne-indoor': ['COLOGNE', '#0c1125', '#153c85', '#f17f64'],
  'sofia-indoor': ['SOFIA', '#172444', '#18427a', '#e9c2b5'],
  'malaga-indoor': ['MÁLAGA', '#0c181e', '#0d3e35', '#61edb6'],
  'madrid-ring': ['MADRID', '#103a27', '#205334', '#e9d99d'],
  'valencia-ring': ['VALENCIA', '#114331', '#1b583d', '#f7e6bb'],
  'benidorm-clay': ['BENIDORM', '#0c392c', '#195641', '#c8e3ca'],
  'belgrade-indoor': ['BELGRADE', '#123721', '#17522a', '#d9ddc9'],
  'nis-indoor': ['NIŠ', '#0f3727', '#174f33', '#afdbc3'],
  'trier-indoor': ['TRIER', '#0c2e20', '#12402b', '#afd297'],
  'glasgow-indoor': ['GLASGOW', '#0b382c', '#104d34', '#b6d9d7'],
  'birmingham-indoor': ['BIRMINGHAM', '#103931', '#185345', '#dde4ba'],
  'melbourne-green': ['MELBOURNE', '#0b251b', '#16502e', '#bab583'],
  'buenos-aires-clay': ['BUENOS AIRES', '#122e58', '#2f5187', '#cbdbed'],
  'estoril-clay': ['ESTORIL', '#1a343d', '#2d535d', '#d9dfd8'],
  'queens-grandstand': ['QUEENS', '#0d2045', '#183660', '#7ba8d3'],
  'los-angeles-hard': ['LOS ANGELES', '#152d5b', '#1f4784', '#dfc471'],
  'eastbourne-grass': ['EASTBOURNE', '#193056', '#2a4a7a', '#c4c6e8'],
  'sydney-open': ['SYDNEY', '#113d35', '#14594b', '#c5e3da'],
  'adelaide-hard': ['ADELAIDE', '#102337', '#153d68', '#5dadd7'],
  'houston-hard': ['HOUSTON CLUB', '#233d61', '#375978', '#b9c7ce'],
  'canopy-clay': ['CABLE CANOPY', '#17223a', '#334d70', '#d19e8f'],
  'blue-clay': ['BLUE CLAY', '#0d739a', '#2b537a', '#b7ecfd'],
  'metropolitan-hard': ['METROPOLITAN', '#122a4b', '#20578d', '#7da9ce'],
  'metropolitan-open': ['METROPOLITAN BOWL', '#1b3155', '#254981', '#a2bde3'],
  'capital-hard': ['CAPITAL PARK', '#16448a', '#266bb0', '#c2d8e6'],
  'iberian-indoor': ['IBERIAN HALL', '#234592', '#315caa', '#b8cfe3'],
  'westphalia-grass': ['WESTPHALIA', '#154738', '#236751', '#b4d8c1'],
  'club-grass': ['LONDON CLUB', '#134e91', '#1867b5', '#a2dafa'],
  'hill-grass': ['HILL CLUB', '#1d2121', '#343b3c', '#dedcd2'],
  'riverbank-arena': ['RIVERBANK', '#101931', '#1e3254', '#76b2e7'],
  'steppe-indoor': ['STEPPE HALL', '#101852', '#28487e', '#66b2d0'],
  'arch-indoor': ['ARCH ARENA', '#081716', '#10332b', '#74c3b7'],
  'nordic-indoor': ['NORDIC HALL', '#0c3226', '#126047', '#9ee9ce'],
  'nordic-charcoal': ['NORDIC HALL', '#102d22', '#255337', '#a2ecd3'],
  'valley-indoor': ['VALLEY ARENA', '#14273c', '#245875', '#71c4bf'],
  'pavilion-indoor': ['PAVILION HALL', '#21336e', '#394d94', '#bfddff'],
  'bluff-indoor': ['BLUFF CLUB', '#11264a', '#243a62', '#87bbe9'],
  'exhibition-black': ['EXHIBITION', '#101013', '#242428', '#b5b6ba'],
  'neva-indoor': ['NEVA HALL', '#123e8e', '#393986', '#8bc8fa'],
  'milan-indoor': ['MILAN HALL', '#11131b', '#242434', '#6fecfa'],
  'lake-indoor': ['LAKESIDE', '#113b2f', '#1a4638', '#cde1ca'],
  'lake-clay': ['LAKESIDE', '#113b2f', '#1a4638', '#cde1ca'],
  'pacific-bowl': ['PACIFIC BOWL', '#101d62', '#294594', '#c3d9f8'],
  'adriatic-clay': ['ADRIATIC BAY', '#103a7c', '#1469ba', '#80deed'],
  'bavarian-clay': ['BAVARIAN PARK', '#151e45', '#283667', '#ccdeed'],
  'lagoon-arena': ['LAGOON ARENA', '#04662e', '#0d984c', '#ccdc33'],
  'bay-stadium': ['BAY STADIUM', '#aa2331', '#ba3537', '#f8bb80'],
  'bay-blue': ['BAY STADIUM', '#124a9c', '#2073ba', '#a2c2ef'],
  'lotus-stadium': ['LOTUS COURT', '#142d7b', '#1c5295', '#4aa9d3'],
} as const;

// Each ribbon sits in the same 512 x 112 atlas slot, above the speed glyphs.
const ribbon: Record<ArenaStyle, (x: number, i: number) => number> = {
  'roman-clay': (x, i) => 502 - i * 9 - 49 * Math.sqrt(Math.max(0, 1 - ((x % 64 - 32) / 32) ** 2)),
  'coastal-clay': (x, i) => 473 + i * 8 - 25 * Math.sin(x / 50 + i * .19),
  'indoor-finals': (x, i) => 476 + i * 6 + 28 * Math.sin(x / 95 + i * .32),
  'london-indoor': (x, i) => 497 - i * 7 - 36 * (1 - ((x % 128 - 64) / 64) ** 2),
  'petal-stadium': (x, i) => 487 + i * 6 - 53 * Math.abs(Math.sin(x * Math.PI / 128 + i * .17)),
  'river-arena': (x, i) => 477 + i * 7 - 21 * Math.sin(x / 54 - i * .19) - 11 * Math.cos(x / 24),
  'metal-clay': (x, i) => 442 + i * 6 + .68 * Math.abs((x + i * 8) % 128 - 64),
  'desert-arena': (x, i) => 476 + i * 6 + 11 * Math.cos(x / 39 - i * .3) - 29 * Math.abs(Math.sin(x / 74 + i * .23)),
  'basel-indoor': (x, i) => 472 + i * 7 - 36 * Math.cos((x + i * 4) * Math.PI / 256) ** 4,
  'paris-indoor': (x, i) => 494 - i * 7 - 42 * Math.max(0, 1 - Math.abs(x % 128 - 64) / 48) ** 2,
  'island-arena': (x, i) => 456 + i * 8 - 16 * Math.cos(x / 41 + i * .3) + 9 * Math.sin(x / 19),
  'canopy-arena': (x, i) => 443 + i * 8 + .35 * Math.abs((x + i * 16) % 256 - 128),
  'oasis-arena': (x, i) => 498 - i * 6 - 47 * (1 - Math.abs(Math.sin(x * Math.PI / 128 + i * .11))),
  'maple-arena': (x, i) => 466 + i * 8 - 24 * Math.cos(x / 28) * Math.cos(x / 79 + i * .44),
  'park-arena': (x, i) => 489 - i * 8 + 12 * Math.cos(x / 40 + i * .15) - 22 * Math.max(0, 1 - Math.abs(x % 128 - 64) / 21),
  'diamond-stadium': (x, i) => 475 + (i - 2) * 17 * (1 - Math.abs(x % 128 - 64) / 32),
  'dune-arena': (x, i) => 449 + i * 6 + 41 * Math.sin(x / 63 + i * .38) ** 2,
  'harbour-arena': (x, i) => 481 + 7 * i - 45 * Math.abs(Math.cos(x / 48)) ** (1 + i * .7),
  'vienna-indoor': (x, i) => 438 + i * 8 + 42 * Math.abs(1 - ((x + 8 * i) % 96) / 48),
  'rotterdam-indoor': (x, i) => 493 - i * 6 - 36 * Math.max(0, 1 - (x % 128) / 95),
  'pacific-arena': (x, i) => 460 + 8 * i + 17 * Math.sin(x / 43) - 12 * Math.sin(x / 21.5 + i * .37),
  'garden-clay': (x, i) => 501 - i * 8 - 36 * Math.sin((x + i * 3) * Math.PI / 64) ** 4,
  'classic-clay': (x, i) => 501 - 7 * i - 24 * Math.abs(Math.cos(x / 26 + i * .11)),
  'hill-clay': (x, i) => 491 - 6 * i - 29 * Math.max(0, 1 - Math.abs(x % 88 - 44) / 42),
  'riviera-clay': (x, i) => 472 + 6 * i - 15 * Math.sin(x / 21 + .32 * i),
  'seville-04': (x, i) => 473 + 5 * i - 21 * Math.abs(Math.sin(x / 33)),
  'seville-11': (x, i) => 486 - 4 * i - 19 * Math.cos(x / 49 + .17 * i),
  'antwerp-indoor': (x, i) => 458 + 6 * i + 19 * Math.cos(x / 21 + .51 * i),
  'marseille-indoor': (x, i) => 495 - i * 6 - 34 * Math.abs(Math.sin(x / 64 + i * .22)),
  'metz-indoor': (x, i) => 450 + i * 8 + 24 * Math.sin(x / 45 + .48 * i),
  'cologne-indoor': (x, i) => 441 + 6 * i + 37 * ((x + 21 * i) % 163) / 163,
  'sofia-indoor': (x, i) => 498 - 7 * i - 38 * Math.sin(x / 54 + i * .12) ** 2,
  'malaga-indoor': (x, i) => 442 + 7 * i + 27 * Math.abs((x % 124) / 62 - 1),
  'madrid-ring': (x, i) => 481 + 6 * i - 30 * Math.abs(Math.sin(x / 39)),
  'valencia-ring': (x, i) => 462 + 6 * i + 11 * Math.sin(x / 31 + .34 * i),
  'benidorm-clay': (x, i) => 447 + 5 * i + 26 * Math.abs((x % 148) / 74 - 1),
  'belgrade-indoor': (x, i) => 465 + 6 * i + 13 * Math.sin(x / 66 - i * .31),
  'nis-indoor': (x, i) => 488 - i * 7 + 22 * Math.cos(x / 57 + .12 * i),
  'trier-indoor': (x, i) => 491 - i * 9 - 26 * Math.abs(Math.cos(x / 51 + .14 * i)),
  'glasgow-indoor': (x, i) => 484 - 7 * i + 12 * Math.sin(x / 84 + i * .47),
  'birmingham-indoor': (x, i) => 455 + i * 6 + 13 * Math.cos(x / 36 - .21 * i),
  'melbourne-green': (x, i) => 456 + 6 * i + 18 * Math.sin(x / 44 + i * .33),
  'buenos-aires-clay': (x, i) => 455 + i * 5 + 17 * Math.sin(x / 32 - i * .22),
  'estoril-clay': (x, i) => 489 - i * 6 - 32 * Math.abs(Math.cos(x / 27 + i * .17)),
  'queens-grandstand': (x, i) => 455 + i * 7 + 31 * Math.abs(((x + 6 * i) % 128) / 64 - 1),
  'los-angeles-hard': (x, i) => 447 + i * 5 + 31 * ((x % 95) / 95),
  'eastbourne-grass': (x, i) => 461 + i * 6 + 18 * Math.sin(x / 19 - i * .22),
  'sydney-open': (x, i) => 493 - i * 6 - 27 * Math.abs(Math.sin(x / 31 + i * .17)),
  'adelaide-hard': (x, i) => 491 - i * 5 - 37 * Math.abs((x % 108) / 54 - 1),
  'houston-hard': (x, i) => 494 - 5 * i - 37 * Math.sin(x / 38 + .09 * i) ** 2,
  'canopy-clay': (x, i) => 507 - 7 * i - 49 * (1 - (Math.abs(x % 128 - 64) / 64) ** .5),
  'blue-clay': (x, i) => 442 + i * 6 + .68 * Math.abs((x + i * 8) % 128 - 64),
  'metropolitan-open': (x, i) => 449 + i * 7 + 42 * Math.abs(Math.sin(x / 73 + i * .09)),
  'metropolitan-hard': (x, i) => 462 + i * 5 + 24 * Math.sin(x / 61 + i * .48) + 4 * Math.cos(x / 12),
  'capital-hard': (x, i) => 469 + i * 5 + 22 * Math.sin(x / 38 - i * .41) - 13 * Math.sin(x / 29),
  'iberian-indoor': (x, i) => 465 + i * 6 + 15 * Math.sin(x / 42) + 12 * Math.sin(x / 28 + i * .73),
  'westphalia-grass': (x, i) => 478 + i * 8 - 38 * Math.sin((x - 11 * i) * Math.PI / 128) ** 2,
  'club-grass': (x, i) => 486 + i * 5 - 41 * (1 - Math.abs((x + i * 16) % 128 - 64) / 64),
  'hill-grass': (x, i) => 498 - i * 5 - 36 * Math.max(0, 1 - Math.abs(x % 64 - 32) / 29),
  'riverbank-arena': (x, i) => 494 - i * 6 - 41 * Math.sin(x * Math.PI / 256 + .16 * i) ** 2,
  'steppe-indoor': (x, i) => 467 + 7 * i + 14 * Math.cos(x / 14 + i * .62),
  'arch-indoor': (x, i) => 501 - i * 7 - 48 * Math.sin(x * Math.PI / 128) ** 4,
  'nordic-indoor': (x, i) => 475 + 7 * i - 32 * Math.cos(x / 47 + .08 * i) ** 2,
  'nordic-charcoal': (x, i) => 475 + 7 * i - 32 * Math.cos(x / 47 + .08 * i) ** 2,
  'valley-indoor': (x, i) => 450 + 8 * i + 22 * Math.abs(Math.sin(x / 24 + .22 * i)),
  'pavilion-indoor': (x, i) => 503 - 6 * i - 35 * Math.abs(Math.sin(x * Math.PI / 80 + .09 * i)),
  'bluff-indoor': (x, i) => 458 + 8 * i + 15 * Math.cos(.034 * x + .4 * i),
  'exhibition-black': (x, i) => 463 + 7 * i + 10 * Math.cos(.018 * x + i * .12),
  'neva-indoor': (x, i) => 451 + 6 * i + 25 * Math.sin(.024 * x + .21 * i),
  'milan-indoor': (x, i) => 486 - 5 * i - 34 * Math.abs(Math.sin(x / 22 - .15 * i)),
  'lake-indoor': (x, i) => 458 + 7 * i + 13 * Math.cos(x / 30 + .14 * i),
  'lake-clay': (x, i) => 458 + 7 * i + 13 * Math.cos(x / 30 + .14 * i),
  'pacific-bowl': (x, i) => 490 - 7 * i - 20 * Math.sin(x / 56) - 8 * Math.cos(x / 17 + .41 * i),
  'adriatic-clay': (x, i) => 452 + 6 * i + 22 * Math.sin(x / 23 + Math.sin(x / 67 + .27 * i)),
  'bavarian-clay': (x, i) => 497 - i * 8 - 28 * Math.abs(x / 40 - Math.round(x / 80) * 2),
  'lagoon-arena': (x, i) => 480 + i * 5 - 34 * Math.cos(x / 48 + .26 * i) + 8 * Math.cos(x / 23),
  'bay-stadium': (x, i) => 502 - i * 7 - 46 * (1 - ((x % 256 - 128) / 128) ** 2),
  'bay-blue': (x, i) => 493 - i * 8 - 31 * Math.cos(x / 40 + i * .19),
  'lotus-stadium': (x, i) => 498 - i * 7 - 46 * Math.abs(Math.cos(x * Math.PI / 80 + .16 * i)),
};

// Permanent upper signs share the live floor atlas. Keep them attached
// to the press cabin or parapet when the overhead rig is cut away.
const endBoards = {
  'madrid-ring': [17.42, 45.92, 8.26],
  'valencia-ring': [16.18, 44.95, 8.26],
  'benidorm-clay': [27.68, 59.31, 8.85],
  'nis-indoor': [16.87, 40.62, 8.82],
  'trier-indoor': [16.56, 42.12, 8.15],
  'glasgow-indoor': [22.71, 49.74, 9.64],
  'queens-grandstand': [15.4, 43.78, 8.4],
  'los-angeles-hard': [15.07, 44.03, 7.68],
  'sydney-open': [27.64, 59.52, 8.88],
  'adelaide-hard': [14.72, 40.98, 7.03],
  'eastbourne-grass': [15.17, 42.78, 6.05],
  'houston-hard': [21.93, 51.5, 8.48],
  'neva-indoor': [17.58, 43.69, 10.5],
  'lake-indoor': [15.8, 43.87, 7.32],
  'lake-clay': [15.8, 43.87, 7.32],
  'antwerp-indoor': [17.87, 43.73, 9.04],
  'marseille-indoor': [15.92, 44.12, 8.86],
  'metz-indoor': [16.45, 44.12, 9.7],
  'cologne-indoor': [16.1, 43.9, 10.04],
  'riverbank-arena': [13.98, 40.85, 6.76],
  'steppe-indoor': [15.47, 43.29, 8.94],
  'nordic-indoor': [16.15, 43.9, 7.16],
  'nordic-charcoal': [16.15, 43.9, 7.16],
  'pavilion-indoor': [27.6, 59.4, 9.5],
  'lagoon-arena': [24.37, 55.59, 8.56],
  'bay-stadium': [25.36, 56.12, 10.24],
  'bay-blue': [25.36, 56.12, 10.24],
  'lotus-stadium': [27.31, 59.11, 9.28],
} as const;

export function bindCourtDisplay(group: THREE.Object3D) {
  const hanging = group.getObjectByName('Hanging court displays');
  const fixed = group.getObjectByName('Fixed court signs');
  const upper = hanging && screens.get(hanging);
  const lower = fixed && screens.get(fixed);
  if (!upper || !lower) return upper ?? lower;
  return (speed: number | undefined) => { upper(speed); lower(speed); };
}

// The app is a rehearsal tool with no match score. Illuminate the existing
// displays with a court graphic instead of permanent HOME/AWAY zeroes.
// One small atlas also replaces the 32 individually extruded section signs.
function displayAtlas(venue: VenueId, style?: ArenaStyle) {
  if (typeof document === 'undefined') return;
  const hard = venue === 'hard-open-arena';
  const clay = venue === 'clay-sunset-arena';
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  const glyphs = style ? 528 : hard ? 416 : 224;
  canvas.height = glyphs + rowHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const [title, base, bright, line] = style ? circuitSigns[style] :
    ['TENMULATE', hard ? '#062e69' : clay ? '#102b27' : '#11241f',
      hard ? '#0783ca' : clay ? '#235a50' : '#213f32', hard ? '#79e4ff' : clay ? '#eca779' : '#e9cf93'];
  const wash = ctx.createLinearGradient(0, 224, 512, 0);
  wash.addColorStop(0, bright);
  wash.addColorStop(.65, base);
  wash.addColorStop(1, bright);
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, 512, 224);
  ctx.fillStyle = line;
  ctx.fillRect(0, 13, 512, 3);
  ctx.fillRect(0, 208, 512, 3);
  ctx.save();
  ctx.translate(105, 112);
  ctx.rotate(-.62);
  ctx.strokeStyle = line;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 57, 0, Math.PI * 2);
  ctx.stroke();
  ctx.clip();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(0, side * 82, 61, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  ctx.font = '600 34px Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f4f9f7';
  ctx.fillText(title, 329, 112, 277);
  if (style) {
    // Panoramic line artwork for the low LED boards. The court itself
    // stays free of text and the end screens retain their own UV strips.
    ctx.fillStyle = base;
    ctx.fillRect(0, 416, 512, 112);
    const roman = style === 'roman-clay';
    for (let i = 0; i < (roman ? 3 : 5); i++) {
      ctx.beginPath();
      for (let x = 0; x <= 512; x += style === 'desert-arena' ? 32 : roman ? 4 : 8) {
        const y = ribbon[style](x, i);
        if (!x) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = i === 0 ? line : bright;
      ctx.lineWidth = i === 0 ? 3 : 5;
      ctx.stroke();
    }
  }
  if (hard) {
    ctx.fillStyle = style ? base : '#113960';
    ctx.fillRect(0, 224, 512, 192);
    ctx.font = 'bold 27px Arial, sans-serif';
    for (let i = 0; i < 32; i++) {
      const x = i % 8 * 64, y = 224 + Math.floor(i / 8) * 48;
      ctx.fillStyle = style ? line : '#3cadd2';
      ctx.fillRect(x + 8, y + 4, 48, 3);
      ctx.fillStyle = '#e5edfb';
      ctx.fillText(String(i + 1).padStart(2, '0'), x + 32, y + 26);
    }
  }
  // The face of the display uses the same texture as the static sections.
  // Switch four strips of UVs per end instead of rasterising a fresh canvas
  // (and rebuilding its mip chain) just as the player strikes.
  ctx.fillStyle = base;
  ctx.fillRect(0, glyphs, 512, rowHeight);
  ctx.fillStyle = line;
  // The idle art is exactly twice the pixel height of a digit tile.
  for (const y of [13, 208]) ctx.fillRect(0, glyphs + y / 2, 512, 1.5);
  ctx.font = 'bold 58px Arial, sans-serif';
  ctx.fillStyle = '#f6fbff';
  for (let n = 0; n < 10; n++) ctx.fillText(String(n), 20 + 40 * n, glyphs + 59, 30);
  ctx.fillStyle = line;
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('km/h', 473, glyphs + 67, 50);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

class Panels {
  private positions: number[] = [];
  private uv: number[] = [];
  private indices: number[] = [];
  private displays: number[] = [];

  artwork(centre: Point, right: Point, width: number, height: number, pixels: number) {
    const start = this.positions.length / 3;
    for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const d = (i - .5) * width;
      this.positions.push(centre[0] + d * right[0], centre[1] + (j - .5) * height, centre[2] + d * right[2]);
      this.uv.push((4 + 504 * i) / 512, 1 - (524 - 104 * j) / pixels);
    }
    this.indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }

  add(centre: Point, right: Point, w: number, h: number, index: number, atlasHeight: number) {
    const x = index % 8 * 64 + 4;
    const y = index < 0 ? 4 : Math.floor(index / 8) * 48 + 226;
    const edges = index < 0 ? cuts : [x, x + 56];
    if (index < 0) this.displays.push(this.positions.length / 3 + 4);
    for (let strip = 1; strip < edges.length; strip++) {
      const n = this.positions.length / 3;
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const u = edges[strip - 1 + i];
        const distance = ((u - edges[0]) / (index < 0 ? 504 : 56) - .5) * w;
        this.positions.push(centre[0] + distance * right[0], centre[1] + (j - .5) * h,
          centre[2] + distance * right[2]);
        this.uv.push(u / 512, 1 - (y + (1 - j) * (index < 0 ? 216 : 44)) / atlasHeight);
      }
      this.indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  }

  install(root: THREE.Group, map: THREE.CanvasTexture, roof: boolean) {
    if (!this.indices.length) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    const uv = new THREE.Float32BufferAttribute(this.uv, 2);
    geometry.setAttribute('uv', uv);
    geometry.setIndex(this.indices);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, toneMapped: false }));
    mesh.name = roof ? 'Hanging court displays' : 'Fixed court signs';
    if (roof) mesh.userData.arenaPart = 'roof';
    root.add(mesh);
    if (!this.displays.length) return;
    const height = map.image.height;
    uv.setUsage(THREE.DynamicDrawUsage);
    let current = 0;
    screens.set(mesh, speed => {
      const value = speed && speed > 0 && speed < 999.5 ? Math.round(speed) : 0;
      if (value === current) return;
      current = value;
      const label = String(value).padStart(3, ' ');
      for (const start of this.displays) {
        for (let i = 0; i < 4; i++) {
          const tile = Number(label[i] ?? 0);
          const left = label[i] === ' ' ? 402 : 40 * tile + 2;
          const x = value ? (i < 3 ? left : 444) : cuts[i + 1];
          const w = value ? (i < 3 ? 36 : 60) : cuts[i + 2] - x;
          const y = value ? height - rowHeight + 2 : 4;
          const top = 1 - y / height, bottom = 1 - (y + (value ? 108 : 216)) / height;
          const n = start + 4 * i;
          uv.setXY(n, x / 512, bottom);
          uv.setXY(n + 1, (x + w) / 512, bottom);
          uv.setXY(n + 2, (x + w) / 512, top);
          uv.setXY(n + 3, x / 512, top);
        }
      }
      uv.needsUpdate = true;
    });
  }
}

export function installDisplays(root: THREE.Group, venue: VenueId, trim: VenueTrim, roof: VenueTrim, style?: ArenaStyle) {
  const map = displayAtlas(venue, style);
  if (!map) return;
  const hard = venue === 'hard-open-arena';
  const grass = venue === 'grass-center-court';
  const fixed = new Panels(), hanging = new Panels();
  const pixels = map.image.height;
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    // Leave the opponent silhouette and the central ball path on an
    // uninterrupted backdrop. Keep the original marks on the side bays.
    if (/^(End_wall_signage|Baseline_neutral_wordmark)_/.test(object.name)) {
      object.position.x = Math.sign(object.position.z) * (hard ? 4.82 : 4.10);
      object.position.y = hard ? 1.02 : 1.15;
      object.scale.multiplyScalar(hard ? .52 : .74);
    }
    const match = label.exec(object.name);
    if (match && !usesLowerDeck(style)) {
      const bounds = new THREE.Box3().setFromObject(object);
      const p = bounds.getCenter(new THREE.Vector3());
      const v = bounds.getSize(new THREE.Vector3());
      v.set(-Math.sign(p.z) * v.x, 0, Math.sign(p.x) * v.z).normalize();
      fixed.add([p.x - .09 * v.z, 13.25, p.z + .09 * v.x], [v.x, 0, v.z], 1.20, .71, +match[1] - 1, pixels);
    }
    // Keep the source nodes attached for disposal, even across roof
    // visibility changes. No draw, shadow pass or large font buffers on GPU.
    if (match || oldScores.test(object.name) || object.name === 'Original_baseline_scoreboard_housings') {
      object.layers.disableAll();
    }
  });
  for (const k of [-1, 1]) {
    if (isClayArenaStyle(style)) {
      const coast = style === 'coastal-clay';
      const frame = coast ? 0x1a3b32 : 0x343846;
      for (const sign of [-1, 1]) {
        fixed.artwork([sign * 5.58, 1.12, k * 23.05], [-k, 0, 0], 4.71, .96, pixels);
        for (const z of [4.58, 10.13]) fixed.artwork([k * 12.05, 1.18, sign * z], [0, 0, k], 4.56, 1.01, pixels);
      }
      // A pair of floor-standing speed boards aligned with the chamfered
      // corners. Keep the court data readable from the opposite baseline.
      const d = k * Math.SQRT1_2;
      const at = (t: number, h: number, inset = 0): Point =>
        [10.19 * k - d * (t + inset), h, 21.19 * k + d * (t - inset)];
      trim.beam(at(-1.34, .78), at(1.34, .78), .30, 1.22, frame, true);
      for (const s of [-1, 1]) trim.beam(at(s, 0), at(s, .18), .32, .11, frame);
      fixed.add(at(0, .78, .164), [-d, 0, d], 2.51, 1.06, -1, pixels);
      if (style === 'buenos-aires-clay' || style === 'estoril-clay'
        || style === 'adriatic-clay' || style === 'bavarian-clay' || style === 'hill-clay' || style === 'riviera-clay') {
        fixed.add([0, 14.55, k * 42.1], [-k, 0, 0], 6.37, 2.71, -1, pixels);
        continue;
      }
      if (style === 'seville-04' || style === 'seville-11') {
        const { z, rows, base, rise, tread, inset } = standsProfile[style];
        fixed.add([0, base + (rows - 1) * rise + 3.55, k * (z + inset + rows * tread + .18)], [-k, 0, 0], 8.24, 3.51, -1, pixels);
        continue;
      }
      if (style === 'lake-clay' || style === 'madrid-ring' || style === 'valencia-ring' || style === 'benidorm-clay') {
        const [h, z, w] = endBoards[style];
        fixed.add([0, h, k * z], [-k, 0, 0], w, w * .426, -1, pixels);
        continue;
      }
      if (style === 'garden-clay') {
        // The glass press cabins sit directly on the rear walk.
        fixed.add([0, 16.68, k * 43.74], [-k, 0, 0], 6.43, 2.74, -1, pixels);
        continue;
      }
      if (style === 'classic-clay') {
        // Score clocks are mounted between windows on the press deck.
        const { x, inset, rows, tread } = standsProfile[style];
        fixed.add([k * (x + inset + rows * tread - .05), 27.83, 0], [0, 0, k], 9.56, 4.08, -1, pixels);
        continue;
      }
      // Each press box carries the same live readout, above the last row.
      const h = coast ? 14.18 : 25.15, z = coast ? 41.19 : 55.05, w = coast ? 5.36 : 8.61;
      const height = w * .426;
      roof.block(0, h, k * z, w + .46, height + .38, .56, frame);
      for (const s of [-1, 1]) {
        if (coast) roof.block(s * w * .33, h - height / 2 - .36, k * (z + .22), .19, 1.08, .28, frame);
        else roof.block(s * w * .33, 25.55, k * (z + .76), .21, 1.52, 1.18, frame);
      }
      hanging.add([0, h, k * (z - .292)], [-k, 0, 0], w, height, -1, pixels);
      continue;
    }
    if (style && !isGrassArenaStyle(style)) {
      // Inset bands follow the straight padded walls. Keep the central
      // four metres quiet, and leave side access openings clear.
      for (const side of [-1, 1]) {
        fixed.artwork([side * 4.18, 1.19, k * 23.11], [-k, 0, 0], 3.93, .8, pixels);
        fixed.artwork([k * 14.11, 1.36, side * 5.97], [0, 0, k], 5.54, 1.16, pixels);
      }
      fixed.artwork([k * 14.11, 1.36, 0], [0, 0, k], 5.54, 1.16, pixels);
      // Each baseline has a low speed board clear of the run-off, out of
      // the central sight line. Both boards share the speed glyph atlas.
      const corner = (t: number, h: number, d = 0): Point =>
        [k * (9.83 - .875 * t - .484 * d), h, k * (21.6 + .484 * t - .875 * d)];
      // The edge of the foreground cushion reaches 42 cm.
      trim.beam(corner(-1.31, 1.02), corner(1.31, 1.02), .33, 1.19, 0x172430, true);
      for (const s of [-1, 1]) trim.beam(corner(s, 0), corner(s, .47), .38, .096, 0x243544, true);
      fixed.add(corner(0, 1.02, .174), [-.875 * k, 0, .484 * k], 2.49, 1.06, -1, pixels);
      if (style === 'canopy-arena') {
        // The four diagonal video walls hang just outside the skylight.
        for (const s of [-1, 1]) {
          const at = (u: number, y: number, inset = 0): Point =>
            [s * (34.6 - .6 * inset) - k * .8 * u, y, k * (40.5 - .8 * inset) + s * .6 * u];
          roof.beam(at(-6.44, 29.5), at(6.44, 29.5), .77, 5.74, 0x142633, true);
          for (const edge of [-4.4, 4.4]) roof.beam(at(edge, 32.3), at(edge, 35.7), .34, .32, 0x394858);
          hanging.add(at(0, 29.5, .41), [-k * .8, 0, s * .6], 12.31, 5.27, -1, pixels);
        }
        continue;
      }
      if (style === 'oasis-arena') {
        // Single seating tier, with a fixed screen at the rear of the walk.
        trim.block(0, 15.16, k * 42.58, 7.72, 3.58, .54, 0x17324b);
        fixed.add([0, 15.16, k * 42.28], [-k, 0, 0], 7.28, 3.12, -1, pixels);
        continue;
      }
      if (style === 'vienna-indoor') {
        hanging.add([0, 20.38, k * 42.31], [-k, 0, 0], 13.5, 5.76, -1, pixels);
        continue;
      }
      if (style === 'sofia-indoor') {
        hanging.add([0, 24.32, k * 42.88], [-k, 0, 0], 11.5, 4.9, -1, pixels);
        continue;
      }
      if (style === 'belgrade-indoor') {
        hanging.add([0, 22.46, k * 42.76], [-k, 0, 0], 11.16, 4.75, -1, pixels);
        continue;
      }
      if (style === 'valley-indoor' || style === 'bluff-indoor' || style === 'exhibition-black'
        || style === 'milan-indoor' || style === 'malaga-indoor' || style === 'birmingham-indoor') {
        const [h, d, w] = style === 'exhibition-black' ? [24.95, 6.07, 11.12]
          : style === 'birmingham-indoor' ? [21.76, 4.71, 8.56]
          : style === 'malaga-indoor' ? [22.5, 5.44, 10.12]
          : style === 'milan-indoor' ? [19.71, 3.66, 6.88]
          : style === 'valley-indoor' ? [24.72, 5.03, 9.15] : [17.9, 3.06, 5.47];
        hanging.add([0, h, k * d], [k, 0, 0], w, w * .426, -1, pixels);
        hanging.add([k * d, h, 0], [0, 0, -k], w, w * .426, -1, pixels);
        continue;
      }
      if (style === 'rotterdam-indoor') {
        // One rendering pass for all four faces of the centre-hung cube.
        hanging.add([0, 19.72, k * 4.12], [k, 0, 0], 7.83, 3.34, -1, pixels);
        hanging.add([k * 4.12, 19.72, 0], [0, 0, -k], 7.83, 3.34, -1, pixels);
        continue;
      }
      if (style === 'arch-indoor') {
        hanging.add([0, 22.16, k * 5.65], [k, 0, 0], 10.42, 4.45, -1, pixels);
        hanging.add([k * 5.65, 22.16, 0], [0, 0, -k], 10.42, 4.45, -1, pixels);
        continue;
      }
      if (style === 'riverbank-arena' || style === 'steppe-indoor' || style === 'bay-stadium'
        || style === 'nis-indoor' || style === 'trier-indoor' || style === 'glasgow-indoor'
        || style === 'queens-grandstand' || style === 'houston-hard' || style === 'los-angeles-hard' || style === 'sydney-open' || style === 'adelaide-hard'
        || style === 'neva-indoor' || style === 'lake-indoor' || style === 'antwerp-indoor'
        || style === 'marseille-indoor' || style === 'metz-indoor' || style === 'cologne-indoor'
        || style === 'nordic-charcoal' || style === 'nordic-indoor' || style === 'pavilion-indoor'
        || style === 'bay-blue' || style === 'lagoon-arena' || style === 'lotus-stadium') {
        const [h, z, w] = endBoards[style];
        fixed.add([0, h, k * z], [-k, 0, 0], w, w * .426, -1, pixels);
        continue;
      }
      if (style === 'pacific-arena') {
        fixed.add([0, 25, k * 55.87], [-k, 0, 0], 7.55, 3.22, -1, pixels);
        continue;
      }
      if (style === 'pacific-bowl') {
        const t = k * Math.SQRT1_2;
        fixed.add(pacificSign(k)(0, 28.76), [-t, 0, t], 9.68, 4.13, -1, pixels);
        continue;
      }
      if (style === 'metropolitan-hard' || style === 'metropolitan-open' || style === 'capital-hard' || style === 'iberian-indoor') {
        const { x, z, inset, rows, tread } = standsProfile[style];
        const rear = inset + rows * tread;
        if (style === 'capital-hard') fixed.add([k * (x + rear - .35), 24.04, 0], [0, 0, k], 8.24, 3.51, -1, pixels);
        else if (style === 'iberian-indoor') fixed.add([0, 25.82, k * (z + rear - .69)], [-k, 0, 0], 10.22, 4.38, -1, pixels);
        else fixed.add([0, 36.85, k * (z + rear - .61)], [-k, 0, 0], 13.17, 5.62, -1, pixels);
        continue;
      }
      if (usesLowerDeck(style)) {
        const { at, width, y } = cornerBoard(style, k);
        const height = width * .426, edge = width / 2 + .22;
        const base = at(0, y), tip = at(1, y);
        // The video wall is attached to a permanent press cabin. It stays
        // in the replay cutaway when the mast and luminaires are hidden.
        trim.beam(at(-edge, y), at(edge, y), .54, height + .38, 0x1b2737, true);
        fixed.add(at(0, y, -.29), [tip[0] - base[0], 0, tip[2] - base[2]], width, height, -1, pixels);
        continue;
      }
      if (style === 'melbourne-green') {
        // Small video panels below opposite corners of the opening,
        // offset from the end banks and moving with the roof cutaway.
        hanging.add([k * 13.4, 24.73, k * 25.04], [-k, 0, 0], 5.76, 2.45, -1, pixels);
        continue;
      }
      if (style === 'diamond-stadium') {
        // Twin displays on the catwalk below the open roof at either end.
        const z = k * 35.81;
        roof.block(0, 26.42, z, 10.14, 4.55, .61, 0x242e3a);
        for (const u of [-3.43, 3.43]) roof.block(u, 29.81, z, .19, 2.79, .28, 0x59616d);
        hanging.add([0, 26.42, z - k * .32], [-k, 0, 0], 9.68, 4.14, -1, pixels);
        continue;
      }
      if (!suspendedBoards(style)) {
        // Mount the boards on the gallery parapets, clear of the end rows.
        roof.block(0, 27.79, 57.36 * k, 8.4, 3.72, .58, style === 'river-arena' ? 0x1a324e : 0x253333);
        hanging.add([0, 27.79, k * 57.05], [-k, 0, 0], 8, 3.41, -1, pixels);
        continue;
      }
    }
    if (grass) {
      if (isGrassArenaStyle(style)) {
        for (const side of [-1, 1]) {
          fixed.artwork([side * 4.02, 1.29, k * 21.89], [-k, 0, 0], 3.84, .78, pixels);
          for (const z of [3.03, 9.27]) fixed.artwork([k * 12.14, .72, side * z], [0, 0, k], 4.81, .96, pixels);
        }
        if (style === 'eastbourne-grass') {
          const [h, z, w] = endBoards[style];
          fixed.add([0, h, k * z], [-k, 0, 0], w, w * .426, -1, pixels);
        } else if (style === 'hill-grass') {
          const { x, z, cut } = standsProfile[style];
          const at = cornerFrame(k, k, x - cut / 2, z - cut / 2);
          fixed.add(at(0, 11.95, -.46), [-k * Math.SQRT1_2, 0, k * Math.SQRT1_2], 10.62, 4.52, -1, pixels);
        } else if (style === 'club-grass') {
          const { x, z, cut } = standsProfile[style];
          const at = cornerFrame(-1, k, x - cut / 2, z - cut / 2);
          fixed.add(at(0, 11.29, -.96), [-k * Math.SQRT1_2, 0, -Math.SQRT1_2], 7.81, 3.33, -1, pixels);
        } else {
          const { z, rows, inset, tread } = standsProfile[style];
          fixed.add([0, 22.18, k * (z + inset + rows * tread - .73)], [-k, 0, 0], 5.58, 2.38, -1, pixels);
        }
      }
      // The flat end display cut through the rounded first row. Turn the
      // housing into the corner and land both feet on the perimeter walk.
      const dx = -.966 * k, dz = -.259 * k;
      const corner = (u: number, h: number, d = 0): Point =>
        [-8.72 * k + dx * u - dz * d, h, 21.32 * k + dz * u + dx * d];
      const paint = style === 'club-grass' || style === 'eastbourne-grass' ? 0x102d57 : style === 'hill-grass' ? 0x24292b : 0x22372c;
      trim.beam(corner(-1.9, 2.1), corner(1.9, 2.1), .20, 2.04, paint, true);
      for (const s of [-1, 1]) {
        trim.beam(corner(s, 0), corner(s, 1.1), .113, .13, 0x233a30);
      }
      fixed.add(corner(0, 2.1, .107), [dx, 0, dz], 3.56, 1.79, -1, pixels);
      continue;
    }
    const h = hard ? 18.1 : 19.5;
    const z = (hard ? 38.3 : 48.32) * k;
    const top = hard ? 19.91 : 21.04;
    const span = hard ? 2.65 : 2.1;
    for (const side of [-1, 1]) {
      const x = side * span;
      const topAnchor = style === 'basel-indoor' ? 23.34 : hard ? 27.29 : 26.95;
      roof.beam([x, top, z], [x, topAnchor, z], .096, .096, 0x4d5356);
      roof.block(x, top + .08, z, .36, .23, .32, 0x3d4749);
    }
    (hard ? hanging : fixed).add([0, h, k * (hard ? 37.935 : 48.025)], [-k, 0, 0],
      hard ? 7.75 : 5.96, hard ? 3.21 : 2.73, -1, pixels);
  }
  fixed.install(root, map, false);
  hanging.install(root, map, true);
}
