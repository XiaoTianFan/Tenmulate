import * as THREE from 'three';
import type { VenueId } from '../../domain/environment';
import type { CourtOcclusion } from './courtOcclusion';
import type { FixtureBatch, Point } from './fixtureBatch';

const finishes = {
  'timber-hall': { pad: 0x253f60, binding: 0x49617d, edge: 0xb37e4f, mark: 0xd2b994 },
  'clay-stadium': { pad: 0x22504d, binding: 0x486863, edge: 0xb57255, mark: 0xdbb698 },
  'covered-grass-arena': { pad: 0x164732, binding: 0x39614a, edge: 0xb4ab80, mark: 0xcfc8a9 },
};
type Finish = typeof finishes['timber-hall'];
const sides = [-1, 1];
const rubber = 0x151e24, steel = 0x46565d;

// The top covers are part of the hall architecture. Fit the fabric below
// them, retaining both the 2 m weld spacing and the gaps at the stairs.
function binding(batch: FixtureBatch, finish: Finish, sign: number, end: boolean, a: number, b: number) {
  const h = end ? 1.32 : 1.04;
  const p = (u: number, y: number, depth: number): Point =>
    end ? [u, y, sign * (21.30 - depth)] : [sign * (12.06 - depth), y, u];
  const fold = (y: number, depth: number, v: number, d: number, color: number, shade: number) => {
    batch.panel(p(a, y, depth), p(b, y, depth), p(b, v, d), p(a, v, d), color, shade, 1);
  };
  // A rubber lip meets the floor, with a recessed seam above it.
  fold(0, .053, .072, .042, rubber, .46);
  fold(.072, .042, .092, .019, finish.binding, .67);
  fold(.092, .019, .127, .006, rubber, .74);
  fold(h - .105, .004, h - .075, .021, finish.pad, .46);
  fold(h - .075, .021, h - .048, .024, finish.binding, .81);
  fold(h - .048, .024, h - .021, .019, finish.edge, .82);
  fold(h - .021, .019, h - .019, .002, finish.pad, .75);
  // Rolled returns at the exposed ends, clear of the aisle.
  for (const edge of [a, b]) {
    const width = edge === a ? .064 : -.064;
    batch.panel(p(edge, .034, .024), p(edge + width, .034, .024),
      p(edge + width, h - .026, .024), p(edge, h - .026, .024), finish.binding, .45, .86);
    batch.panel(p(edge, .034, -.014), p(edge, .034, .024),
      p(edge, h - .026, .024), p(edge, h - .026, -.014), rubber, .55, .96);
  }
  // Only the compressible welts project from the centre of each pad.
  for (let u = 2 * Math.ceil(a / 2); u < b; u += 2) {
    for (const s of sides) {
      const x = u + s * .034;
      batch.panel(p(u, .129, .003), p(u, h - .11, .003),
        p(x, h - .11, .012), p(x, .129, .012), finish.pad, .40, 1.16);
    }
  }
}

// Freestanding end screens are held from behind. Neither feet nor diagonal
// braces can catch a player on the court side of the pad.
function ballast(batch: FixtureBatch, shadows: CourtOcclusion, x: number, s: number) {
  const z = 21.755 * s;
  const w = .407, d = .51;
  batch.box([x, .062, z], [w, .128, d], rubber);
  batch.box([x, .50, s * 21.536], [.098, .85, .086], steel);
  const p = (k: number, y: number, depth: number): Point => [x + k * .037, y, s * depth];
  batch.panel(p(-1, .126, 21.948), p(1, .126, 21.948), p(1, .82, 21.575), p(-1, .82, 21.575), steel, .65, 1);
  for (const k of sides) {
    batch.panel(p(k, .126, 21.895), p(k, .126, 21.948), p(k, .82, 21.575), p(k, .72, 21.575), steel, .66, 1);
    batch.panel(p(k, .128, 21.594), p(k * 3.5, .128, 21.594),
      p(k * 3.5, .128, 21.962), p(k, .128, 21.962), steel, .43, .73);
  }
  shadows.plinth(x, z, w, d, .245);
}

// The same small transfer as the umpire chair, kept outside both sidelines.
function endPanel(batch: FixtureBatch, finish: Finish, x: number, s: number, venue: VenueId) {
  const p = (u: number, y: number, d = .012): Point => [x + u, y + .65, s * (21.30 - d)];
  const patch = (u: number, v: number, y: number, h: number, color: number, d: number) =>
    batch.panel(p(u, y, d), p(v, y, d), p(v, y + h, d), p(u, y + h, d), color, .84, 1);
  if (venue === 'timber-hall') {
    // Two inset lengths of stained ash on each side of the transfer.
    for (const k of sides) {
      patch(k * .47, k * 2.53, -.025, .05, finish.edge, .019);
      patch(k * .47, k * 2.53, -.045, .019, rubber, .019);
    }
  } else if (venue === 'clay-stadium') {
    for (const k of sides) {
      const a = .61 * k, b = 2.62 * k;
      batch.panel(p(a, -.37, .019), p(b, -.37, .019), p(b, -.22, .019), p(a, -.32, .019), finish.edge, .63, 1);
    }
  } else {
    const ring = (i: number, r: number) => p(Math.cos(i * Math.PI / 12) * r, Math.sin(i * Math.PI / 12) * r);
    for (let i = 0; i < 24; i++) {
      batch.panel(ring(i, .385), ring(i + 1, .385), ring(i + 1, .411), ring(i, .411), finish.edge);
    }
  }
  patch(-.232, .232, .122, .092, finish.mark, .014);
  patch(-.056, .056, -.218, .34, finish.mark, .014);
}

/** A closed canvas practice hopper in the outer return at each end. Keep
 * the lid fastened so there are no extra bright balls in the sightline. */
function hopper(batch: FixtureBatch, contact: CourtOcclusion, finish: Finish, sign: number) {
  const x = 10.83 * sign, z = 20.84 * sign;
  const p = (u: number, y: number, w: number): Point => [x + u, y, z + w];
  const silver = 0x9aa3a2, canvas = 0x44545f;
  contact.spot(x, z, .70, .48, .30);
  for (const side of sides) {
    const q = .206 * side;
    const at = (d: number, y: number, w: number) => p(d, y, w * side);
    const cap = (u: number, y: number, w: number) => {
      const hub = (i: number) => at(u + .022 * Math.sin(i * Math.PI / 4), y + .022 * Math.cos(i * Math.PI / 4), w);
      for (let i = 0; i < 8; i += 2) batch.panel(at(u, y, w), hub(i), hub(i + 1), hub(i + 2), silver);
    };
    for (const k of sides) {
      const d = .306 * k;
      batch.rod(p(d, .056, q - .024), p(d, .056, q + .024), .056, rubber, 'polymer');
      batch.box(p(d, .112, q), [.066, .068, .047], steel);
      contact.spot(x + d, z + q, .14, .13, .57, 8);
      cap(d, .056, .232);
      batch.box(p(0, .375, q + k * .016), [.028, .78, .03], steel, k * .897);
    }
    cap(0, .375, .239);
    batch.box(p(0, .603, q), [.67, .034, .056], steel);
    // Stitched shoulder straps wrap the sleeve under its padded lip.
    batch.panel(at(-.31, .58, .198), at(.31, .58, .198), at(.38, .962, .248), at(-.38, .962, .248),
      canvas, .44, 1.09);
    for (const k of sides) {
      batch.panel(at(.19 * k, .591, .203), at(.232 * k, .591, .203),
        at(.26 * k, .955, .252), at(.218 * k, .955, .252), rubber, .62, .92);
    }
    batch.panel(at(-.375, .882, .248), at(.375, .882, .248), at(.38, .955, .257), at(-.38, .955, .257),
      finish.binding, .76, 1);
    batch.panel(at(-.375, .878, .25), at(.375, .878, .25), at(.375, .893, .252), at(-.375, .893, .252),
      finish.edge, .68, 1);
    batch.panel(p(.31 * side, .58, -.198), p(.31 * side, .58, .198),
      p(.38 * side, .967, .248), p(.38 * side, .967, -.248), canvas, .49, .86);
    batch.box(at(-.425 * sign, .96, .14), [.094, .022, .022], silver);
  }
  batch.box(p(-.478 * sign, .96, 0), [.035, .038, .31], rubber);
  batch.box(p(0, .591, 0), [.63, .042, .401], rubber);
  batch.box(p(0, .97, 0), [.772, .048, .51], finish.pad);
  batch.box(p(0, .996, 0), [.016, .006, .502], rubber);
  batch.box(p(.013, .998, -.19 * sign), [.053, .013, .036], finish.edge);
}

export function dressHallPerimeter(batch: FixtureBatch, contact: CourtOcclusion, mesh: THREE.Mesh, venue: VenueId) {
  if (venue !== 'timber-hall' && venue !== 'clay-stadium' && venue !== 'covered-grass-arena') return;
  const finish = finishes[venue];
  if (mesh.material instanceof THREE.MeshStandardMaterial) mesh.material.color.setHex(finish.pad);
  for (const sign of sides) {
    binding(batch, finish, sign, true, -12.16, 12.16);
    for (const [start, end] of [[-17.6, -6.6], [-5.2, 5.2], [6.6, 17.6]]) {
      binding(batch, finish, sign, false, start, end);
    }
    for (const u of [-10, -6, -2, 2, 6, 10]) ballast(batch, contact, u, sign);
    for (const x of [-9, 9]) endPanel(batch, finish, x, sign, venue);
    hopper(batch, contact, finish, sign);
  }
}
