import { DetachedBindMode, DoubleSide, MeshStandardMaterial, SkinnedMesh, Vector3, type Object3D } from 'three';
import { shadePracticeKit } from './opponentMaterials';

// Draw only the sleeves, forearms and hands of the existing fitted kit.
// Reuse the live IK, including the other hand on a two-handed backhand.
export function replayGrip(group: Object3D) {
  const source = group.getObjectByProperty('isSkinnedMesh', true);
  if (!(source instanceof SkinnedMesh) || !(source.material instanceof MeshStandardMaterial)) return;
  const bones = ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r']
    .map(name => source.skeleton.getBoneByName(name));
  if (bones.some(bone => !bone)) return;
  const geometry = source.geometry.clone();
  const positions = geometry.getAttribute('position');
  const indices: number[] = [];
  const original = geometry.getIndex();
  // Fitted kit in bind metres, arms extended horizontally.
  const arm = (i: number) => Math.abs(positions.getX(i)) >= .221 && positions.getY(i) > 1.2;
  for (let i = 0; i < (original?.count ?? positions.count); i += 3) {
    const a = original?.getX(i) ?? i, b = original?.getX(i + 1) ?? i + 1, c = original?.getX(i + 2) ?? i + 2;
    if (arm(a) && arm(b) && arm(c)) indices.push(a, b, c);
  }
  geometry.setIndex(indices);
  const material = source.material.clone();
  shadePracticeKit(material);
  material.side = DoubleSide;
  const finish = material.onBeforeCompile.bind(material);
  const joints = { value: bones.map(() => new Vector3()) };
  const handed = { value: 1 };
  // The wide replay lens sits slightly behind the tracked feet. Project
  // the shoulders to its edge, then distribute the extra depth over both
  // segments of the sleeve, keeping the elbow's bend relative to the limb.
  // The skeleton, world grip, hands and rigid racket are never relocated.
  material.onBeforeCompile = (shader, renderer) => {
    finish(shader, renderer);
    shader.uniforms.armJoints = joints;
    shader.uniforms.handed = handed;
    shader.vertexShader = 'uniform vec3 armJoints[6]; uniform float handed;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', `
      vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
      int side = position.x > 0. ? 0 : 1;
      vec3 root = (viewMatrix * vec4(armJoints[side], 1.)).xyz;
      vec3 elbow = (viewMatrix * vec4(armJoints[side+2], 1.)).xyz;
      vec3 wrist = (viewMatrix * vec4(armJoints[side+4], 1.)).xyz;
      vec3 shoulder = vec3(-sign(position.x) * handed * .18, -.27, -.045);
      vec3 bend = elbow - mix(root, wrist, .51);
      vec3 joint = mix(shoulder, wrist, .51) + bend * vec3(.6,.65,.22);
      joint.y -= .048;
      // Bind-pose distances along the extended arm, in metres.
      float upper = clamp((abs(position.x)-.212)/.251, 0., 1.);
      float forearm = clamp((abs(position.x)-.463)/.232, 0., 1.);
      mvPosition.xyz += (1.-upper)*(shoulder-root) + (upper-forearm)*(joint-elbow);
      gl_Position = projectionMatrix * mvPosition;
    `);
  };
  material.customProgramCacheKey = () => 'first-person-kit-v2';
  const mesh = new SkinnedMesh(geometry, material);
  mesh.name = 'First-person grip';
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  mesh.bindMode = DetachedBindMode;
  mesh.bind(source.skeleton, source.bindMatrix);
  return {
    mesh,
    place(lower: number) {
      handed.value = group.scale.x < 0 ? -1 : 1;
      for (let i = 0; i < bones.length; i++) {
        bones[i]!.getWorldPosition(joints.value[i]).y -= lower;
      }
      // Live bone matrices already include the model transform.
      mesh.matrix.copy(mesh.bindMatrix);
      mesh.matrix.elements[13] -= lower;
      mesh.updateMatrixWorld(true);
    },
    dispose() { mesh.removeFromParent(); geometry.dispose(); material.dispose(); },
  };
}
