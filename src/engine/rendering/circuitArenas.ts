import * as THREE from 'three';
import type { ArenaStyle, ClayArenaStyle, GrassArenaStyle } from '../../domain/environment';
import { radialPoint, ring } from './bowlDetails';
import type { FixtureUniforms, LampPanel } from './venueLuminaires';
import { bowls, suspendedBoards } from './venueSections';
import { VenueTrim, type Point } from './venueTrim';
import { bankCentre, tourLighting } from './tourArenas';
import { riverBank, riverTrim } from './riverArena';
import { baselBank, parisBank, indoorGallery } from './indoorGalleries';
import { islandBank, canopyBank, tropicalGallery } from './tropicalStadiums';
import { oasisBank, oasisGallery } from './oasisArena';
import { mapleBank, parkBank, summerGallery } from './summerStadiums';
import { diamondBank, diamondGallery } from './diamondStadium';
import { duneBank, duneGallery } from './duneArena';
import { harbourBank, harbourGallery } from './harbourArena';
import { viennaBank, rotterdamBank, hallGallery } from './tourHalls';
import { pacificBank, pacificGallery } from './pacificArena';
import { metropolitanBank, metropolitanGallery, openBowlBank } from './metropolitanArena';
import { capitalBank, capitalGallery } from './capitalPark';
import { iberianBank, iberianGallery } from './iberianHall';
import { riverbankBank, riverbankGallery } from './riverbankArena';
import { lagoonBank, lagoonGallery } from './lagoonArena';
import { bayBank, bayGallery } from './bayStadium';
import { lotusBank, lotusGallery } from './lotusStadium';
import { archBank, archGallery, steppeBank, steppeGallery } from './indoorStages';
import { bluffBank, clubHallGallery, nordicBank } from './clubHalls';
import { exhibitionGallery, pavilionBank, valleyBank } from './exhibitionArenas';
import { pacificBowlBank, pacificBowlGallery } from './pacificBowl';
import { exhibitionBlackBank, exhibitionBlackGallery } from './teamArena';
import { lakeBank, lakeGallery, milanBank, milanGallery, nevaBank, nevaGallery } from './indoorCourts';
import { antwerpBank, antwerpGallery } from './antwerpHall';
import { marseilleBank, metzBank, frenchGallery } from './frenchHalls';
import { cologneBank, cologneGallery } from './cologneHall';
import { sofiaBank, malagaBank, internationalGallery } from './internationalHalls';
import { belgradeBank, belgradeGallery, nisBank, nisGallery } from './serbianArenas';
import { trierBank, trierGallery } from './trierArena';
import { birminghamBank, glasgowBank, teamGallery } from './teamHalls';
import { melbourneBank, melbourneGallery } from './melbournePark';
import { adelaideBank, adelaideGallery, sydneyBank, sydneyGallery } from './australianCourts';
import { queensBank, queensGallery } from './queensGrandstand';
import { campusGallery, campusLights } from './openGrandstands';
import { houstonBank, houstonGallery } from './houstonClub';

// Keep the lower bowl, access lanes, playing slab and net on their
// original registration. Custom upper stands use the lower promenade.
const bowl = bowls['hard-open-arena']!;
const signs = [-1, 1];
const graphite = 0x26354a;
const steel = 0x67798e;
const teal = 0x244435;
const stone = 0xc6b7a0;
const rim = bowl.tiers[1].start + bowl.tiers[1].rows * bowl.depth;
type HardArena = Exclude<ArenaStyle, ClayArenaStyle | GrassArenaStyle>;
const courtBanks: Record<HardArena, (sx: number, sz: number) => Point> = {
  'indoor-finals': (sx, sz) => [16.47 * sx, 21.58, 15.5 * sz],
  'london-indoor': (sx, sz) => bankCentre('london-indoor', sx, sz),
  'desert-arena': (sx, sz) => [30.49 * sx, 32.415, 49.75 * sz],
  'petal-stadium': (sx, sz) => bankCentre('petal-stadium', sx, sz),
  'river-arena': riverBank,
  'basel-indoor': baselBank,
  'paris-indoor': parisBank,
  'island-arena': islandBank,
  'canopy-arena': canopyBank,
  'oasis-arena': oasisBank,
  'maple-arena': mapleBank,
  'park-arena': parkBank,
  'diamond-stadium': diamondBank,
  'dune-arena': duneBank,
  'harbour-arena': harbourBank,
  'vienna-indoor': viennaBank,
  'rotterdam-indoor': rotterdamBank,
  'pacific-arena': pacificBank,
  'metropolitan-hard': metropolitanBank,
  'metropolitan-open': openBowlBank,
  'capital-hard': capitalBank,
  'iberian-indoor': iberianBank,
  'riverbank-arena': riverbankBank,
  'lagoon-arena': lagoonBank,
  'bay-stadium': bayBank,
  'bay-blue': bayBank,
  'lotus-stadium': lotusBank,
  'steppe-indoor': steppeBank,
  'arch-indoor': archBank,
  'nordic-indoor': nordicBank,
  'nordic-charcoal': nordicBank,
  'bluff-indoor': bluffBank,
  'valley-indoor': valleyBank,
  'exhibition-black': exhibitionBlackBank,
  'neva-indoor': nevaBank,
  'antwerp-indoor': antwerpBank,
  'marseille-indoor': marseilleBank,
  'metz-indoor': metzBank,
  'cologne-indoor': cologneBank,
  'sofia-indoor': sofiaBank,
  'malaga-indoor': malagaBank,
  'belgrade-indoor': belgradeBank,
  'nis-indoor': nisBank,
  'trier-indoor': trierBank,
  'glasgow-indoor': glasgowBank,
  'birmingham-indoor': birminghamBank,
  'milan-indoor': milanBank,
  'lake-indoor': lakeBank,
  'pavilion-indoor': pavilionBank,
  'pacific-bowl': pacificBowlBank,
  'melbourne-green': melbourneBank,
  'houston-hard': houstonBank,
  'queens-grandstand': queensBank,
  'los-angeles-hard': campusLights.bank, 'sydney-open': sydneyBank, 'adelaide-hard': adelaideBank,
};
const timberHall = {
  seats: [0xa06a2e, 0x985628, 0xa85c22, 0xb07a40], wall: 0x103d2c, step: 0x725b44,
  glow: 0x231f18, terrace: 0x664736, steel: 0x806c4b, intensity: 1840,
};
const finishesByArena = {
  'melbourne-green': {
    seats: [0x195039, 0x1f5739, 0x2b5643, 0x145038], wall: 0x124222, step: 0xc7c7bf,
    glow: 0x171c1c, terrace: 0x8f9594, steel: 0xc7c5bb, intensity: 3850,
  },
  'queens-grandstand': {
    seats: [0x21437d, 0x1a3c6e, 0x23487f, 0x1b4077], wall: 0x142b54, step: 0xb5bcc2,
    glow: 0x161822, terrace: 0x858f9d, steel: 0xd4dde4, intensity: 10500,
  },
  'los-angeles-hard': {
    seats: [0x215896, 0x24467c, 0x28589b, 0x315797], wall: 0x193658, step: 0xd6d0bf,
    glow: 0x161818, terrace: 0x9c9d93, steel: 0x8b9a9f, intensity: 12900,
  },
  'sydney-open': {
    seats: [0x267465, 0x1e6158, 0x356e69, 0x2b5f5c], wall: 0x134c46, step: 0xcacac2,
    glow: 0x161c1b, terrace: 0x898d8a, steel: 0xa9b8ba, intensity: 14300,
  },
  'adelaide-hard': {
    seats: [0x145697, 0x1a63a6, 0x1669ab, 0x165498], wall: 0x132947, step: 0xbebdba,
    glow: 0x121626, terrace: 0x808995, steel: 0x9ea7b5, intensity: 4660,
  },
  'houston-hard': {
    seats: [0x154237, 0x15382c, 0x244936, 0x244735], wall: 0x233d61, step: 0xe4e3d9,
    glow: 0x191d1b, terrace: 0x636e68, steel: 0x99a7af, intensity: 14550,
  },
  'exhibition-black': {
    seats: [0x29262d, 0x30262b, 0x2d2534, 0x272533], wall: 0x131317, step: 0x393849,
    glow: 0x12131a, terrace: 0x1c1b1f, steel: 0x42455a, intensity: 4020,
  },
  'neva-indoor': {
    seats: [0x314279, 0x183d8f, 0x23499b, 0x1c478a], wall: 0x1e3262, step: 0x9d2d34,
    glow: 0x261020, terrace: 0x385487, steel: 0x7188ad, intensity: 1980,
  },
  'antwerp-indoor': {
    seats: [0x213765, 0x202f50, 0x284575, 0x173263], wall: 0x172f64, step: 0x95979e,
    glow: 0x131416, terrace: 0x434b5b, steel: 0x858fa2, intensity: 1680,
  },
  'marseille-indoor': {
    seats: [0x27314a, 0x222b40, 0x1a2943, 0x2a3a51], wall: 0x181d27, step: 0xba5b2d,
    glow: 0x151721, terrace: 0x434854, steel: 0x9fa7b1, intensity: 1630,
  },
  'metz-indoor': {
    seats: [0x1c2456, 0x1a2368, 0x212782, 0x2c3a85], wall: 0x1d3181, step: 0x5864c0,
    glow: 0x181951, terrace: 0x232860, steel: 0x8395cb, intensity: 1760,
  },
  'cologne-indoor': {
    seats: [0x141932, 0x131827, 0x20283a, 0x171d35], wall: 0x090e17, step: 0x3a455e,
    glow: 0x080b10, terrace: 0x1a2333, steel: 0x66768e, intensity: 1710,
  },
  'sofia-indoor': {
    seats: [0x983138, 0xab313c, 0xad4446, 0x9c3546], wall: 0x132758, step: 0x999ea8,
    glow: 0x16234b, terrace: 0x5b606f, steel: 0x8a97b3, intensity: 3510,
  },
  'malaga-indoor': {
    seats: [0x214372, 0x1c345a, 0x234061, 0x2d4d73], wall: 0x0b1014, step: 0x818e99,
    glow: 0x0c161f, terrace: 0x304353, steel: 0x8a9fa5, intensity: 3390,
  },
  'belgrade-indoor': {
    seats: [0x9d2331, 0xb12c37, 0x9d3434, 0x902533], wall: 0x164631, step: 0xbfb395,
    glow: 0x271b1d, terrace: 0x50494b, steel: 0xb1ada8, intensity: 2890,
  },
  'nis-indoor': {
    seats: [0x254ea2, 0x164ca5, 0x28468f, 0x254791], wall: 0x133c31, step: 0xb1aba6,
    glow: 0x18222b, terrace: 0x606372, steel: 0xb5beca, intensity: 1650,
  },
  'trier-indoor': {
    seats: [0x979b9a, 0x9ea2a3, 0xb9b9b4, 0x818684], wall: 0x0f3526, step: 0x88878a,
    glow: 0x151419, terrace: 0x363639, steel: 0x888b8a, intensity: 1610,
  },
  'glasgow-indoor': {
    seats: [0x1d386a, 0x264981, 0x284375, 0x294378], wall: 0x154536, step: 0x8e8a72,
    glow: 0x10171c, terrace: 0x444854, steel: 0x91969e, intensity: 2140,
  },
  'birmingham-indoor': {
    seats: [0x7f3337, 0x8a3b39, 0x6b3033, 0x773b36], wall: 0x123935, step: 0xc5ae90,
    glow: 0x271e16, terrace: 0x594d43, steel: 0x9c9185, intensity: 3290,
  },
  'milan-indoor': {
    seats: [0x1e52a1, 0x244a98, 0x1a4388, 0x1e3d8b], wall: 0x10141b, step: 0x255199,
    glow: 0x0b1640, terrace: 0x122954, steel: 0x21305b, intensity: 2080,
  },
  'lake-indoor': {
    seats: [0x923132, 0x97342f, 0x8c2c2e, 0x8d3c3f], wall: 0x123c30, step: 0x716d6d,
    glow: 0x241713, terrace: 0x513c39, steel: 0x867b75, intensity: 1930,
  },
  'nordic-indoor': timberHall,
  'nordic-charcoal': timberHall,
  'bluff-indoor': {
    seats: [0x192e53, 0x274e71, 0x243966, 0x15284c], wall: 0x132e5b, step: 0x818690,
    glow: 0x101c32, terrace: 0x5b6878, steel: 0x98a4b4, intensity: 1560,
  },
  'valley-indoor': {
    seats: [0x18565c, 0x173d46, 0x17393d, 0x1f4b52], wall: 0x132c4c, step: 0x956e30,
    glow: 0x241e13, terrace: 0x283038, steel: 0x556777, intensity: 3800,
  },
  'pavilion-indoor': {
    seats: [0x1e3a78, 0x284693, 0x364785, 0x1c2962], wall: 0x243f8a, step: 0x806a52,
    glow: 0x211724, terrace: 0x433333, steel: 0x635649, intensity: 2970,
  },
  'pacific-bowl': {
    seats: [0xacaeb4, 0xb8b9bc, 0xc1c6ce, 0xb4b1b0], wall: 0x1e3681, step: 0xbac0cf,
    glow: 0x0d1227, terrace: 0x8f969f, steel: 0x727b8d, intensity: 14700,
  },
  'indoor-finals': {
    seats: [0x081d48, 0x112d67, 0x162960, 0x123171], wall: 0x101531, step: 0x304788,
    glow: 0x08173e, terrace: 0x152652, steel: 0x425782, intensity: 2320,
  },
  'london-indoor': {
    seats: [0x071328, 0x0a1930, 0x0d1a2b, 0x0f213a], wall: 0x113966, step: 0x121e36,
    glow: 0x051127, terrace: 0x10172c, steel: 0x425782, intensity: 3900,
  },
  'basel-indoor': {
    seats: [0x151622, 0x231e2a, 0x282631, 0x181e32], wall: 0x191958, step: 0x28242d,
    glow: 0x101123, terrace: 0x171821, steel: 0x444453, intensity: 1870,
  },
  'paris-indoor': {
    seats: [0x232630, 0x262d32, 0x353943, 0x14252a], wall: 0x101c1d, step: 0x383537,
    glow: 0x0d1a16, terrace: 0x20242e, steel: 0x394a53, intensity: 3460,
  },
  'petal-stadium': {
    seats: [0x475374, 0x2d3f62, 0x465771, 0x263853], wall: 0x225936, step: 0x8c2436,
    glow: 0x171512, terrace: 0x4d5966, steel: 0x8f9891, intensity: 6750,
  },
  'desert-arena': {
    seats: [0x19372e, 0x154239, 0x1e4736, 0x214338], wall: 0x1f3b32, step: stone,
    glow: 0x171512, terrace: 0x776e5d, steel: 0x8f9891, intensity: 14500,
  },
  'river-arena': {
    seats: [0x125ca5, 0x1563b9, 0x14669a, 0x1e5dab], wall: 0x1c3b63, step: 0xc2c3bd,
    glow: 0x151a1e, terrace: 0x71808b, steel: 0x869aa5, intensity: 15600,
  },
  'island-arena': {
    seats: [0x1c563c, 0x18563a, 0x33664f, 0x255f51], wall: 0x254238, step: 0xc7bda1,
    glow: 0x141613, terrace: 0x909083, steel: 0xc1c8bd, intensity: 15200,
  },
  'canopy-arena': {
    seats: [0x08818c, 0x097981, 0x119097, 0x127889], wall: 0x0b4581, step: 0xaeacac,
    glow: 0x061b24, terrace: 0x6d7781, steel: 0xa2b4c6, intensity: 9200,
  },
  'oasis-arena': {
    seats: [0x177052, 0x2c6648, 0x236752, 0x1b584a], wall: 0x173a70, step: 0xc5beb1,
    glow: 0x1c1511, terrace: 0x8c8b81, steel: 0x9ca69a, intensity: 7350,
  },
  'maple-arena': {
    seats: [0x20325b, 0x17284b, 0x1d3450, 0x455673], wall: 0x132947, step: 0xb5b9b8,
    glow: 0x181b21, terrace: 0x87909c, steel: 0x9da8af, intensity: 13100,
  },
  'park-arena': {
    seats: [0x5b6975, 0x43536b, 0x69778a, 0x809099], wall: 0x17274c, step: 0xb5aa9e,
    glow: 0x1b1c26, terrace: 0x786961, steel: 0xa25435, intensity: 10900,
  },
  'diamond-stadium': {
    seats: [0x9b2a2c, 0x922429, 0x862832, 0x287da4], wall: 0x123c89, step: 0xc8cccb,
    glow: 0x142536, terrace: 0xa7a8a7, steel: 0xb4bbba, intensity: 5350,
  },
  'dune-arena': {
    seats: [0x943742, 0xaa3946, 0x803740, 0x672d39], wall: 0x183d88, step: 0xe9e5d5,
    glow: 0x121b28, terrace: 0xb6ac98, steel: 0xccc9bc, intensity: 8130,
  },
  'harbour-arena': {
    seats: [0x438ac2, 0x599ed4, 0x488ac3, 0x679fc9], wall: 0x111934, step: 0xc3c5c7,
    glow: 0x181e24, terrace: 0x87909b, steel: 0xb8bec8, intensity: 4380,
  },
  'vienna-indoor': {
    seats: [0x1a2341, 0x0b1f4b, 0x152747, 0x213871], wall: 0x1644a2, step: 0x728bb2,
    glow: 0x233568, terrace: 0x1e2541, steel: 0x7987a8, intensity: 2840,
  },
  'rotterdam-indoor': {
    seats: [0x162227, 0x102123, 0x111c21, 0x192628], wall: 0x0b3a3d, step: 0x4a5c66,
    glow: 0x0b2c2e, terrace: 0x112024, steel: 0x545c62, intensity: 3220,
  },
  'pacific-arena': {
    seats: [0xb93d32, 0xad2731, 0xc73927, 0xb44330], wall: 0x144593, step: 0xf0ddc8,
    glow: 0x26241f, terrace: 0xa5927d, steel: 0xb7bcca, intensity: 8400,
  },
  'metropolitan-hard': {
    seats: [0x113258, 0x213f60, 0x162d54, 0x152f5e], wall: 0x132c54, step: 0xb4bdc1,
    glow: 0x191a26, terrace: 0xa2a7ac, steel: 0x98afbd, intensity: 14000,
  },
  'metropolitan-open': {
    seats: [0x143357, 0x1d4168, 0x25395c, 0x1d3864], wall: 0x1c345b, step: 0xd2d0ca,
    glow: 0x131621, terrace: 0xb3b4ae, steel: 0xa29985, intensity: 20500,
  },
  'capital-hard': {
    seats: [0x22416e, 0x273e68, 0x314c81, 0x185196], wall: 0x17417f, step: 0xa0acb5,
    glow: 0x111927, terrace: 0x848d8f, steel: 0xb3bec0, intensity: 13200,
  },
  'iberian-indoor': {
    seats: [0x8e2734, 0x8a2b36, 0xa23331, 0x912631], wall: 0x244fa0, step: 0xc8c1bb,
    glow: 0x241924, terrace: 0x763332, steel: 0x85838d, intensity: 3100,
  },
  'riverbank-arena': {
    seats: [0x252934, 0x272d38, 0x302f36, 0x6a3137], wall: 0x101e37, step: 0xd6d5d1,
    glow: 0x1d2331, terrace: 0x8e9195, steel: 0x87929d, intensity: 2290,
  },
  'lagoon-arena': {
    seats: [0xdec04e, 0xe7ac4a, 0xf2bc36, 0xf8b446], wall: 0x147f42, step: 0xd8d3c8,
    glow: 0x211b18, terrace: 0x86898d, steel: 0xb2b7b1, intensity: 15700,
  },
  'bay-stadium': {
    seats: [0x345590, 0x375579, 0x344571, 0x406888], wall: 0xae2430, step: 0xa1a4a4,
    glow: 0x20252c, terrace: 0xa2a198, steel: 0x778494, intensity: 10100,
  },
  'bay-blue': {
    seats: [0x225aa2, 0x2f69ab, 0x2964b0, 0x1f4b85], wall: 0x154894, step: 0xb2b6c4,
    glow: 0x1c2032, terrace: 0x8c98a4, steel: 0x778494, intensity: 10100,
  },
  'lotus-stadium': {
    seats: [0xb1b4b1, 0xd2d3cf, 0xc5c9cc, 0xc9c4bd], wall: 0x1d3281, step: 0xd39e42,
    glow: 0x202431, terrace: 0x797f88, steel: 0x758497, intensity: 6950,
  },
  'steppe-indoor': {
    seats: [0x10183f, 0x20264a, 0x15244a, 0x152858], wall: 0x121c54, step: 0xc0af89,
    glow: 0x241927, terrace: 0x494752, steel: 0x7d8295, intensity: 1290,
  },
  'arch-indoor': {
    seats: [0x0f1738, 0x151e38, 0x212341, 0x20273c], wall: 0x091818, step: 0x313e59,
    glow: 0x07163d, terrace: 0x171f35, steel: 0x364261, intensity: 2870,
  },
};

// Static colour follows each shell through compact ordering and the quality
// sectors. Derive bands from position so both variants use the same blocks.
function seatBands(mesh: THREE.InstancedMesh, style: HardArena, shade: number, color: number) {
  if (!(mesh.material instanceof THREE.MeshStandardMaterial)) return;
  const top = style === 'diamond-stadium' ? [0x649cb1, 0x4385a4, 0x5b99a9, 0x3784a6]
    : style === 'sydney-open' ? [0x498291, 0x477c8e, 0x307589, 0x397e88]
    : style === 'harbour-arena' ? [0x124a82, 0x1b5898, 0x3a86bb, 0x164b88]
    : style === 'iberian-indoor' ? [0x252631, 0x302f37, 0x1e2331, 0x2e2632]
    : style === 'metropolitan-open' ? [0x1e4c97, 0x24578e, 0x2d5392, 0x2858aa]
    : style === 'bay-stadium' ? [0xb44335, 0xbb4d43, 0xb4573c, 0xa34a42]
    : style === 'lagoon-arena' ? [0xbe4236, 0xc3523b, 0xc93e32, 0xd34c3d]
    : style === 'steppe-indoor' ? [0x2c6172, 0x47778c, 0x345b77, 0x406581]
    : style === 'pacific-bowl' ? [0xb3242f, 0xb73131, 0xbd4241, 0xa93432]
    : style === 'pavilion-indoor' ? [0x892931, 0x9b3537, 0x932929, 0x833631]
    : style === 'lotus-stadium' ? [0x27689a, 0x135689, 0x314b97, 0x224688]
    : style === 'glasgow-indoor' ? [0xe2bd38, 0xf5ca52, 0xeab337, 0xe2b334]
    : [0xe9e6d8, 0xdadcdb, 0xe0e2e1, 0xe8e5da];
  const base = new THREE.Color(style === 'diamond-stadium' && shade === 3 ? 0x6c252b : color);
  const alternate = new THREE.Color(top[shade]);
  const indigo = new THREE.Color(0x1d376b), gold = new THREE.Color(0xc68b36);
  const orange = new THREE.Color(0xe67c39), cream = new THREE.Color(0xe3e1d8);
  const matrix = new THREE.Matrix4(), point = new THREE.Vector3();
  mesh.material.color.setHex(0xffffff);
  mesh.updateWorldMatrix(true, false);
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    const { x, y, z } = point.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
    // Keep the color break between rows. The two pan variants have
    // different centre offsets, especially in the diagonal corners.
    if (style === 'lagoon-arena') {
      // Broad sunburst chevrons across both rakes, with ivory seats
      // down to the court and a fine pale border between colours.
      const arc = Math.atan2(x, z) * 10 / Math.PI + .27;
      const rise = y - 6.6 * Math.abs(arc - 2 * Math.round(arc / 2));
      mesh.setColorAt(i, y < 4.8 || Math.abs(rise - 6.4) < .44 ? cream : rise > 12.8 ? alternate : rise > 6.4 ? orange : base);
      continue;
    }
    if (style === 'pacific-bowl' || style === 'pavilion-indoor') {
      const colour = style === 'pacific-bowl'
        ? y < 15 ? base : y < 19.14 || y > 23.21 ? alternate : indigo
        : y < 7.1 || y > 22.8 ? base : y < 13 ? alternate : gold;
      mesh.setColorAt(i, colour);
      continue;
    }
    const accent = style === 'bay-stadium' ? y > 19.49
      : style === 'glasgow-indoor' ? Math.abs(x) > 11 && Math.floor((Math.abs(z) + .38 * y) / 9.5) % 3 === 1
      : style === 'steppe-indoor' ? Math.abs(z) < 12 && Math.abs(x) > 15
      : style === 'lotus-stadium' ? x < -18 && Math.abs(z) < 9.3 && y > 8.9 && y < 17.41
      : style === 'pacific-arena'
      ? y > 14 && (Math.abs(x) > 35 ? y < 20.47 : y > 17.1 && y < 18.82)
      : y >= bowl.tiers[1].base;
    mesh.setColorAt(i, accent ? alternate : base);
  }
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.userData.seatColourByDeck = true;
}

function band(trim: VenueTrim, depth: number, y: number, w: number, h: number, color: number) {
  ring(bowl, 'hard-open-arena', depth, ([x1, z1], [x2, z2]) => {
    trim.beam([x1, y, z1], [x2, y, z2], w, h, color);
  });
}

function finishes(root: THREE.Group, style: HardArena) {
  const paint = finishesByArena[style];
  const suspended = suspendedBoards(style);
  root.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const name = mesh.name;
    if (mesh.userData.arenaPart === 'roof' && !(suspended && name.startsWith('Scoreboard_'))) {
      // Retain CPU ownership for disposal. Cutaway toggles must not reveal
      // the retired roof or let it cast shadows onto the open stadium.
      mesh.visible = false;
      delete mesh.userData.arenaPart;
      return;
    }
    const surface = mesh.material;
    if (!(surface instanceof THREE.MeshStandardMaterial)) return;
    // The master has extruded commercial-board lettering merged into
    // batches. The replacement signs and speed displays share a new atlas.
    if (surface.name === 'Court line paint' && name !== 'Regulation_line_markings') {
      mesh.layers.disableAll();
    }
    const shade = /Moulded polypropylene .* (\d)$/.exec(surface.name);
    if (shade) {
      const index = Number(shade[1]) - 1;
      if ((style === 'diamond-stadium' || style === 'sydney-open' || style === 'harbour-arena' || style === 'pacific-arena'
        || style === 'pacific-bowl' || style === 'pavilion-indoor'
        || style === 'glasgow-indoor'
        || style === 'iberian-indoor' || style === 'metropolitan-open' || style === 'bay-stadium'
        || style === 'steppe-indoor' || style === 'lagoon-arena' || style === 'lotus-stadium')
        && mesh instanceof THREE.InstancedMesh) seatBands(mesh, style, index, paint.seats[index]);
      else surface.color.setHex(paint.seats[index]);
    }
    if (mesh.userData.arenaPart === 'perimeterWall' || mesh.userData.arenaPart === 'lowBoards') {
      surface.color.setHex(paint.wall);
    } else if (/^Tier_\d_aisle_steps/.test(name)) {
      surface.color.setHex(paint.step);
      surface.emissive.setHex(paint.glow);
    } else if (/^Tier_\d_(precast_terraces|riser_faces)/.test(name)) {
      surface.color.setHex(paint.terrace);
    } else if (surface.name === 'Galvanised roof steel') {
      surface.color.setHex(paint.steel);
    }
  });
}

// The illuminated edges, step markers and court boards share a single draw.
// Keep the brightest strips above ball height and clear of the access lanes.
function finalsLighting(root: THREE.Group, trim: VenueTrim, compact: boolean) {
  const light = new VenueTrim();
  const mid = bowl.tiers[1].start;
  band(trim, mid - .29, 13.90, .22, .92, 0x101d37);
  band(light, mid - .43, 13.90, .08, .75, 0x102b9e);
  band(light, mid - .47, 13.59, .07, .079, 0x23acff);
  band(light, mid - .47, 14.24, .07, .092, 0x3259ff);
  band(light, rim - .24, 25.82, .12, .25, 0x255de9);
  band(light, -.31, 2.46, .07, .074, 0x275aca);
  for (let aisle = 0; aisle < 32; aisle++) {
    for (const { start, rows, rise, base } of bowl.tiers) {
      for (let i = 0; i < rows; i += compact ? 3 : 2) {
        if (start && i < 4 && (aisle % 8 === 3 || aisle % 8 === 4)) continue;
        const [x, z] = radialPoint(bowl, start + bowl.depth * i, aisle / 32);
        light.block(x, base + i * rise + .21, z, .086, .068, .086, 0x79bbff);
      }
    }
    // Segmented light blades break up long glancing views down the ribbon.
    const count = compact ? 2 : 5;
    for (let i = 0; i < count; i++) {
      const t = (aisle + .07 + i * .044) / 32;
      const [x, z] = radialPoint(bowl, mid - .57, t);
      const [u, v] = radialPoint(bowl, mid - .57, t + .001);
      light.beam([x, 13.67, z], [u, 14.16, v], .064, .113, i === 0 ? 0xa4f3ff : 0x438dff);
    }
  }
  for (const side of signs) {
    for (const z of [-bowl.access.z, bowl.access.z]) {
      light.block(side * 14.08, 2.26, z, .048, .058, 2.68, 0x3887ff);
    }
  }
  light.install(root, false, 'Blue LED ribbons and aisle lights');
}

export function dressArena(root: THREE.Group, trim: VenueTrim, style: HardArena, compact: boolean,
  fixtures: FixtureUniforms) {
  finishes(root, style);
  // The two GLB fixture nodes are side references for its retractable
  // roof. Use four anchors coincident with the new rig's actual banks.
  root.traverse(node => {
    if (node.userData.role === 'venue-light') delete node.userData.role;
  });
  for (const sx of signs) for (const sz of signs) {
    const key = new THREE.Object3D();
    key.name = 'Court light bank';
    key.userData.role = 'venue-light';
    key.userData.intensity = finishesByArena[style].intensity;
    key.position.fromArray(courtBanks[style](sx, sz));
    root.add(key);
  }
  if (style === 'london-indoor' || style === 'petal-stadium') tourLighting(root, trim, style, compact, band);
  else if (style === 'harbour-arena') harbourGallery(root, trim, compact, band);
  else if (style === 'iberian-indoor') iberianGallery(root, trim, compact, band);
  else if (style === 'capital-hard') capitalGallery(trim, compact, band);
  else if (style === 'vienna-indoor' || style === 'rotterdam-indoor') hallGallery(root, trim, style, compact, band);
  else if (style === 'basel-indoor' || style === 'paris-indoor') indoorGallery(root, trim, style, compact, band);
  else if (style === 'island-arena' || style === 'canopy-arena') tropicalGallery(trim, style, compact, band);
  else if (style === 'oasis-arena') oasisGallery(trim, compact, band);
  else if (style === 'riverbank-arena') riverbankGallery(trim, compact, band);
  else if (style === 'melbourne-green') melbourneGallery(root, trim, compact, band);
  else if (style === 'adelaide-hard') adelaideGallery(trim, compact, band);
  else if (style === 'queens-grandstand') queensGallery(trim, compact, band);
  else if (style === 'los-angeles-hard') campusGallery(trim, compact, band);
  else if (style === 'sydney-open') sydneyGallery(trim, compact, band);
  else if (style === 'houston-hard') houstonGallery(root, trim, compact, band);
  else if (style === 'steppe-indoor') steppeGallery(root, trim, compact, band);
  else if (style === 'arch-indoor') archGallery(root, trim, compact, band);
  else if (style === 'nordic-indoor' || style === 'nordic-charcoal' || style === 'bluff-indoor')
    clubHallGallery(root, trim, compact, band, style === 'bluff-indoor');
  else if (style === 'pavilion-indoor' || style === 'valley-indoor')
    exhibitionGallery(root, trim, compact, band, style);
  else if (style === 'exhibition-black') exhibitionBlackGallery(root, trim, compact, band);
  else if (style === 'neva-indoor') nevaGallery(root, trim, compact, band);
  else if (style === 'antwerp-indoor') antwerpGallery(root, trim, compact, band);
  else if (style === 'marseille-indoor' || style === 'metz-indoor') frenchGallery(root, trim, compact, band, style);
  else if (style === 'cologne-indoor') cologneGallery(root, trim, compact, band);
  else if (style === 'sofia-indoor' || style === 'malaga-indoor') internationalGallery(root, trim, compact, band, style);
  else if (style === 'belgrade-indoor') belgradeGallery(root, trim, compact, band);
  else if (style === 'nis-indoor') nisGallery(root, trim, compact, band);
  else if (style === 'trier-indoor') trierGallery(root, trim, compact, band);
  else if (style === 'glasgow-indoor' || style === 'birmingham-indoor') teamGallery(root, trim, compact, band, style);
  else if (style === 'milan-indoor') milanGallery(root, trim, compact, band);
  else if (style === 'lake-indoor') lakeGallery(root, trim, compact, band, false);
  else if (style === 'bay-stadium' || style === 'bay-blue') bayGallery(trim, compact, band, style === 'bay-blue');
  else if (style === 'lagoon-arena') lagoonGallery(trim, compact, band);
  else if (style === 'lotus-stadium') lotusGallery(trim, compact, band);
  else if (style === 'maple-arena' || style === 'park-arena' || style === 'dune-arena' || style === 'pacific-arena'
    || style === 'metropolitan-hard' || style === 'metropolitan-open' || style === 'pacific-bowl') {
    // All non-court lamps share one small opaque batch. Fade from
    // reflected daylight to lit windows with the same clock as the rig.
    const lamps = new VenueTrim();
    if (style === 'dune-arena') duneGallery(trim, lamps, compact, band);
    else if (style === 'pacific-arena') pacificGallery(trim, lamps, compact, band);
    else if (style === 'pacific-bowl') pacificBowlGallery(trim, lamps, compact, band);
    else if (style === 'metropolitan-hard' || style === 'metropolitan-open') metropolitanGallery(trim, lamps, compact, band, style);
    else summerGallery(trim, lamps, style, compact, band);
    const windows = lamps.install(root, false, 'Gallery and skyline lamps')!;
    windows.onBeforeRender = () => {
      windows.material.color.setScalar(.20 + .80 * Math.min(1, fixtures.fixtureLevel.value));
    };
  } else if (style === 'diamond-stadium') diamondGallery(root, trim, compact, band);
  else if (style === 'river-arena') riverTrim(trim, compact, band);
  else if (style === 'indoor-finals') finalsLighting(root, trim, compact);
  else {
    // Continuous shaded club gallery between the two banks of seats.
    const mid = bowl.tiers[1].start;
    band(trim, mid - .44, 13.82, .26, .45, teal);
    band(trim, mid - .45, 14.06, .28, .08, stone);
    band(trim, mid - .73, 13.62, 1.25, .17, 0xb7a491);
    band(trim, mid - 1.39, 13.39, .12, .43, teal);
    band(trim, -.31, 2.47, .08, .24, teal);
    for (let i = 0; i < 64; i++) {
      const [x, z] = radialPoint(bowl, mid - .5, i / 64);
      trim.block(x, 12.73, z, .15, 1.86, .15, 0x40574f);
    }
    for (const k of signs) for (const side of signs) {
      // Sun shades above the tunnel mouths. The lane below stays clear.
      trim.block(side * 13.9, 2.34, k * bowl.access.z, 1.05, .14, 3.46, 0x587364);
      trim.block(side * 13.36, 2.26, k * bowl.access.z, .05, .23, 3.46, teal);
    }
  }
}

/** A closed acoustic ceiling above three-chord trusses. No second shadow
 * map, no transmissive material, and no lights beyond the four court keys. */
export function finalsRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  roof.block(0, 31.37, 0, 104.4, .66, 122.5, 0x172139);
  band(roof, rim + 2.7, 28.23, .56, 5.78, 0x142138);
  band(roof, rim - .52, 26.45, 2.1, .55, graphite);
  for (let i = -12; i <= 12; i++) roof.block(i * 4, 30.89, 0, .136, .39, 118, graphite);
  for (let iz = -5; iz <= 5; iz++) {
    const z = iz * 11.2;
    const half = Math.min(51, 6.3 + Math.sqrt(45.2 ** 2 - Math.max(0, Math.abs(z) - 15.3) ** 2));
    roof.block(0, 30.94, z, half * 2, .32, .41, graphite);
    for (const s of signs) {
      const front = z + s * .58;
      roof.block(0, 28.46, front, half * 2, .24, .21, steel);
      const bays = compact ? 8 : 14;
      for (let n = 0; n < bays; n++) {
        const x = half * (n * 2 / bays - 1), width = half * 2 / bays;
        roof.beam([x, 28.46, front], [x + width / 2, 31, z], .127, .117, steel);
        roof.beam([x + width / 2, 31, z], [x + width, 28.46, front], .127, .117, steel);
        if (!compact && s > 0) roof.block(x, 28.46, z, .11, .12, 1.18, steel);
      }
    }
  }
  for (const side of signs) {
    const x = 17 * side;
    for (const dx of [-.45, .45]) {
      for (let i = -3; i <= 3; i++) roof.block(x + dx, 25.35, 11.2 * i, .082, 6.24, .085, steel);
      for (const y of [21.94, 22.95]) roof.block(x + dx, y, 0, .15, .15, 68, steel);
      for (let n = -14; n < 14; n++) {
        const low = n % 2 === 0;
        roof.beam([x + dx, low ? 21.94 : 22.95, n * 2.41], [x + dx, low ? 22.95 : 21.94, (n + 1) * 2.41], .11, .1, steel);
      }
    }
    // A crosshead carries the two scoreboard suspension rods at each
    // end. Tie the crosshead into the nearest transverse roof truss.
    roof.block(0, 27.4, side * 38.3, 7.37, .34, .59, graphite);
    for (const k of signs) {
      const x = 2.65 * k;
      roof.block(x, 29.21, side * 38.3, .16, 3.75, .16, steel);
      roof.beam([x, 27.4, side * 38.3], [k * 4, 28.46, side * 34.18], .18, .18, steel);
    }
    const z = side * 34;
    roof.block(0, 22.14, z, 35, .66, 1.2, graphite);
    for (let i = -2; i <= 2; i++) {
      const x = i * 6.2;
      roof.block(x, 25.41, z, .083, 6.33, .084, steel);
      panel([x + side * 2.08, 21.92, z - side * .61], [x - side * 2.08, 22.36, z - side * .61]);
    }
    for (let i = -4; i <= 4; i++) {
      const z = i * 7.75;
      roof.block(x, 21.58, z, 1.03, .69, 4.36, graphite);
      for (const dz of [-1.93, 1.93]) roof.block(x, 21.92, z + dz, 1.14, .18, .11, steel);
      panel([x - side * .53, 21.34, z - 2.07 * side], [x - side * .53, 21.82, z + 2.07 * side], 4.9, 2);
    }
  }
}

/** Low sun hoods, raked hospitality boxes and four open lighting bridges
 * leave uninterrupted sky above centre court. */
export function desertRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  band(roof, rim + 1.18, 26.51, 3.39, .43, stone);
  band(roof, rim - .67, 26.42, .32, .54, teal);
  for (const side of signs) {
    // End wall beneath the fixed video display, plus two flanking canopies.
    roof.block(0, 26.64, 57.57 * side, 10.3, .64, 1.19, teal);
    for (const sx of signs) {
      const x = 30.8 * sx, z = 50.2 * side;
      const along = (t: number, y: number, offset: number): Point =>
        [x + sx * (.82 * t - .572 * offset), y, z + side * (-.572 * t - .82 * offset)];
      // Twin poles maintain a gap for the hospitality deck underneath.
      for (const k of signs) {
        roof.beam(along(k * 3.5, 25.34, 0), along(k * 3.5, 34.58, 0), .32, .36, 0xb8beb5, true);
        roof.beam(along(k * 3.5, 26.72, 0), along(k * 3.5, 30.1, 1.7), .19, .18, steel);
        roof.beam(along(k * 3.5, 30.1, 1.7), along(k * 3.5, 30.1, 0), .19, .18, steel);
      }
      for (const height of [31.65, 33.18]) {
        roof.beam(along(-5.2, height, .18), along(5.2, height, .18), .65, 1.11, graphite, true);
        for (const k of signs) {
          const front = sx * side;
          const lo = k * 2.57 - front * 2.36, hi = k * 2.57 + front * 2.36;
          roof.beam(along(lo, height, .51), along(hi, height, .51), .04, .92, 0x6b756e, true);
          for (let i = 0; i < 8; i++) {
            const t = lo + (hi - lo) * (i + .5) / 8;
            roof.beam(along(t - .25, height, .536), along(t + .25, height, .536), .021, .76, 0xdfdfcd);
          }
          panel(along(hi, height - .46, .55), along(lo, height + .46, .55));
        }
      }
    }
    // The end returns are shorter than the shaded side grandstands.
    for (const [x, z, span, end] of [[48.78, 0, 40, 0], [0, 57.95, 22, 1]]) {
      const line = (t: number, y: number, depth = 0): Point => end
        ? [t, y, side * (z - depth)] : [side * (x - depth), y, t];
      const w = span / 2;
      const beam = (y: number, depth: number, width: number, height: number, color: number) =>
        roof.beam(line(-w, y, depth), line(w, y, depth), width, height, color, true);
      beam(27.98, -1.41, 2.04, 2.65, 0x2b4547);
      beam(29.44, 1.04, 7.61, .29, stone);
      beam(29.19, 4.83, .25, .63, teal);
      beam(29.54, 4.87, .16, .085, 0xefe7d7);
      const bays = end ? 8 : 14;
      for (let i = 0; i <= bays; i++) {
        const t = -w + span * i / bays;
        if (end && Math.abs(t) < 4) continue;
        roof.beam(line(t, 26.66), line(t, 29.42), .15, .18, stone);
        roof.beam(line(t, 28.16), line(t, 29.25, 4.68), .105, .135, stone);
        if (!compact && i < bays && (!end || Math.abs(t + span / (2 * bays)) > 4.25)) {
          roof.beam(line(t + .11, 27.48), line(t + span / bays - .11, 27.48), .12, 1.58, i % 3 ? 0x385961 : 0x425865);
        }
      }
    }
  }
}
