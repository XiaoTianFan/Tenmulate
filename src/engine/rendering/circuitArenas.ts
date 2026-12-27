import * as THREE from 'three';
import type { ArenaStyle } from '../../domain/environment';
import { radialPoint, ring } from './bowlDetails';
import type { LampPanel } from './venueLuminaires';
import { bowls } from './venueSections';
import { VenueTrim, type Point } from './venueTrim';

// All seats, access lanes, the playing slab and the net retain their original
// registration. Only the envelope above the parapets and the finishes change.
const bowl = bowls['hard-open-arena']!;
const signs = [-1, 1];
const graphite = 0x26354a;
const steel = 0x67798e;
const teal = 0x244435;
const stone = 0xc6b7a0;
const rim = bowl.tiers[1].start + bowl.tiers[1].rows * bowl.depth;

function band(trim: VenueTrim, depth: number, y: number, w: number, h: number, color: number) {
  ring(bowl, 'hard-open-arena', depth, ([x1, z1], [x2, z2]) => {
    trim.beam([x1, y, z1], [x2, y, z2], w, h, color);
  });
}

function finishes(root: THREE.Group, indoor: boolean) {
  const seats = indoor ? [0x081d48, 0x112d67, 0x162960, 0x123171] : [0x19372e, 0x154239, 0x1e4736, 0x214338];
  root.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const name = mesh.name;
    if (mesh.userData.arenaPart === 'roof' && !(indoor && name.startsWith('Scoreboard_'))) {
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
    if (shade) surface.color.setHex(seats[Number(shade[1]) - 1]);
    if (mesh.userData.arenaPart === 'perimeterWall' || mesh.userData.arenaPart === 'lowBoards') {
      surface.color.setHex(indoor ? 0x101531 : 0x1f3b32);
    } else if (/^Tier_\d_aisle_steps/.test(name)) {
      surface.color.setHex(indoor ? 0x304788 : stone);
      surface.emissive.setHex(indoor ? 0x08173e : 0x171512);
    } else if (/^Tier_\d_(precast_terraces|riser_faces)/.test(name)) {
      surface.color.setHex(indoor ? 0x152652 : 0x776e5d);
    } else if (surface.name === 'Galvanised roof steel') {
      surface.color.setHex(indoor ? 0x425782 : 0x8f9891);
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

export function dressArena(root: THREE.Group, trim: VenueTrim, style: ArenaStyle, compact: boolean) {
  const indoor = style === 'indoor-finals';
  finishes(root, indoor);
  // The two GLB fixture nodes are side references for its retractable
  // roof. Use four anchors coincident with the new rig's actual banks.
  root.traverse(node => {
    if (node.userData.role === 'venue-light') delete node.userData.role;
  });
  for (const sx of signs) for (const sz of signs) {
    const key = new THREE.Object3D();
    key.name = 'Court light bank';
    key.userData.role = 'venue-light';
    key.userData.intensity = indoor ? 2320 : 14500;
    if (indoor) key.position.set(16.47 * sx, 21.58, 15.5 * sz);
    else key.position.set(30.49 * sx, 32.415, 49.75 * sz);
    root.add(key);
  }
  if (indoor) finalsLighting(root, trim, compact);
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
    // End screens have two hangers reaching 27.29 m above the slab.
    roof.block(0, 27.39, side * 38.3, 8.45, .29, .34, graphite);
    for (const x of [-3.3, 3.3]) {
      roof.block(x, 29.22, side * 38.3, .19, 3.56, .22, steel);
    }
    // Downstage lighting gantries suspended on the two outside truss lines.
    const x = 17 * side;
    for (const dx of [-.45, .45]) {
      for (let i = -3; i <= 3; i++) roof.block(x + dx, 25.35, 11.2 * i, .082, 6.24, .085, steel);
      for (const y of [21.94, 22.95]) roof.block(x + dx, y, 0, .15, .15, 68, steel);
      for (let n = -14; n < 14; n++) {
        const low = n % 2 === 0;
        roof.beam([x + dx, low ? 21.94 : 22.95, n * 2.41], [x + dx, low ? 22.95 : 21.94, (n + 1) * 2.41], .11, .1, steel);
      }
    }
    for (let i = -4; i <= 4; i++) {
      const z = i * 7.75;
      roof.block(x, 21.58, z, 1.03, .69, 4.36, graphite);
      for (const dz of [-1.93, 1.93]) roof.block(x, 21.92, z + dz, 1.14, .18, .11, steel);
      panel([x - side * .53, 21.34, z - 2.07 * side], [x - side * .53, 21.82, z + 2.07 * side], 4.9, 2);
    }
    const z = side * 34;
    roof.block(0, 22.14, z, 35, .66, 1.2, graphite);
    for (let i = -2; i <= 2; i++) {
      const x = i * 6.2;
      roof.block(x, 25.41, z, .083, 6.33, .084, steel);
      panel([x + side * 2.08, 21.92, z - side * .61], [x - side * 2.08, 22.36, z - side * .61]);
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
