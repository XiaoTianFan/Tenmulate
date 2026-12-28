import * as THREE from 'three';
import { COURT } from '../../domain/court';
import type { ArenaStyle, VenueId } from '../../domain/environment';
import { CourtOcclusion } from './courtOcclusion';
import { addCourtside, courtsideLayout } from './courtside';
import { FixtureBatch } from './fixtureBatch';
import { dressHallPerimeter } from './hallPerimeter';

const frames = /^(Player bench frames and umpire chair|Player chair frames and umpire ladder|Player chair and umpire frames|Net posts and equipment frames)$/;
const seats = /^(Player bench slats|Timber bench slats and storage cabinets|Forest green player chair cushions and coolers|Green player cushions and coolers)$/;
const posts = /^(Net posts and winding gear|Dark green net posts and tension gear|Honey timber net posts|Net posts and equipment frames)$/;
const lines = /^Regulation (line markings|grass court painted lines|white court lines|inset white clay tapes)$/;

/** The exports use mesh-local, quantised coordinates. Perform the small
 * registration corrections in metres, without clipping to the old bounds. */
function refit(mesh: THREE.Mesh, move: (v: THREE.Vector3) => void) {
  // Identical fittings (notably the two cooler emblems) may share their
  // source geometry. A world-space offset must run just once per instance.
  const geometry = mesh.geometry.clone();
  mesh.geometry = geometry;
  const original = geometry.getAttribute('position');
  const position = new THREE.Float32BufferAttribute(new Float32Array(original.count * 3), 3);
  const point = new THREE.Vector3(), inverse = mesh.matrixWorld.clone().invert();
  for (let i = 0; i < original.count; i++) {
    point.fromBufferAttribute(original, i).applyMatrix4(mesh.matrixWorld);
    move(point);
    point.applyMatrix4(inverse);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.setAttribute('position', position);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

function registerSlab(mesh: THREE.Mesh, venue: VenueId, indoor: boolean, singlesOnly: boolean) {
  const runoff = mesh.userData.surfaceRole === 'runoff';
  // Move both sides of the shared colour seam, including the cutout
  // in the apron. Net hardware and ball physics retain their registration.
  const width = singlesOnly ? COURT.singlesWidth : COURT.doublesWidth;
  refit(mesh, v => {
    if (Math.abs(v.y) < .002) v.y = 0;
    if (Math.abs(Math.abs(v.x) - COURT.doublesWidth / 2) < .002) v.x = Math.sign(v.x) * width / 2;
    if (Math.abs(Math.abs(v.z) - COURT.halfLength) < .002) v.z = Math.sign(v.z) * COURT.halfLength;
    // Indoor pads start at 12.06 m and 21.30 m. Tuck the slab under
    // their bases instead of leaving a slot down to the foundation.
    if (indoor && runoff) {
      if (Math.abs(v.x) > 11.99) v.x = Math.sign(v.x) * 12.24;
      if (Math.abs(v.z) > 20.99) v.z = Math.sign(v.z) * 21.50;
    }
  });
  if (venue === 'hard-open-arena' && mesh.material instanceof THREE.MeshStandardMaterial) {
    // Grade the original acrylic textures in linear light, preserving their
    // varying pigment instead of replacing them with a flat colour.
    const mean = new THREE.Color(runoff ? 0x4b775a : 0x23668d);
    const target = new THREE.Color(runoff ? 0x247bb1 : 0x2364a1);
    mesh.material.color.setRGB(target.r / mean.r, target.g / mean.g, target.b / mean.b);
  } else if (venue === 'clay-stadium' && mesh.material instanceof THREE.MeshStandardMaterial) {
    mesh.material.color.setRGB(.85, .84, .86);
  }
}

function postHardware(batch: FixtureBatch, contact: CourtOcclusion, venue: VenueId) {
  const half = COURT.doublesWidth / 2 + .914;
  const brass = venue === 'grass-center-court' ? 0xb6995f : 0x98a4a6;
  const steel = 0x233035;
  for (const sign of [-1, 1]) {
    const x = sign * half;
    const h = venue === 'hard-open-arena' ? .15 : venue === 'clay-sunset-arena' ? .12 : .025;
    batch.rod([x, h, 0], [x, h + .019, 0], .075, steel);
    batch.rod([x, 0, 0], [x, .025, 0], .096, steel);
    batch.rod([x, 1.038, 0], [x, 1.083, 0], .056, steel);
    batch.rod([x, 1.082, 0], [x, 1.093, 0], .055, brass);
    contact.spot(x, 0, .43, .43, .26);
    contact.spot(x, 0, .18, .18, .58);
    // Outside the post, the cable runs down to the tensioning spindle.
    batch.rod([x + sign * .057, 1.067, 0], [x + sign * .093, .77, 0], .005, brass);
    batch.box([x + sign * .063, .72, 0], [.065, .148, .088], steel);
    batch.rod([x + sign * .086, .72, 0], [x + sign * .124, .72, 0], .043, brass);
    if (sign < 0) {
      batch.rod([x - .128, .72, 0], [x - .128, .625, 0], .009, brass);
      batch.rod([x - .128, .625, 0], [x - .197, .625, 0], .014, steel);
    }
  }
  contact.spot(0, 0, .15, .14, .38);
}

function dressLowBoards(batch: FixtureBatch, mesh: THREE.Mesh) {
  if (mesh.material instanceof THREE.MeshStandardMaterial) {
    // The original material also belongs to the wall and scoreboard.
    const finish = mesh.material.clone();
    finish.color.setHex(0x123e62);
    finish.roughness = .68;
    mesh.material = finish;
  }
  for (const sign of [-1, 1]) {
    for (const x of [-6.5, -2.2, 2.2, 6.5]) {
      batch.box([x, .409, sign * 20.4], [3.91, .03, .20], 0x58819b);
      batch.box([x, .023, sign * 20.4], [3.91, .044, .22], 0x1d2b34);
    }
    for (const z of [-13.925, -8.075, 8.075, 13.925]) {
      const span = Math.abs(z) > 10 ? 3.16 : 1.96;
      batch.box([sign * 12.05, .409, z], [.20, .03, span], 0x58819b);
      batch.box([sign * 12.05, .023, z], [.22, .044, span], 0x1d2b34);
    }
  }
}

/** Refit the loaded assemblies before venue transforms are frozen. */
export function dressCourtFixtures(root: THREE.Group, venue: VenueId, arenaStyle?: ArenaStyle): void {
  root.updateWorldMatrix(true, true);
  const contact = new CourtOcclusion(), details = new FixtureBatch();
  const layout = courtsideLayout(venue, arenaStyle), indoor = layout.style === 'hall';
  let hasFrames = false, hasSeats = false, hasPosts = false, hasBoards = false;
  const markings: THREE.Mesh[] = [];
  const painted = new Set<string>();
  root.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh)) return;
    const name = mesh.userData.name ?? mesh.name.replaceAll('_', ' ');
    if (mesh.userData.surfaceRole) {
      registerSlab(mesh, venue, indoor, arenaStyle === 'milan-indoor');
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (materials.every(m => m.userData.courtDetail)) painted.add(mesh.userData.surfaceRole);
    }
    if (lines.test(name)) markings.push(mesh);
    const hallPads = indoor && name === 'Padded court perimeter and aisle gates';
    if (mesh.userData.arenaPart === 'perimeterWall' || hallPads) {
      contact.alongWall(mesh);
      if (hallPads) {
        dressHallPerimeter(details, contact, mesh, venue);
        hasBoards = true;
      }
    } else if (mesh.userData.arenaPart === 'lowBoards') {
      contact.alongWall(mesh, true);
      dressLowBoards(details, mesh);
      hasBoards = true;
    }
    if (frames.test(name) || seats.test(name) || posts.test(name) || /^Player cooler /.test(name)) {
      hasFrames ||= frames.test(name);
      hasSeats ||= seats.test(name);
      hasPosts ||= posts.test(name);
      refit(mesh, v => {
        // The lowest rung and several splayed supports cross the slab.
        v.y = Math.max(0, v.y);
        // The indoor post and bench frames share one mesh.
        if (Math.abs(v.x) < 7) {
          v.y = Math.min(v.y, 1.082);
          return;
        }
        if (Math.abs(v.z) < 1) {
          v.x += layout.side * (layout.tower - layout.oldTower);
        } else {
          v.x += layout.side * (layout.seat - layout.oldSeat);
          // Pair the storage boxes clear of the indoor aisle and bench ends.
          if (indoor && v.z < -5.2) v.z += 3.3;
          if (layout.style === 'hard' && v.z > 1.6 && v.z < 2.4) v.z += 3.6;
        }
      });
    }
  });
  // Do not also draw the boxes a few millimetres above the filtered paint.
  if (painted.has('court') && painted.has('runoff')) for (const mesh of markings) mesh.visible = false;
  if (hasFrames) addCourtside(details, contact, layout, hasSeats);
  if (hasPosts) postHardware(details, contact, venue);
  if (hasFrames || hasPosts || hasBoards) details.addTo(root, 'Courtside hardware and trim', layout.side);
  contact.addTo(root);
}
