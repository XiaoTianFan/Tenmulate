import * as THREE from 'three';
import { COURT } from '../../domain/court';
import { FixtureBatch } from './fixtureBatch';

/** Shown while the opponent loads. Keep the outlet on the shot's X/Z anchor
 * and the carriage behind it, with two tyres and a pair of grounded feet. */
export const createBallMachine = (): THREE.Group => {
  const group = new THREE.Group();
  group.name = 'temporary-ball-machine';
  const batch = new FixtureBatch();
  const frame = 0x324451, dark = 0x182126, trim = 0xe7d537;
  batch.box([0, .74, .414], [.60, 1.01, .58], frame);
  batch.box([0, 1.276, .414], [.65, .087, .61], trim);
  batch.box([0, 1.323, .414], [.56, .021, .52], dark);
  batch.rod([0, 1.18, .012], [0, 1.18, .14], .12, dark, 'coated');
  batch.rod([0, 1.18, 0], [0, 1.18, .013], .084, 0x080d11, 'fabric');
  for (const y of [.38, .429, .478]) batch.box([0, y, .12], [.41, .022, .014], dark);
  const axle = .15 * Math.cos(Math.PI / 10);
  batch.rod([-.35, axle, .292], [.35, axle, .292], .041, frame);
  for (const side of [-1, 1]) {
    batch.box([side * .249, .21, .292], [.065, .151, .11], dark);
    batch.rod([side * .304, axle, .292], [side * .38, axle, .292], .15, dark, 'fabric');
    batch.rod([side * .378, axle, .292], [side * .39, axle, .292], .072, 0x7a8b95);
    batch.box([side * .248, .12, .629], [.072, .24, .079], dark);
  }
  batch.addTo(group, 'Ball machine carriage');
  group.position.set(0, 0, COURT.halfLength - .45);
  return group;
};
