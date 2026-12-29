import * as THREE from 'three';
import type { ClayArenaStyle } from '../../domain/environment';
import { ring } from './bowlDetails';
import { FixtureBatch } from './fixtureBatch';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import { retainLowerSeats } from './seatSectors';
import { VenueTrim, type Point } from './venueTrim';
import { installCoast } from './coastalBackdrop';
import { metalTrim, steelBank } from './steelCourt';
import { gardenBank, gardenGallery } from './gardenClub';
import { cableBank, cableGallery } from './cableCanopy';
import { adriaticBank, bavarianBank, clubBleachers, summerClayGallery } from './summerClay';
import { hillBank, hillClay } from './hillClub';
import { rivieraBank, rivieraClub } from './rivieraClub';
import { sevilleBank, sevilleGallery } from './sevilleClay';
import { lakeBank, lakeGallery } from './indoorCourts';
import { classicBank, classicGallery } from './classicClay';
import { plazaBank, plazaGallery } from './iberianRings';
import { jamorGallery, jamorLights, vilasGallery, vilasLights } from './openClayClubs';
import { benidormBank, benidormGallery } from './benidormClay';

const bowl = bowls['clay-sunset-arena']!;
const lower = bowl.tiers[0].rows * bowl.depth;
const upper = bowl.tiers[1].start + bowl.tiers[1].rows * bowl.depth;
const mast = 27.18;
const signs = [-1, 1];
const ivory = 0xe8e3d5, travertine = 0xc8c2b2, slate = 0x434858, green = 0x185539;
const steel = 0x90999e, graphite = 0x323c42;
const upperWorks = /^(Tier_2_|Concourse_|Continuous_hospitality_|Exterior_|Glazed_hospitality_|Hospitality_glazing_|Limestone_exterior_)/;

// These parts share the same plan as the chamfered tiers and access lanes.
function band(trim: VenueTrim, depth: number, y: number, width: number, height: number, color: number) {
  ring(bowl, 'clay-sunset-arena', depth, ([x, z], [u, v]) => {
    trim.beam([x, y, z], [u, y, v], width, height, color);
  });
}

function finishes(root: THREE.Group, style: ClayArenaStyle) {
  const coast = style === 'coastal-clay', metal = style === 'metal-clay' || style === 'blue-clay';
  const garden = style === 'garden-clay', cable = style === 'canopy-clay';
  const bay = style === 'adriatic-clay', park = style === 'bavarian-clay';
  const lake = style === 'lake-clay';
  const classic = style === 'classic-clay';
  const hill = style === 'hill-clay', riviera = style === 'riviera-clay';
  const seville = style === 'seville-04' || style === 'seville-11';
  const madrid = style === 'madrid-ring', valencia = style === 'valencia-ring', temporary = style === 'benidorm-clay';
  const vilas = style === 'buenos-aires-clay', jamor = style === 'estoril-clay';
  const lowerOnly = vilas || jamor || coast || garden || bay || park || lake || classic || hill || riviera || seville || madrid || valencia || temporary;
  const seats = coast ? [0x29714e, 0x34764e, 0x2a6b47, 0x307652]
    : vilas ? [0x245383, 0x1e457b, 0x275392, 0x255183]
    : jamor ? [0x155243, 0x13483c, 0x255548, 0x1b513b]
    : madrid ? [0xb8b7af, 0xbbada1, 0xada39a, 0xa6978b]
    : valencia ? [0xaa9b88, 0x999180, 0xbcb29c, 0xd5cbb2]
    : temporary ? [0x14422e, 0x15503c, 0x143e2c, 0x29543e]
    : hill ? [0x214780, 0x265796, 0x1c4485, 0x1d4383]
    : riviera ? [0x9a332b, 0xab3b26, 0x9c3022, 0xbd3723]
    : seville ? [0x194334, 0x23553c, 0x214134, 0x244d38]
    : classic ? [0x315f59, 0x2e6660, 0x245652, 0x336562]
    : lake ? [0x923132, 0x97342f, 0x8c2c2e, 0x8d3c3f]
    : bay ? [0x689ccc, 0x63a5d8, 0x729dbc, 0x508ec8]
    : park ? [0x1c477d, 0x244783, 0x28579b, 0x3461a3]
    : garden ? [0x17325b, 0x234577, 0x22395b, 0x183968]
    : cable ? [0x28604d, 0x356646, 0x315544, 0x325f49]
    : metal ? [0x606e79, 0x69767d, 0x516270, 0x607586] : [0xc2c1c3, 0xacb2b7, 0xe1dfd8, 0xb0b1bc];
  root.traverse(o => {
    if (o.userData.role === 'venue-light') delete o.userData.role;
    if (!(o instanceof THREE.Mesh)) return;
    if (o.userData.arenaPart === 'roof' || (lowerOnly && upperWorks.test(o.name)) ||
        /^(Original_score|Scoreboard_|Clay_baseline_|Green_baseline_)/.test(o.name)) {
      // Keep ownership for disposal, outside the user's cutaway controls.
      delete o.userData.arenaPart;
      o.visible = false;
      return;
    }
    const mat = o.material;
    if (!(mat instanceof THREE.MeshStandardMaterial)) return;
    if (o.userData.surfaceRole) {
      // Preserve metre-scale skids, court dust, wetness and chalk.
      if (coast) mat.color.setRGB(.94, .94, .80);
      else if (vilas) mat.color.setRGB(.99, .77, .56);
      else if (jamor) mat.color.setRGB(1.09, .81, .62);
      else if (madrid) mat.color.setRGB(.82, .73, .54);
      else if (valencia) mat.color.setRGB(.91, .6, .51);
      else if (temporary) mat.color.setRGB(1.08, .93, .75);
      else if (hill) mat.color.setRGB(.86, .94, .56);
      else if (riviera) mat.color.setRGB(.99, 1.16, .71);
      else if (seville) mat.color.setRGB(.98, .84, .68);
      else if (classic) mat.color.setRGB(.98, .81, .68);
      else if (lake) mat.color.setRGB(.85, .79, .73);
      else if (bay) mat.color.setRGB(.98, .92, .77);
      else if (park) mat.color.setRGB(.93, .66, .58);
      else if (style === 'blue-clay') mat.color.setScalar(1);
      else if (metal) mat.color.setRGB(.79, .72, .72);
      else if (garden) mat.color.setRGB(.91, .69, .52);
      else if (cable) mat.color.setRGB(.89, .87, .78);
      else mat.color.setRGB(.89, .81, .79);
    } else if (metal && o.userData.arenaPart === 'perimeterWall') {
      // The separately finished perimeter is a light-emitting board.
      // Posts and bench cushions retain a dark finish.
      mat.color.setHex(style === 'blue-clay' ? 0x2fc3eb : 0x12d8df);
      mat.emissive.setHex(style === 'blue-clay' ? 0x002f4a : 0x003b42);
    } else if (o.userData.arenaPart === 'perimeterWall' || mat.name === 'Forest green court padding') {
      mat.color.setHex(coast ? 0x1e6845 : metal ? 0x213449 : garden ? 0x163668 : cable ? 0x192644
        : vilas ? 0x183568 : jamor ? 0x223c46
        : classic ? 0x68aba0 : madrid || valencia || temporary ? 0x123f2a
        : hill ? 0x1d4082 : riviera ? 0x343c79 : seville ? 0x104331
        : lake ? 0x123c30 : bay ? 0x174c9f : park ? 0x19285c : 0x555868);
    } else if (o instanceof THREE.InstancedMesh && mat.name.startsWith('Laminated ash seating')) {
      if (lowerOnly) retainLowerSeats(o, bowl.tiers[1].base);
      const paint = seats[Number(mat.name.at(-1)) - 1] ?? ivory;
      if (riviera) {
        // Red sideline bleachers, blue ends. Store the colours on the
        // same instances used for frustum culling and audience placement.
        const transform = new THREE.Matrix4(), blue = new THREE.Color(0x234981), red = new THREE.Color(paint);
        mat.color.setScalar(1);
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, transform);
          const m = transform.premultiply(o.matrixWorld).elements;
          o.setColorAt(i, Math.abs(m[14]) - Math.abs(m[12]) > 11 ? blue : red);
        }
      } else mat.color.setHex(paint);
    } else if (lake && /^Tier_1_(precast_terraces|riser_faces)/.test(o.name)) {
      mat.color.setHex(0x513c39);
    } else if (/^Tier_.*treads$/.test(o.name)) {
      mat.color.setHex(coast ? 0xebdec4 : 0xc1c4cb);
    } else if (mat.name === 'Off-white line tapes and wordmarks' && !/^(White_net|Regulation_)/.test(o.name)) {
      o.layers.disableAll();
    }
  });
}

// Alternating banks of geraniums and ivory flowers, planted outside the
// sideline rails. The irregular leaf cards and petals share one draw.
function flowers(root: THREE.Group, trim: VenueTrim, compact: boolean, style: ClayArenaStyle) {
  const blue = style === 'blue-clay', metal = style === 'metal-clay' || blue, garden = style === 'garden-clay';
  const bed = new FixtureBatch();
  const count = compact ? 32 : 57;
  for (const k of signs) for (const s of signs) for (let row = 0; row < 3; row++) {
    const x = (bowl.x - .35) * k, z = s * (2.7 + row * 6.12);
    trim.block(x, 2.48, z, .46, .25, 5.77, slate);
    trim.block(x, 2.61, z, .41, .10, 5.74, 0x344a30);
    const red = !garden && (metal || k * s * (row === 1 ? -1 : 1) > 0);
    for (let i = 0; i < count; i++) {
      const u = x + .123 * Math.sin(i * 16.8), v = z + 5.52 * ((i + .5) / count - .5);
      const h = 2.77 + .067 * Math.sin(i * 17);
      bed.panel([u, 2.53, v], [u, 2.58, v - .21], [u - k * .14, h + .04, v - .11], [u, h, v + .13],
        i % 3 ? 0x496136 : 0x637c40, .42);
      const flower = blue ? (i % 3 ? 0xf9c82d : 0xff992b)
        : red ? (i % 3 ? 0xe51c2d : 0xff593e) : (i % 3 ? 0xfff3cd : 0xffdddf);
      bed.panel([u - .057, h, v - .049], [u, h - .086, v + .117],
        [u + .009, h + .069, v + .14], [u + .09, h + .073, v - .046], flower, .7);
      bed.panel([u - .079, h + .024, v + .132], [u - .095, h, v - .06],
        [u + .127, h + .047, v - .068], [u + .113, h + .026, v + .119], flower, .87);
    }
  }
  if (metal) for (const k of signs) {
    // Red flowers along the end padding and pale blooms on the loge
    // partitions. Leave the 6 m aisle crossings between boxes clear.
    for (const row of [0, 4, 8]) {
      // Keep the loge planters on the riser between two seat backs.
      const z = k * (bowl.z + row * bowl.depth + (row ? .04 : -.31));
      const y = bowl.tiers[0].base + row * bowl.tiers[0].rise + (row ? .65 : .08);
      const bays = row ? 2 : 1;
      for (let i = -bays; i < bays; i++) {
        const x = (i + .5) * 6;
        trim.block(x, y - .26, z, 5.11, .64, .21, row ? 0x727e84 : slate);
        trim.block(x, y + .06, z, 5.12, .14, .30, 0x344a30);
        for (let j = 0; j < count; j++) {
          const u = x + ((j + .5) / count - .5) * 4.96;
          const h = y + .16 + .047 * Math.sin(j * 16.87);
          const c = blue ? (j % 4 ? 0xfbbe2a : 0x79a344)
            : row ? (j % 4 ? 0xfdf7e6 : 0x80955a) : (j % 4 ? 0xef2538 : 0x739046);
          bed.panel([u - .09, h - .08, z - k * .19], [u + .092, h - .09, z - k * .2],
            [u + .045, h + .08, z], [u - .114, h + .06, z + k * .06], c, .93);
        }
      }
    }
  }
  bed.addTo(root, 'Courtside planters');
}

function coastalTerrace(trim: VenueTrim, compact: boolean) {
  // Turn the first concourse into a walk with an open ocean-facing rail.
  band(trim, lower + 1.04, 11.33, 3, .32, travertine);
  band(trim, lower + 1.82, 5.51, 1.33, 11.62, 0xc6ae93);
  band(trim, lower + 2.32, 11.91, .17, .95, green);
  band(trim, lower + 2.32, 12.44, .18, .094, ivory);
  band(trim, lower - .35, 11.99, .13, .69, green);
  band(trim, lower - .35, 12.36, .15, .08, ivory);
  for (const y of [1.34, 6.51, 10.83]) band(trim, lower + 2.45, y, .47, .34, ivory);
  ring(bowl, 'clay-sunset-arena', lower + 2.56, ([x, z], [u, v]) => {
    const bays = Math.ceil(Math.hypot(x - u, z - v) / 6);
    for (let i = 0; i < bays; i++) {
      const t = i / bays;
      trim.block(x + (u - x) * t, 5.54, z + (v - z) * t, .56, 11.12, .56, ivory);
    }
  });
  for (const k of signs) for (const end of [false, true]) {
    const line = (t: number, y: number, d: number): Point => end
      ? [t, y, k * (bowl.z + lower + d)] : [k * (bowl.x + lower + d), y, t];
    const bays = end ? 3 : 5;
    for (let i = -bays; i <= bays; i++) {
      const t = 5.57 * i;
      if (!i && end) continue;
      const frame = (y: number, d: number, w: number, h: number, color: number) =>
        trim.beam(line(t - 2.74, y, d), line(t + 2.74, y, d), w, h, color, true);
      const a = 2.62;
      frame(12.52, 1.81, .18, 2.13, 0x3b5860);
      frame(11.97, -.52, .18, .96, green);
      frame(12.46, -.54, .24, .09, ivory);
      for (const s of signs) {
        trim.beam(line(t + s * a, 11.4, -.32), line(t + s * a, 14.03, -.32), .093, .093, ivory);
        trim.beam(line(t + s * a, 11.4, 1.79), line(t + s * a, 14.56, 1.79), .18, .18, travertine);
        trim.beam(line(t + s * a, 13.21, -.32), line(t + s * a, 13.53, -1.91), .092, .081, steel);
      }
      // Sloping canvas awnings with a short striped valance.
      const stripes = compact ? 9 : 13;
      const span = 5.49 / stripes;
      for (let j = 0; j < stripes; j++) {
        const u = t - 2.745 + span * (j + .5), color = j % 2 ? 0x267951 : ivory;
        trim.beam(line(u, 14.55, 2.07), line(u, 13.63, -1.95), span, .105, color, true);
        trim.beam(line(u - span / 2, 13.51, -1.95), line(u + span / 2, 13.51, -1.95), .05, .26, color);
      }
    }
  }
}

export function dressClayArena(root: THREE.Group, trim: VenueTrim, style: ClayArenaStyle, compact: boolean) {
  const coast = style === 'coastal-clay', metal = style === 'metal-clay' || style === 'blue-clay';
  const garden = style === 'garden-clay', cable = style === 'canopy-clay';
  const bay = style === 'adriatic-clay', park = style === 'bavarian-clay';
  finishes(root, style);
  for (const sx of signs) for (const sz of signs) {
    const key = new THREE.Object3D();
    key.name = 'Court light bank';
    key.userData.role = 'venue-light';
    key.userData.intensity = coast ? 8600 : metal ? 5900 : garden ? 9050 : cable ? 7700
      : style === 'buenos-aires-clay' ? 12600 : style === 'estoril-clay' ? 8420
      : style === 'hill-clay' ? 13400 : style === 'riviera-clay' ? 9200
      : style === 'seville-04' ? 1860 : style === 'seville-11' ? 1610
      : style === 'classic-clay' ? 15700
      : style === 'madrid-ring' ? 14700 : style === 'valencia-ring' ? 13000 : style === 'benidorm-clay' ? 17300
      : bay ? 11800 : park ? 8760 : style === 'lake-clay' ? 1930 : 13750;
    if (coast) key.position.set((mast - .35) * sx, 21.63, (mast + 10.65) * sz);
    else if (style === 'buenos-aires-clay') key.position.fromArray(vilasLights.bank(sx, sz));
    else if (style === 'estoril-clay') key.position.fromArray(jamorLights.bank(sx, sz));
    else if (style === 'hill-clay') key.position.fromArray(hillBank(sx, sz));
    else if (style === 'riviera-clay') key.position.fromArray(rivieraBank(sx, sz));
    else if (style === 'seville-04' || style === 'seville-11') key.position.fromArray(sevilleBank(sx, sz, style));
    else if (style === 'classic-clay') key.position.fromArray(classicBank(sx, sz));
    else if (style === 'madrid-ring' || style === 'valencia-ring') key.position.fromArray(plazaBank(sx, sz, style));
    else if (style === 'benidorm-clay') key.position.fromArray(benidormBank(sx, sz));
    else if (metal) key.position.fromArray(steelBank(sx, sz));
    else if (garden) key.position.fromArray(gardenBank(sx, sz));
    else if (cable) key.position.fromArray(cableBank(sx, sz));
    else if (bay) key.position.fromArray(adriaticBank(sx, sz));
    else if (park) key.position.fromArray(bavarianBank(sx, sz));
    else if (style === 'lake-clay') key.position.fromArray(lakeBank(sx, sz));
    else key.position.set(43.6 * sx, 28.12, 26 * sz);
    root.add(key);
  }
  if (style === 'buenos-aires-clay' || style === 'estoril-clay') {
    if (style === 'buenos-aires-clay') vilasGallery(trim, compact, band);
    else jamorGallery(trim, compact, band);
    return { ...bowl, tiers: bowl.tiers.slice(0, 1) };
  }
  if (style === 'hill-clay' || style === 'riviera-clay') {
    clubBleachers(trim, compact, band, style === 'hill-clay' ? 0x1e4485 : 0x334881);
    if (style === 'hill-clay') hillClay(trim, compact);
    else rivieraClub(trim, compact);
    return { ...bowl, tiers: bowl.tiers.slice(0, 1) };
  }
  if (style === 'madrid-ring' || style === 'valencia-ring' || style === 'benidorm-clay') {
    if (style === 'benidorm-clay') benidormGallery(trim, compact, band);
    else plazaGallery(trim, compact, band, style);
    return { ...bowl, tiers: bowl.tiers.slice(0, 1) };
  }
  if (style === 'seville-04' || style === 'seville-11') {
    sevilleGallery(trim, compact, band, style);
    return { ...bowl, tiers: bowl.tiers.slice(0, 1) };
  }
  if (style === 'lake-clay') {
    lakeGallery(root, trim, compact, band, true);
    return { ...bowl, tiers: bowl.tiers.slice(0, 1) };
  }
  if (bay || park) {
    summerClayGallery(trim, compact, band, bay);
    return { ...bowl, tiers: bowl.tiers.slice(0, 1) };
  }
  if (style === 'classic-clay') {
    classicGallery(trim, compact, band);
    flowers(root, trim, compact, style);
    return { ...bowl, tiers: bowl.tiers.slice(0, 1) };
  }
  band(trim, -.26, 2.30, .12, .36, coast ? green : garden ? 0x182c55 : cable ? 0xa53031 : slate);
  if (coast) {
    coastalTerrace(trim, compact);
    for (const sx of signs) for (const sz of signs) {
      trim.block(mast * sx, 11.71, (mast + 11) * sz, .78, .47, .78, travertine);
      trim.block(mast * sx, 13.71, (mast + 11) * sz, .33, 3.70, .33, ivory);
    }
    installCoast(root, compact);
    return { ...bowl, tiers: bowl.tiers.slice(0, 1) };
  }
  if (cable) {
    cableGallery(trim, compact, band);
    return bowl;
  }
  flowers(root, trim, compact, style);
  if (garden) {
    gardenGallery(root, trim, compact, band);
    return { ...bowl, tiers: bowl.tiers.slice(0, 1) };
  }
  if (metal) {
    metalTrim(trim, compact);
    band(trim, lower - .56, 13.85, .97, .53, 0x8999a3);
    band(trim, lower - 1.06, 13.68, .13, .19, 0x263a44);
    band(trim, lower - .37, 11.82, .17, .42, 0x707e88);
    return bowl;
  }
  // Keep the broad upper promenade grounded in cutaway and aerial views.
  trim.block(0, -.47, 0, 188, .45, 211, 0x557150);
  trim.block(0, -.26, 0, 120, .18, 141, 0xcac6ba);
  for (const k of signs) {
    trim.block(0, -.15, k * 70, 181, .083, 3.95, ivory);
    trim.block(k * 59, -.15, 0, 3.95, .083, 201, ivory);
    for (let j = -5; j <= 5; j++) {
      trim.block(k * 65.7, .32, j * 11, 5.5, 1.08, 10.42, 0x637e4c);
      trim.block(j * 10.08, .32, k * 76.5, 9.58, 1.08, 5.5, 0x637e4c);
    }
  }
  band(trim, lower - .52, 13.89, .87, .44, ivory);
  band(trim, lower - 1, 13.74, .136, .25, travertine);
  band(trim, lower - .37, 11.78, .17, .38, 0xb8b7b3);
  for (const k of signs) for (const s of signs) {
    const z = bowl.access.z * s;
    trim.block(k * 11.86, 2.32, z, .31, .16, 3.36, ivory);
    trim.block(k * 11.74, 2.20, z, .17, .11, 3.36, slate);
  }
  return bowl;
}

/** An uncovered bowl with an inset twin-chord lighting ring. Each truss
 * follows the rake of the chamfer while the court stays open to daylight. */
export function romanRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  band(roof, upper + .69, 26.57, 2.64, .36, ivory);
  band(roof, upper - .64, 26.49, .15, .38, slate);
  band(roof, upper - 2.65, 27.55, .34, .23, steel);
  band(roof, upper - 2.65, 28.77, .39, .24, ivory);
  ring(bowl, 'clay-sunset-arena', upper - 2.65, ([x, z], [u, v]) => {
    const bays = Math.ceil(Math.hypot(x - u, z - v) / (compact ? 5.7 : 3.9));
    const point = (t: number, h: number, d = 0): Point => {
      const l = Math.hypot(x - u, z - v);
      return [x + (u - x) * t / bays + d * (z - v) / l, h, z + (v - z) * t / bays + d * (u - x) / l];
    };
    for (let i = 0; i < bays; i++) {
      roof.beam(point(i, 27.54), point(i + .5, 28.79), .12, .12, steel);
      roof.beam(point(i + .5, 28.79), point(i + 1, 27.54), .12, .12, steel);
      if (i % 2) continue;
      roof.beam(point(i, 26.64, 3.12), point(i, 28.8), .24, .26, ivory);
      roof.beam(point(i, 26.64, 3.12), point(i, 27.55), .21, .18, steel);
    }
  });
  for (const s of signs) for (const end of [false, true]) {
    const line = (t: number, y: number, d: number): Point => end
      ? [t, y, s * (bowl.z + upper - d)] : [s * (bowl.x + upper - d), y, t];
    const count = end ? 2 : 3;
    for (let i = -count; i <= count; i++) {
      const t = i * (end ? 10 : 26 / 3);
      const dx = 2.71 * (end ? -s : s);
      roof.beam(line(t - 2.85, 28.12, 3.04), line(t + 2.85, 28.12, 3.04), .69, 1.06, graphite, true);
      for (let j = -4; j <= 4; j++) {
        const a = t + .61 * j;
        roof.beam(line(a - .26, 28.12, 3.40), line(a + .26, 28.12, 3.40), .043, .79, ivory);
      }
      panel(line(t - dx, 27.71, 3.44), line(t + dx, 28.53, 3.44));
    }
  }
}

/** Short freestanding corner masts, with the crossarm tucked behind the
 * lenses. Keep the coast and hillside open between the four lamp banks. */
export function coastalRoof(roof: VenueTrim, compact: boolean, panel: LampPanel) {
  for (const sx of signs) for (const sz of signs) {
    const at = (t: number, h: number, d = 0): Point =>
      [sx * (mast + (t - d) * Math.SQRT1_2), h, sz * (mast + 11 - (t + d) * Math.SQRT1_2)];
    roof.beam(at(0, 15.51), at(0, 22.7), .28, .29, ivory, true);
    roof.beam(at(-2.5, 20.62), at(2.5, 20.62), .22, .25, steel);
    for (const k of signs) {
      roof.beam(at(0, 19.02), at(k * 2.32, 20.62), .13, .13, steel);
      roof.beam(at(k * 2.25, 20.62), at(k * 2.25, 22.58), .099, .083, steel);
    }
    for (const h of [21.16, 22.1]) {
      roof.beam(at(-2.74, h, .18), at(2.74, h, .18), .52, .87, graphite, true);
      const cells = compact ? 6 : 10;
      for (let i = 0; i < cells; i++) {
        const x = -2.58 + (i + .5) * 5.16 / cells, w = 2.39 / cells;
        roof.beam(at(x - w, h, .46), at(x + w, h, .46), .038, .68, ivory);
      }
      const t = sx * sz * 2.58;
      panel(at(t, h - .34, .49), at(-t, h + .34, .49), 4.6, 2);
    }
  }
}
