import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import { VENUE_IDS } from '../src/domain/environment';
import { detailBowl } from '../src/engine/rendering/bowlDetails';
import { detailHall } from '../src/engine/rendering/hallDetails';
import { fitArmrests, fitSeatHinges, partitionSeatInstances, supportSeats } from '../src/engine/rendering/seatSectors';
import { dressStands } from '../src/engine/rendering/standMaterials';
import { FixtureUniforms, installLuminaires, lensBounds } from '../src/engine/rendering/venueLuminaires';
import { bowls, halls } from '../src/engine/rendering/venueSections';
import { VenueTrim } from '../src/engine/rendering/venueTrim';
import { disposeVenue } from '../src/engine/rendering/VenueAssetManager';

it.each(VENUE_IDS)('keeps %s structural trim outside the playing area and clear of entrance lanes', venue => {
  const bowl = bowls[venue], hall = halls[venue];
  const trim = new VenueTrim(), roof = new VenueTrim();
  const root = new THREE.Group();
  if (bowl) detailBowl(trim, bowl, venue, true, roof);
  if (hall) detailHall(trim, roof, hall, venue, true);
  trim.install(root);
  roof.install(root, true);
  expect(root.children.length).toBeGreaterThan(0);
  expect(root.children.length).toBeLessThanOrEqual(2);
  let triangles = 0;
  for (const child of root.children as THREE.Mesh[]) {
    const p = child.geometry.getAttribute('position');
    const index = child.geometry.index!;
    expect(index.array).toBeInstanceOf(Uint16Array);
    expect(child.receiveShadow).toBe(true);
    expect(child.castShadow).toBe(false);
    triangles += index.count / 3;
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)), y = p.getY(i), z = Math.abs(p.getZ(i));
      if (!Number.isFinite(x + y + z)) throw Error('Non-finite trim vertex');
      if (y < 2 && x < 11 && z < 20) throw Error('Low trim over court');
      if (bowl && y < 2 && Math.abs(x - bowl.x) < 1.4 && Math.abs(z - bowl.access.z) < .97) {
        throw Error('Access lane obstructed');
      }
    }
  }
  expect(triangles).toBeLessThan(bowl ? 16_000 : 6_000);
  disposeVenue(root);
});

it('separates a wall and raised aisle from their shared court materials', () => {
  const original = new THREE.MeshStandardMaterial({ color: 0x142832 });
  original.name = 'Matte padded perimeter';
  const wall = new THREE.Mesh(new THREE.BoxGeometry(), original);
  const board = new THREE.Mesh(new THREE.BoxGeometry(), original);
  wall.userData.arenaPart = 'perimeterWall';
  board.userData.arenaPart = 'lowBoards';
  dressStands(wall, 'hard-open-arena');
  dressStands(board, 'hard-open-arena');
  expect(wall.material).not.toBe(original);
  expect(board.material).toBe(original);
  expect(original.color.getHex()).toBe(0x142832);
  const step = new THREE.Mesh(new THREE.PlaneGeometry(), original);
  step.name = 'Tier_1_aisle_steps';
  step.position.set(14, 2.43, 0);
  step.updateMatrixWorld();
  dressStands(step, 'hard-open-arena');
  expect(step.position.y).toBeCloseTo(2.66);
  expect(step.position.x).toBeLessThan(14);
  expect(step.material.side).toBe(THREE.DoubleSide);
  expect(original.side).toBe(THREE.FrontSide);
});

it('finds the physical light banks through model transforms and reuses the fixture uniforms', () => {
  const root = new THREE.Group();
  const bank = new THREE.Group();
  bank.position.set(0, 9, 3);
  root.add(bank);
  const glass = new THREE.MeshStandardMaterial();
  glass.name = 'Frosted luminaire';
  for (const x of [-7, 7]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(1.65, .025, .5), glass);
    lens.position.x = x;
    bank.add(lens);
  }
  root.updateMatrixWorld();
  const centres = lensBounds(root).map(b => b.getCenter(new THREE.Vector3()).toArray());
  expect(centres).toEqual([[-7, 9, 3], [7, 9, 3]]);
  const fixtures = new FixtureUniforms();
  installLuminaires(root, new VenueTrim(), 'timber-hall', fixtures);
  const glow = root.getObjectByName('Luminaire scatter') as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  expect(glow.userData.arenaPart).toBe('roof');
  expect(glow.geometry.index?.count).toBe(12);
  expect(glow.material.depthWrite).toBe(false);
  fixtures.fixtureLevel.value = .76;
  expect(glow.material.uniforms.fixtureLevel.value).toBe(.76);
  const dispose = vi.spyOn(glow.material, 'dispose');
  disposeVenue(root);
  expect(dispose).toHaveBeenCalledOnce();
});

it('culls large seat banks by sector without moving or dropping seats or leaking shared resources', () => {
  const root = new THREE.Group();
  const shell = new THREE.BoxGeometry(.5, .45, .1).translate(0, .7, -.17);
  const enamel = new THREE.MeshStandardMaterial();
  enamel.name = 'Moulded polypropylene';
  const seats = new THREE.InstancedMesh(shell, enamel, 1_024);
  seats.position.set(1, 2, -3);
  seats.rotation.y = .7;
  seats.receiveShadow = true;
  root.add(seats);
  root.position.x = -1;
  root.updateMatrixWorld();
  const frame = new THREE.Matrix4(), colour = new THREE.Color();
  const initial: number[][] = [];
  for (let i = 0; i < seats.count; i++) {
    const angle = i / seats.count * 2 * Math.PI;
    frame.makeRotationY(angle).setPosition(15 * Math.sin(angle), .3, 23 * Math.cos(angle));
    seats.setMatrixAt(i, frame);
    seats.setColorAt(i, colour.setRGB(i / seats.count, .5, 1));
    seats.getMatrixAt(i, frame);
    initial.push(frame.premultiply(seats.matrixWorld).toArray());
  }
  const retire = vi.spyOn(seats, 'dispose');
  const releaseShell = vi.spyOn(shell, 'dispose');
  const releasePaint = vi.spyOn(enamel, 'dispose');
  partitionSeatInstances(root);
  root.updateMatrixWorld();
  expect(retire).toHaveBeenCalledOnce();
  expect(root.children).toHaveLength(8);
  const registered = new Set<number>();
  const boundary = new THREE.Sphere();
  for (const bank of root.children as THREE.InstancedMesh[]) {
    expect(bank.geometry).toBe(shell);
    expect(bank.material).toBe(enamel);
    expect(bank.receiveShadow).toBe(true);
    expect(bank.boundingSphere!.radius).toBeLessThan(14);
    for (let i = 0; i < bank.count; i++) {
      bank.getColorAt(i, colour);
      const id = colour.r * seats.count;
      registered.add(id);
      bank.getMatrixAt(i, frame);
      boundary.copy(shell.boundingSphere!).applyMatrix4(frame);
      const span = boundary.center.distanceTo(bank.boundingSphere!.center) + boundary.radius;
      if (span > bank.boundingSphere!.radius) throw Error('Sector clipping a seat');
      expect(frame.premultiply(bank.matrixWorld).toArray()).toEqual(initial[id]);
    }
  }
  expect(registered.size).toBe(seats.count);
  disposeVenue(root);
  expect(releaseShell).toHaveBeenCalledOnce();
  expect(releasePaint).toHaveBeenCalledOnce();
});

it('connects only the rear of an armrest and keeps stacked grass pedestal feet on their own rows', () => {
  const bowl = bowls['grass-center-court']!;
  const floor = bowl.tiers[0].base;
  const x = bowl.x + .4;
  const geometry = new THREE.BufferGeometry();
  const p = new THREE.Float32BufferAttribute([
    x + .16, floor + .5825, .25, x - .16, floor + .5825, .25,
    x + .16, floor + .6175, .25, x + .74 * 2, floor + .29 * 2, 0,
  ], 3);
  geometry.setAttribute('position', p);
  const mesh = new THREE.Mesh(geometry);
  mesh.name = 'Tier_1_seat_pedestals_and_arms';
  fitArmrests(mesh, bowl, true);
  expect(p.getY(0)).toBeCloseTo(floor + .435);
  expect(p.getZ(0)).toBeLessThan(.23);
  expect(p.getY(1)).toBeCloseTo(floor + .5825);
  expect(p.getY(2)).toBeCloseTo(floor + .6175);
  expect(p.getY(3)).toBeCloseTo(floor + .29 * 2);
  disposeVenue(mesh);
});

it('anchors the quantized shell corners once, preserving the centre vent and armrest height', () => {
  const geometry = new THREE.BufferGeometry();
  const p = new THREE.Int16BufferAttribute(new Int16Array(136 * 3), 3, true);
  p.setXYZ(0, 0, -.901, 0);
  p.setXYZ(1, .82, -.668, .91);
  p.setXYZ(2, .82, -.569, -.70);
  p.setXYZ(3, 0, -.569, -.70);
  p.setXYZ(4, .82, -.220, -.41);
  p.setXYZ(5, .82, -.220, .94);
  p.setXYZ(6, .82, -.058, -.41);
  p.setXYZ(7, .82, .806, -.80);
  geometry.setAttribute('position', p);
  const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), 2);
  fitSeatHinges(mesh);
  expect(p.getY(2)).toBeLessThan(p.getY(1));
  expect(p.getY(4)).toBeLessThan(p.getY(1));
  expect(p.getY(3)).toBeCloseTo(-.569);
  expect(p.getY(5)).toBeCloseTo(-.220);
  expect(p.getY(6)).toBeCloseTo(-.058);
  const once = p.array.slice();
  fitSeatHinges(mesh);
  expect(p.array).toEqual(once);
  disposeVenue(mesh);
});

it('registers compact supports under the exposed seats without filling an adjacent aisle', () => {
  const rows = new THREE.Group(), posts = new THREE.Group();
  const seat = new THREE.PlaneGeometry();
  seat.setAttribute('seatProfile', new THREE.Int8BufferAttribute(new Int8Array(8), 2));
  const bank = new THREE.InstancedMesh(seat, new THREE.MeshBasicMaterial(), 2);
  bank.setMatrixAt(0, new THREE.Matrix4().makeTranslation(1, .655, 4));
  bank.setMatrixAt(1, new THREE.Matrix4().makeTranslation(1, 1.115, 4.82));
  bank.position.set(11, 2.65, 0);
  rows.add(bank);
  rows.updateMatrixWorld();
  const trim = new VenueTrim();
  supportSeats(rows, trim, 2.65);
  trim.install(posts);
  const bounds = new THREE.Box3().setFromObject(posts);
  expect(bounds.min.y).toBeCloseTo(2.65);
  expect(bounds.max.y).toBeCloseTo(3.09);
  expect(bounds.getCenter(new THREE.Vector3()).toArray()).toEqual([12, expect.closeTo(2.87), 4]);
  disposeVenue(posts);
  disposeVenue(rows);
});
