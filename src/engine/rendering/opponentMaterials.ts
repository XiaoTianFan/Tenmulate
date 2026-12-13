import * as THREE from 'three';

// The fitted mesh carries a linear base colour, a panel number and a local
// seam coordinate. Discontinuous panel edges have coincident weighted vertices.
// All surface patterns use the same bind coordinate after mirroring and IK.
const fabric = /* glsl */ `
  float x = restPoint.x, h = restPoint.y, z = restPoint.z, a = abs(x);
  vec3 footprint = fwidth(restPoint);
  float pixel = max(footprint.x, max(footprint.y, footprint.z));
  float fine = 1. - smoothstep(.001, .0036, pixel);
  float fabricDetail = 1. - smoothstep(.007, .026, pixel);
  float width = clamp(.52 * pixel, .0004, .019);
  float panel = floor(panelUV.x + .5), seam = panelUV.y;
  vec3 kit = diffuseColor.rgb;
  float kitRoughness = roughness;
  float relief = 0.;
  vec3 blue = vec3(.011,.03,.071);
  vec3 jade = vec3(.008,.335,.343);
  vec3 pearl = vec3(.84,.913,.94);
  float weave = fine * cos(1430. * h + 495. * x) * sin(1555. * (x + z));
  if (panel == 0.) {
    // Occlusion from the cuff and the turned edge of the shorts.
    float gap = h > 1. ? min(abs(a - .339), abs(a - .674) - .024) :
      min(h - .237, .704 - h);
    kit *= .65 + .35 * smoothstep(.0, .031, gap);
    float warmth = h > 1. ? abs(a - .46) : abs(h - .54);
    kit.gb *= .88 + .12 * smoothstep(.012,.072,warmth);
    kitRoughness = .70;
  } else if (panel == 1. || panel == 4.) {
    // Rib knit with a double welt. Each wrist has its own local coordinate.
    float d = panel == 1. ? seam : min(seam,.049 - seam);
    float ribs = fine * sin(1680. * (panel == 1. ? x + z : h - z));
    if (panel == 1.) {
      kit *= .54 + .46 * smoothstep(.088, .132, h);
      kit = mix(kit,blue,1. - smoothstep(.004-width,.004+width,abs(d-.017)));
      kit = mix(kit,jade,fabricDetail*(1. - smoothstep(.002,.004,abs(d-.028))));
    } else {
      kit = mix(kit, jade, 1.-smoothstep(.003-width,.003+width,abs(d-.007)));
    }
    kit *= .95 + .092*ribs;
    kitRoughness = .88;
    relief = .00012 * ribs;
  } else if (panel == 2.) {
    float stripe = abs(z + .018 + .112*(h-.87));
    float side = smoothstep(.129,.17,a);
    kit = mix(kit, blue*2.1, side*(1.-smoothstep(.025,.036,stripe)));
    kit = mix(kit, jade, side*(1.-smoothstep(.018-width,.018+width,stripe))*
      (1. - smoothstep(.048-width,.048+width,seam + .63*stripe)));
    float line = abs(stripe-.024+.006*sin(11.*h));
    kit = mix(kit, pearl, .63*side*fabricDetail*(1.-smoothstep(.001,.0035,line)));
    float pleat = sin(119.*x + 26.*z + 3.*sin(13.*h - 4.*z)) + .6*sin(136.*z-7.*h);
    kit *= .71+.14*smoothstep(.0,.082,a)+.08*fabricDetail*pleat+.09*weave;
    kit *= 1.-.38*smoothstep(.949,1.016,h);
    relief = .00091*pleat - .0004*(1.-smoothstep(.0,.002,abs(seam-.012)));
    kitRoughness = .73;
  } else if (panel == 3.) {
    // Soft, neutral facial shading and short hair under the brim.
    float grain = fract(52.982 * fract(dot(floor((restPoint.xy + restPoint.zy*.36)*1200.),vec2(.06711,.00584))))-.5;
    float hairline = 1.691 + .58*z + .094*smoothstep(.008,.041,z);
    float hair = smoothstep(hairline-.008,hairline+.019,h+grain*.009*fine) *
      (1.-smoothstep(.016,.041,z))*(1.-smoothstep(.068,.078,a));
    float lipLine = 1.670+.0014*smoothstep(.012,.024,a);
    float lip = length(vec2((h-lipLine)*117.,x*38.));
    float shade = smoothstep(1.69,1.775,h) * smoothstep(-.035,.04,z);
    kit *= .65+.35*smoothstep(1.53,1.652,h);
    kit *= (1.-.38*shade)*(1.+.09*grain*fine);
    float jaw = smoothstep(1.651,1.697,h) * smoothstep(.039,.062,a);
    float socket = length(vec2((h-1.732)*63.,(a-.034)*31.));
    kit *= 1. - .045*jaw - .15*(1.-smoothstep(.35,1.35,socket))*smoothstep(.02,.061,z);
    vec3 darkHair = vec3(.03,.018,.013)*(1.+.46*grain*fine);
    kit = mix(kit, darkHair, hair);
    if (z > .041) {
      float browX = (a-.036)*37.;
      float browY = (h-1.744+.0042*browX*browX+.0008*browX)*391.;
      float arch = length(vec2(browX,browY*(1.+.36*browX)));
      kit = mix(kit,darkHair*1.75,.85*(1.-smoothstep(.68,1.1,arch+.15*grain*fine)));
      float nostril = length(vec2((h-1.693)*365.,(a-.008)*283.));
      kit *= 1.-.48*(1.-smoothstep(.28,1.08,nostril));
      kit = mix(kit, vec3(.322,.119,.078),.72*(1.-smoothstep(.53,1.,lip)));
      float line = length(vec2((h-lipLine)*710.,x*45.));
      kit = mix(kit,vec3(.137,.043,.025),1.-smoothstep(.38,1.,line));
    }
    kitRoughness = .79;
  } else if (panel == 5.) {
    // Swept raglan insert and piping run continuously over the shoulder.
    float arm = smoothstep(.111,.205,a);
    float diagonal = h - 1.509 + .38*(a-.153) - .21*(z+.054);
    float shoulder = smoothstep(-width,width,diagonal)*arm;
    float piping = 1.-smoothstep(.001,.004,abs(diagonal+.007));
    float trim = 1.-smoothstep(.012-width,.012+width,seam);
    kit = mix(kit, mix(jade*.69,blue,smoothstep(.0,.067,diagonal)),shoulder);
    kit = mix(kit,jade,fabricDetail*arm*piping);
    if (a > .29 || (h > 1.465 && a < .106)) {
      kit = mix(kit,blue,trim);
      kit = mix(kit,jade,fabricDetail*(1.-smoothstep(.001,.003,abs(seam-.014))));
    }
    float vent = abs(z + .018 + .209*(h-1.15));
    float flank = smoothstep(.106,.145,a)*(1.-smoothstep(1.308,1.411,h));
    kit = mix(kit,blue,flank*(1.-smoothstep(.019-width,.019+width,vent)));
    float underarm = (1.-smoothstep(.007,.076,abs(a-.193)))*(1.-smoothstep(.0,.111,abs(h-1.364)));
    float load = 1.-smoothstep(1.025,1.331,h);
    float tuck = sin(71.*h+2.2*sin(18.*x)+12.*z);
    float pull = sin(116.*h+28.*x+34.*z+1.8*sin(23.*x-19.*h));
    kit *= .88-.25*underarm+.052*weave + fabricDetail*(.011*pull+(.009+.052*load)*tuck);
    kit *= 1.-.21*smoothstep(1.425,1.562,h)*(1.-smoothstep(.061,.103,a));
    relief = (.000075+.00041*load)*tuck + .000125*pull - .00056*piping*arm;
    kitRoughness = .77;
  } else if (panel == 6.) {
    vec2 iris = vec2(a-.035,h-1.7306);
    kit = mix(vec3(.062,.029,.021),kit*.50,smoothstep(.0053,.0071,length(iris)));
    if (length(iris)<.0035) kit = vec3(.004);
    if (length(iris-vec2(.001,.002))<.00085) kit = pearl;
    kitRoughness=.48;
  } else if (panel == 7.) {
    // The shoe welt runs around the toe box, independently of ankle flex.
    float across = a - .12 - .039*z + .015*smoothstep(.083,.143,z);
    float edge = abs(across);
    float tread = 1.-smoothstep(-1.34,-1.14,seam);
    float lace = max(cos(379.*z-159.*across),cos(379.*z+159.*across));
    float tongue = (1.-smoothstep(.018,.029,edge))*smoothstep(-.054,-.031,z)*(1.-smoothstep(.041,.056,z));
    float lacing = mix(.42,smoothstep(.54,.8,lace),1.-smoothstep(.002,.009,pixel));
    float inlay = seam - .29 - .35*smoothstep(-.035,-.006,-z) + .084*smoothstep(.044,.093,z);
    float flank = (1.-smoothstep(.83,1.14,seam))*smoothstep(-.116,-.083,z)*(1.-smoothstep(.033,.109,z));
    kit = mix(kit,blue,1.-smoothstep(-.106,-.073,z));
    kit = mix(kit,blue,.90*flank*(1.-smoothstep(.17,.21,abs(inlay))));
    kit = mix(kit,jade,.8*flank*(1.-smoothstep(.055,.093,abs(inlay+.08))));
    kit = mix(kit, blue, smoothstep(.058,.083,h)*(1.-smoothstep(-.051,-.027,z)));
    kit = mix(kit,mix(blue,pearl,lacing),tongue);
    kit *= .9+.15*weave;
    kit = mix(kit,pearl*(.71-.13*seam),1.-smoothstep(-.04,.026,seam));
    kit = mix(kit,blue*.8,1.-smoothstep(.02,.08,abs(seam-.05)));
    kit = mix(kit,blue*(.68+.17*fine*cos(558.*z-104.*edge)),tread);
    kitRoughness = .62+.21*max(tongue,tread);
    relief = .00091*lacing*tongue;

  } else if (panel == 8.) {
    float dart = abs(cos(3.*atan(x,z+.008)));
    kit *= .92+.12*weave+.11*smoothstep(.01,.4,seam);
    if (dart<.039) kit*=.61;
    if (seam<.05) kit=jade;
    kitRoughness = .81;
  } else {
    if (abs(seam)>.92) kit = mix(kit,jade*.71,fabricDetail);
    else if (seam<0.) kit*=.56;
    kitRoughness = .74;
  }
  diffuseColor.rgb = kit;
`;

const clothNormal = /* glsl */ `
  {
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
    vec3 ax = cross(dy, normal), ay = cross(normal, dx);
    float det = dot(dx, ax);
    vec3 slope = dFdx(relief) * ax + dFdy(relief) * ay;
    normal = normalize(normal - fabricDetail * sign(det) * clamp(slope / max(abs(det), 1.e-8), -.22, .22));
  }
`;

export function shadePracticeKit(material: THREE.MeshStandardMaterial) {
  material.roughness = .81;
  material.customProgramCacheKey = () => 'tennis-athlete-v1';
  material.onBeforeCompile = shader => {
    const varying = 'varying vec3 restPoint; varying vec2 panelUV;\n';
    shader.vertexShader = varying + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nrestPoint = position; panelUV = uv;');
    shader.fragmentShader = varying + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + fabric)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = kitRoughness;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + clothNormal)
      .replace('#include <opaque_fragment>', `
        float facing = clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
        float rim = 1. - smoothstep(.0, .46, facing);
        outgoingLight = outgoingLight * (1. - .11 * rim) + vec3(.035,.049,.055) * rim;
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
