import * as THREE from 'three';

export const BALL_PRESENTATION = Object.freeze({
  standard: Object.freeze({
    color: 0xd6ff3f,
    emissive: 0x6f980f,
    emissiveIntensity: 0.3,
  }),
  highContrast: Object.freeze({
    color: 0xcaff2f,
    emissive: 0x86b814,
    emissiveIntensity: 0.54,
  }),
  trajectoryColor: 0xcfff36,
  trailColor: 0xe6ff8a,
});

export const OPPONENT_PRESENTATION = Object.freeze({
  fillColor: 0xf7f6ef,
  outlineColor: 0x050709,
  outlineWidthMeters: 0.045,
});

export const createOpponentOutlineMaterial = (
  sourceScale: number,
  worldWidth: number = OPPONENT_PRESENTATION.outlineWidthMeters,
): THREE.MeshBasicMaterial => {
  const localWidth = worldWidth / Math.max(sourceScale, 1e-6);
  const material = new THREE.MeshBasicMaterial({
    color: OPPONENT_PRESENTATION.outlineColor,
    side: THREE.BackSide,
    depthTest: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  material.name = 'opponent-silhouette-outline-material';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.outlineWidth = { value: localWidth };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float outlineWidth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * outlineWidth;');
  };
  material.customProgramCacheKey = () => `opponent-inverted-hull-${localWidth.toFixed(6)}`;
  return material;
};

export const createOpponentOutlineClone = (
  source: THREE.Mesh,
  material: THREE.MeshBasicMaterial,
): THREE.Mesh => {
  const outline = source.clone(false);
  outline.name = `${source.name || 'opponent-mesh'}-silhouette-outline`;
  outline.material = material;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.frustumCulled = false;
  outline.renderOrder = source.renderOrder + 1;
  outline.userData = { ...outline.userData, opponentSilhouetteOutline: true };
  return outline;
};

// The active carrier is authored in metres in a T pose. Tailor the kit in
// bind space once, so the existing skin weights carry every panel through IK.
export function fitPracticeKit(mesh: THREE.SkinnedMesh) {
  const { position, normal } = mesh.geometry.attributes;
  if (!position || !normal) return;
  for (let i = 0; i < position.count; i++) {
    const x = Math.abs(position.getX(i)), y = position.getY(i);
    let thickness = 0;
    if (y > .023 && y < .115) thickness = .006;
    else if (y > .59 && y < 1.02) thickness = .018;
    else if (y >= 1.02 && y < 1.56 && x < .36) thickness = .012 + .003 * Math.sin(75 * y + x * 17);
    if (thickness) position.setXYZ(i, position.getX(i) + normal.getX(i) * thickness,
      y + normal.getY(i) * thickness, position.getZ(i) + normal.getZ(i) * thickness);
  }
  position.needsUpdate = true;
  mesh.geometry.computeBoundingSphere();
  mesh.geometry.computeBoundingBox();

  // Evaluate cuffs and hems per fragment so sparse vertices around knees,
  // shoulders and ankles don't smear colour across the boundary.
  for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
    if (!(material instanceof THREE.MeshStandardMaterial)) continue;
    material.roughness = .81;
    material.customProgramCacheKey = () => 'practice-kit-v1';
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 restPoint;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nrestPoint = position;');
      shader.fragmentShader = 'varying vec3 restPoint;\n' + shader.fragmentShader.replace(
        '#include <color_fragment>', `
        float lateral = abs(restPoint.x);
        float h = restPoint.y;
        vec3 teal = vec3(.013,.25,.28);
        vec3 navy = vec3(.018,.045,.088);
        vec3 ivory = vec3(.87,.94,.95);
        vec3 kit = vec3(.61,.30,.17);
        if (h < .12) {
          kit = h < .029 ? navy : ivory;
          if (abs(h + restPoint.z * .25 - .075) < .009) kit = teal;
        } else if (h < .265) {
          kit = abs(h - .24) < .009 ? teal : ivory;
        } else if (h > .60 && h < 1.01) {
          kit = lateral > .18 || h < .616 ? teal : navy;
        } else if (h >= 1.01 && h < 1.51 + min(.065, lateral * .53) && lateral < .36) {
          kit = lateral > .33 || h < 1.035 ? teal : ivory;
          if (abs(h - 1.34 + .32 * lateral) < .022) kit = navy;
        } else if (h > 1.75 || (lateral > .67 && lateral < .73)) {
          kit = navy;
        } else if (h > 1.73) {
          kit = teal;
        }
        diffuseColor.rgb = kit;`);
    };
  }
}
