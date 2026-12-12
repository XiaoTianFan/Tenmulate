import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { BallFocus } from '../session/opponentTimeline';

/** Blend sight directions in the neck frame. Mixing positions would make
 * the distant ball dominate until the last few frames of the swing.
 * Leave part of the angle for the eyes as the head settles on contact. */
export function followBall(head: THREE.Object3D, bind: THREE.Quaternion, focus: BallFocus, overhead: boolean) {
  const neck = head.parent!;
  const inverse = new THREE.Matrix4().copy(neck.matrixWorld).invert();
  const sight = new THREE.Vector3().copy(focus.target).applyMatrix4(inverse).sub(head.position);
  const near = overhead ? 0 : 1 - THREE.MathUtils.smoothstep(sight.length(), 1.65, 4.5);
  sight.normalize();
  if (focus.intercept) {
    const aim = new THREE.Vector3().copy(focus.intercept.point).applyMatrix4(inverse).sub(head.position).normalize();
    sight.lerp(aim, focus.intercept.amount).normalize();
  }
  const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(bind.clone().invert()).applyQuaternion(head.quaternion);
  const angle = forward.angleTo(sight);
  if (angle < 1e-6) return;
  const limit = .4 + .55 * near;
  const amount = limit * Math.tanh(.81 * angle / limit) * focus.weight / angle;
  const turn = new THREE.Quaternion().setFromUnitVectors(forward, sight);
  neck.quaternion.multiply(new THREE.Quaternion().slerp(turn, amount * .4));
  head.quaternion.premultiply(new THREE.Quaternion().slerp(turn, amount * .6));
}

/** One rigid batch in the active mannequin's bind coordinates. Following
 * Head carries the visor, glasses and facial profile through gaze corrections. */
export function attachHeadDetails(body: THREE.SkinnedMesh) {
  const index = body.skeleton.bones.findIndex(bone => bone.name === 'Head');
  if (index < 0) return;
  const parts: THREE.BufferGeometry[] = [];
  const skin = new THREE.Color(.59, .28, .15);
  const dark = new THREE.Color(.008, .013, .019);
  const navy = new THREE.Color(.017, .043, .087);
  const white = new THREE.Color(.87, .94, .95);
  function surface(geometry: THREE.BufferGeometry, color: THREE.Color, lens = false) {
    geometry.deleteAttribute('uv');
    const attribute = new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3);
    for (let i = 0; i < attribute.count; i++) attribute.setXYZ(i, color.r, color.g, color.b);
    const gloss = new THREE.Uint8BufferAttribute(new Uint8Array(attribute.count).fill(lens ? 1 : 0), 1);
    parts.push(geometry.setAttribute('color', attribute).setAttribute('lens', gloss));
  }
  function oval(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: THREE.Color, tilt = 0) {
    const geometry = new THREE.SphereGeometry(1, 10, 6);
    surface(geometry.scale(rx, ry, rz).rotateX(tilt).translate(x, y, z), color);
  }

  // Nose, ear rims and the temple arms of the glasses.
  oval(0, 1.696, .091, .012, .028, .015, skin, -.38);
  for (const side of [-1, 1]) {
    oval(side * .011, 1.676, .093, .01, .007, .01, skin);
    oval(side * .008, 1.671, .101, .0045, .002, .002, new THREE.Color(.095, .03, .016));
    oval(side * .081, 1.695, -.009, .013, .032, .018, skin, -.23);
    oval(side * .092, 1.696, -.008, .003, .019, .01, new THREE.Color(.33, .11, .055), -.23);
    surface(new THREE.BoxGeometry(.007, .008, .073).rotateY(-side * .13).translate(side * .081, 1.718, .029), dark);
  }

  // A curved shield, with a raised nose bridge and graduated mirror coating.
  const lens = new THREE.PlaneGeometry(1, 1, 28, 7);
  surface(lens, dark, true);
  const { position, color } = lens.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i) * 2, v = position.getY(i) + .5;
    const bridge = .016 * Math.exp(-u * u * 26);
    const bottom = 1.698 + bridge + .017 * u ** 4;
    position.setXYZ(i, .077 * u, THREE.MathUtils.lerp(bottom, 1.737 - .007 * u ** 2, v),
      .119 - .056 * u ** 2 + .004 * Math.sin(v * Math.PI));
    if (v > 0 && v < 1 && Math.abs(u) < .99) {
      color.setXYZ(i, .008 + .032 * v, .028 + .21 * v ** 3, .044 + .34 * v ** 3);
    }
  }
  lens.computeVertexNormals();

  // The bill casts shade over the upper face even in cached-shadow mode
  // through the soft occlusion ramp in the kit shader.
  const bill = new THREE.PlaneGeometry(1, 1, 20, 3);
  surface(bill, navy);
  const points = bill.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const u = points.getX(i) * 2, v = .5 - points.getY(i);
    points.setXYZ(i, u * .093, 1.766 - .023 * u ** 2 - .012 * v,
      .033 + v * (.146 - .073 * u ** 4));
    if (v > .99) bill.attributes.color.setXYZ(i, white.r, white.g, white.b);
  }
  bill.computeVertexNormals();

  const geometry = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  if (!geometry) return;
  geometry.applyMatrix4(body.skeleton.boneInverses[index]);
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: .64 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float lens; varying float vLens;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLens = lens;');
    shader.fragmentShader = 'varying float vLens;\n' + shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor -= .45 * vLens;');
  };
  const details = new THREE.Mesh(geometry, material);
  details.name = 'OpponentHeadDetails';
  details.castShadow = details.receiveShadow = true;
  body.skeleton.bones[index].add(details);
}
