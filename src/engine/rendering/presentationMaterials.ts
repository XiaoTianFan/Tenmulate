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
    else if (y >= 1.02 && y < 1.585 && x < .36) thickness = .014 + .005 * Math.sin(51 * y + 15 * x + 4 * position.getZ(i));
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
    material.customProgramCacheKey = () => 'practice-kit-v2';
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
        float z = restPoint.z;
        float x = restPoint.x;
        vec3 kit = vec3(.59,.28,.15);
        // Filter fine fabric details before they become subpixel patterns.
        float closeUp = 1. - smoothstep(.0015, .012, fwidth(h) + fwidth(x));
        float weave = closeUp * cos(820. * h) * sin(730. * x);
        if (h < .113) {
          float sole = .017 + .55 * max(0., z - .098);
          float panel = h + .44 * z;
          kit = ivory;
          if (h < sole) kit = navy;
          else if (h < sole + .008) kit = teal;
          else if (panel < .084 && panel > .063) kit = teal;
          else if (abs(panel - .09) < .003 || z < -.102) kit = navy;
          if (z > -.05 && z < .06 && h > .048) {
            kit *= .78 + .24 * smoothstep(.35, .58, sin(320. * z));
          }
        } else if (h < .265) {
          kit = abs(h - .24) < .009 ? teal : ivory;
          if (abs(h - .223) < .003) kit = navy;
          kit *= .91 + .08 * weave;
        } else if (h > .60 && h < 1.01) {
          float seam = lateral - .183 + .018 * sin(15. * h);
          kit = seam > 0. || h < .614 ? teal : navy;
          if (abs(seam) < .002 || abs(h - .623) < .002) kit = ivory;
          kit *= .88 + .11 * sin(50. * lateral + 19. * z) + .06 * weave;
        } else if (h >= 1.01 && h < 1.519 + min(.081, lateral * 1.07) && lateral < .36) {
          // V neck, contrast cuffs, raglan seams and a ventilated side panel.
          float collar = 1.519 + min(.081, lateral * 1.07) - h;
          float raglan = lateral + .62 * (h - 1.55) - .125;
          kit = lateral > .332 || h < 1.029 ? teal : ivory;
          if (collar < .017 || abs(lateral - .327) < .004) kit = navy;
          if (abs(raglan) < .003 && h > 1.375) kit = teal;
          if (abs(z + .032) < .038 && h < 1.373 && lateral > .092) kit = navy;
          if (z > .05 && x > .072 && x < .11 && abs(h - 1.422 + .25 * x) < .005) kit = teal;
          float fold = sin(62. * h + 3. * sin(23. * x) + 12. * z);
          float tuck = 1. - smoothstep(1.01, 1.32, h);
          kit *= .93 + .045 * weave + (.025 + .085 * tuck) * fold;
          kit *= 1. - .22 * smoothstep(1.465, 1.58, h) * (1. - smoothstep(.06,.13,lateral));
        } else if (lateral > .67 && lateral < .73) {
          kit = abs(lateral - .7) < .003 ? teal : navy;
          kit *= .95 + .09 * weave;
        } else if (h > 1.53) {
          // In bind space the player faces +Z, with the cap bill at 1.766 m.
          float band = h - 1.74 - .22 * z;
          float fleck = fract(sin(dot(floor(restPoint.xy * 1080.), vec2(3.12, 41.7))) * 312.5) - .5;
          if (band > -.006) {
            kit = band < .004 ? teal : navy;
            float dart = abs(lateral - .045 + band * .34);
            if (dart < .0016) kit *= .58;
            if (z > .06 && abs(band - .038) < .006 && lateral < .016) kit = ivory;
            kit *= 1. + .11 * weave;
          } else if (z < .018 && h > 1.677 + .6 * z) {
            kit = vec3(.031,.019,.014) * (1. + .27 * fleck * closeUp);
          } else {
            kit *= .68 + .32 * smoothstep(1.54, 1.62, h);
            kit *= 1. - .31 * smoothstep(1.66, 1.712, h);
            if (z > .018 && h > 1.58) {
              float line = 1.644 + .0007 * cos(lateral * 185.) + .005 * smoothstep(.012,.034,lateral);
              float mouth = (h - line) * 120.;
              float lip = 1. - smoothstep(.6, 1., length(vec2(mouth, x * 37.)));
              float chin = smoothstep(1.589, 1.615, h) * (1. - smoothstep(1.621,1.638,h));
              float cheek = smoothstep(.018,.048,lateral) * (1. - smoothstep(1.637,1.681,h));
              float stubble = max(cheek, chin) + .38 * lip;
              kit *= 1. - (.53 + .25 * closeUp * fleck) * stubble * smoothstep(.018,.043,z);
              kit = mix(kit, vec3(.40,.146,.09), lip);
              float parting = length(vec2(mouth * 4., x * 37.));
              kit = mix(kit, vec3(.056,.013,.008), 1. - smoothstep(.38,1.05,parting));
            }
          }
        }
        diffuseColor.rgb = kit;`)
        .replace('#include <opaque_fragment>', `
          float facing = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
          float rim = 1. - smoothstep(.0, .51, facing);
          outgoingLight = outgoingLight * (1. - .16 * rim) + vec3(.05,.071,.075) * rim;
          #include <opaque_fragment>`);
    };
  }
}
