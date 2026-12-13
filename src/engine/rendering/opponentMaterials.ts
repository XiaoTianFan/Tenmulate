import * as THREE from 'three';

// The carrier is segmented. Shade the overlapping end caps as one curved
// surface in bind space, then let Three skin just that lighting normal.
const jointLighting = /* glsl */ `
  {
    float arm = abs(position.x);
    float knee = abs(position.y - .515);
    float waist = abs(position.y - 1.085);
    if (knee < .124) {
      float fore = position.z + .035 - .42 * (position.y - .515);
      float patella = clamp(15. * (position.y - .518), -.64, .64) * max(0., fore);
      vec3 outward = vec3(position.x - sign(position.x) * .117, -.28 * fore + .39 * patella, fore);
      objectNormal = mix(objectNormal, normalize(outward), .93 * (1. - smoothstep(.058, .124, knee)));
    } else if (waist < .272) {
      float center = .024 - .19 * abs(position.y - 1.151);
      vec3 outward = vec3(position.x * .57, 0., position.z - center);
      objectNormal = mix(objectNormal, normalize(outward), .85 * (1. - smoothstep(.176, .272, waist)));
    } else if (arm > .17 && arm < .56) {
      float elbow = 1. - smoothstep(.028, .10, abs(arm - .46));
      float shoulder = 1. - smoothstep(.035, .095, abs(arm - .265));
      vec3 outward = vec3(0., position.y - 1.449 - .015 * shoulder, position.z + .075);
      objectNormal = mix(objectNormal, normalize(outward), .93 * elbow + .62 * shoulder);
    }
  }
`;

// Bind-space metres keep panel cuts fixed through skinning and IK. Fade
// texture at the projected pixel size before its repeats become subpixel.
const fabric = /* glsl */ `
  float x = restPoint.x, h = restPoint.y, z = restPoint.z;
  float lateral = abs(x);
  vec3 teal = vec3(.013,.25,.28);
  vec3 navy = vec3(.018,.045,.088);
  vec3 ivory = vec3(.87,.94,.95);
  vec3 kit = vec3(.59,.28,.15);
  vec3 footprint = fwidth(restPoint);
  float pixel = max(footprint.x, max(footprint.y, footprint.z));
  float fine = 1. - smoothstep(.0013, .0045, pixel);
  float visibleFold = 1. - smoothstep(.009, .032, pixel);
  float weave = fine * cos(820. * h) * sin(730. * x);
  float neckline = mix(1.565 + min(.035, 3.6 * x * x), 1.519 + min(.081, lateral * 1.07),
    smoothstep(-.025, .038, z));
  float kitRoughness = roughness;
  float relief = 0.;
  if (h < .113) {
    // Roll the sole up around the toe. The lace bed is measured across
    // each foot, so its pattern stays paired during a crossover step.
    float across = lateral - .119 + .062 * z;
    float edge = abs(across);
    float sole = .012 + .013 * smoothstep(.076, .14, z) - .006 * smoothstep(.07, .14, -z);
    float bed = 1. - smoothstep(.019, .034, edge);
    float lace = max(cos(378. * z - 148. * across), cos(378. * z + 148. * across));
    float tongue = bed * smoothstep(-.048, -.024, z) * (1. - smoothstep(.052, .074, z));
    float panel = h + .24 * z - .016 * smoothstep(.015, .05, edge);
    vec3 upper = ivory * (.78 + .12 * fine * sin(1100. * z) * sin(1350. * across));
    if (panel > .025 && panel < .041) upper = teal;
    if (z < -.088 || h > .098 || abs(panel - .045) < .002) upper = navy;
    float lacing = mix(.46, smoothstep(.49, .87, lace), 1. - smoothstep(.003, .011, pixel));
    upper = mix(upper, mix(navy, ivory, lacing), tongue);
    if (h < sole) upper = navy * (.47 + .22 * fine * cos(620. * z));
    else if (h < sole + .011) upper = ivory * (.69 + 16. * (h - sole));
    else if (h < sole + .015) upper = teal;
    kit = upper;
    kitRoughness = h < sole ? .93 : .56 + .21 * tongue;
    relief = .00085 * lacing * tongue;
  } else if (h < .265) {
    kit = abs(h - .24) < .009 ? teal : ivory;
    if (abs(h - .223) < .003) kit = navy;
    float rib = fine * cos(1340. * x + 510. * z);
    kit *= (.94 + .08 * rib) * (.59 + .41 * smoothstep(.113, .15, h));
    kitRoughness = .91;
  } else if (h < .60) {
    kit *= 1. - .23 * smoothstep(.56, .60, h);
    kitRoughness = .63;
  } else if (h < 1.061 && (gl_FrontFacing || h < 1.016 || z > -.082)) {
    float seam = lateral - .183 + .018 * sin(15. * h);
    float piping = min(abs(seam), abs(h - .623));
    kit = seam > 0. || h < .614 ? teal : navy;
    kit = mix(kit, ivory, visibleFold * (1. - smoothstep(.001, .003, piping)));
    float pleats = cos(116. * lateral + 45. * z + 1.8 * sin(23. * h + 21. * x));
    float waist = smoothstep(.916, 1.01, h);
    kit = mix(kit, navy, waist);
    kit *= .91 - .2 * waist + .09 * visibleFold * pleats + .06 * weave;
    kitRoughness = .69;
    relief = .00115 * (1. - waist) * smoothstep(.66, .9, h) * pleats;
  } else if (h < neckline && lateral < .36) {
    // Contrast cuffs, V neck and raglan seams. The torso shells overlap
    // at the waist. Keep exposed inner hems in the surrounding fabric.
    float collar = neckline - h;
    float seam = abs(lateral + .62 * (h - 1.55) - .125);
    float raglan = smoothstep(1.365, 1.4, h) * (1. - smoothstep(.146, .17, lateral));
    float piping = (1. - smoothstep(.003, .011, seam)) * raglan;
    kit = lateral > .332 ? teal : ivory;
    if (collar < .017 || abs(lateral - .327) < .004) kit = navy;
    if (gl_FrontFacing && abs(z + .032) < .038 && h < 1.373 && lateral > .092) kit = navy;
    if (z > .05 && x > .072 && x < .11 && abs(h - 1.422 + .25 * x) < .005) kit = teal;
    kit = mix(kit, teal, raglan * (1. - smoothstep(.0017, .0038, seam)));
    float underarm = (1. - smoothstep(.02, .095, abs(lateral - .215))) *
      (1. - smoothstep(.028, .107, abs(h - 1.363)));
    float tension = 1. - smoothstep(1.09, 1.43, h);
    float tuck = sin(62. * h + 3. * sin(23. * x) + 12. * z);
    float pull = sin(124. * h + 38. * x + 23. * z + 1.5 * sin(26. * x - 15. * h));
    kit *= .8 - .26 * underarm - .14 * piping + .045 * weave +
      visibleFold * (.045 * pull + (.02 + .15 * tension) * tuck);
    kit *= 1. - .22 * smoothstep(1.465, 1.58, h) * (1. - smoothstep(.06,.13,lateral));
    kitRoughness = .75;
    relief = (.00038 + .00162 * tension) * tuck + (.00019 + .00044 * tension) * pull - .0009 * piping;
  } else if (lateral > .67 && lateral < .73) {
    kit = abs(lateral - .7) < .003 ? teal : navy;
    kit *= .95 + .09 * weave;
  } else if (lateral >= .36) {
    kit *= .82 + .18 * smoothstep(.36, .391, lateral);
    kitRoughness = .63;
  } else if (h > 1.53) {
    // In bind space the player faces +Z, with the cap bill at 1.766 m.
    float band = h - 1.74 - .22 * z;
    float nape = h - 1.677 - .6 * z;
    if (band >= -.006) {
      kit = band < .004 ? teal : navy;
      float dart = abs(lateral - .045 + band * .34);
      if (dart < .0016) kit *= .58;
      if (z > .06 && abs(band - .038) < .006 && lateral < .016) kit = ivory;
      kit *= .73 + .27 * smoothstep(-.006, .025, band) + .11 * weave;
      kitRoughness = .73;
    } else if (z < .018 && nape > 0.) {
      float strand = fine * sin(1620. * x + 171. * h + 24. * sin(22. * z + 8. * h));
      kit = mix(vec3(.42,.19,.1), vec3(.031,.019,.014) * (1. + .12 * strand),
        smoothstep(.0, .024, nape + .001 * strand));
      kitRoughness = .55 + .08 * strand;
    } else {
      float fleck = fract(sin(dot(floor(restPoint.xy * 1080.), vec2(3.12, 41.7))) * 312.5) - .5;
      kit *= .68 + .32 * smoothstep(1.54, 1.62, h);
      kit *= 1. - .31 * smoothstep(1.66, 1.712, h);
      if (z > .018 && h > 1.58) {
        float line = 1.644 + .0007 * cos(lateral * 185.) + .005 * smoothstep(.012,.034,lateral);
        float mouth = (h - line) * 120.;
        float lip = 1. - smoothstep(.6, 1., length(vec2(mouth, x * 37.)));
        float chin = smoothstep(1.589, 1.615, h) * (1. - smoothstep(1.621,1.638,h));
        float cheek = smoothstep(.018,.048,lateral) * (1. - smoothstep(1.637,1.681,h));
        float stubble = max(cheek, chin) + .38 * lip;
        kit *= 1. - (.53 + .25 * fine * fleck) * stubble * smoothstep(.018,.043,z);
        kit = mix(kit, vec3(.40,.146,.09), lip);
        float parting = length(vec2(mouth * 4., x * 37.));
        kit = mix(kit, vec3(.056,.013,.008), 1. - smoothstep(.38,1.05,parting));
      }
    }
  }
  diffuseColor.rgb = kit;
`;

const clothNormal = /* glsl */ `
  {
    // A folded hem can expose its back face. Keep its curved normal on
    // the visible side of the double-sided fabric as the torso twists.
    if (!gl_FrontFacing && h > .82 && h < 1.46) normal = faceforward(normal, -vViewPosition, normal);

    // Project millimetre-scale creases onto the deformed surface. Compute
    // derivatives outside the fabric branches, fading near grazing angles.
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
    vec3 ax = cross(dy, normal), ay = cross(normal, dx);
    float det = dot(dx, ax);
    vec3 slope = dFdx(relief) * ax + dFdy(relief) * ay;
    normal = normalize(normal - visibleFold * sign(det) * clamp(slope / max(abs(det), 1.e-8), -.27, .27));
  }
`;

export function shadePracticeKit(material: THREE.MeshStandardMaterial) {
  material.roughness = .81;
  material.customProgramCacheKey = () => 'practice-kit-v3';
  material.onBeforeCompile = shader => {
    const varying = 'varying vec3 restPoint;\n';
    shader.vertexShader = varying + shader.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + jointLighting)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nrestPoint = position;');
    shader.fragmentShader = varying + shader.fragmentShader
      .replace('#include <color_fragment>', fabric)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = kitRoughness;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + clothNormal)
      .replace('#include <opaque_fragment>', `
        float facing = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
        float rim = 1. - smoothstep(.0, .51, facing);
        if (h > .82 && h < 1.16) rim *= smoothstep(.094, .17, lateral);
        outgoingLight = outgoingLight * (1. - .16 * rim) + vec3(.05,.071,.075) * rim;
        #include <opaque_fragment>`);
  };
}

const frameFinish = /* glsl */ `
  {
    float stripe = abs(racketPoint.y - .46) + .64 * racketPoint.z;
    float edge = min(abs(stripe - .062), abs(racketPoint.y - .217));
    float detail = 1. - smoothstep(.003, .012, fwidth(racketPoint.y));
    if (stripe < .055 || racketPoint.y < .207) diffuseColor.rgb = vec3(.011,.34,.37);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.71,.84,.8), detail * (1. - smoothstep(.002, .004, edge)));
    if (racketPoint.y > .595 || racketPoint.y < .151) diffuseColor.rgb *= .28;
  }
`;

const gripFinish = /* glsl */ `
  {
    float angle = 290. * racketPoint.y;
    float wrap = dot(racketPoint.xz, vec2(-sin(angle), cos(angle))) * 52.;
    float detail = 1. - smoothstep(.003, .012, fwidth(racketPoint.y));
    diffuseColor.rgb = abs(racketPoint.y) < .094 ?
      vec3(.68,.75,.73) * (.88 - .46 * detail * smoothstep(.59,.99,wrap)) : vec3(.012,.037,.066);
  }
`;

/** The hoop and both throat pieces share one rigid graphite material. */
export function finishRacketMaterials(racket: THREE.Object3D) {
  for (const [name, finish, roughness] of [
    ['RacketHoop', frameFinish, .31], ['RacketHandle', gripFinish, .78],
  ] as const) {
    const mesh = racket.getObjectByName(name);
    if (!(mesh instanceof THREE.Mesh && mesh.material instanceof THREE.MeshStandardMaterial)) continue;
    const material = mesh.material;
    material.roughness = roughness;
    material.customProgramCacheKey = () => 'local-finish-' + name;
    material.onBeforeCompile = shader => {
      const varying = 'varying vec3 racketPoint;\n';
      shader.vertexShader = varying + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nracketPoint = position;');
      shader.fragmentShader = varying + shader.fragmentShader.replace(
        '#include <color_fragment>', '#include <color_fragment>\n' + finish);
    };
    material.needsUpdate = true;
  }
}
