import * as THREE from 'three';
import type { VenueId } from '../../domain/environment';
import { FixtureUniforms } from './venueLuminaires';
import { bowls, halls, type Bowl } from './venueSections';
import { fitArmrests, fitSeatHinges } from './seatSectors';
import { gardenCarriageRise, gardenWings } from './bowlDetails';

// Folded seats in the light assets lack the baked occlusion of the full
// models. Interpolating the backrest gradient costs no additional texture.
function shadeSeats(mesh: THREE.InstancedMesh, material: THREE.MeshStandardMaterial) {
  if (mesh.geometry.hasAttribute('color')) return;
  const position = mesh.geometry.getAttribute('position');
  const tint = new Uint8Array(position.count * 3);
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox!;
  for (let i = 0; i < position.count; i++) {
    const height = (position.getY(i) - min.y) / Math.max(max.y - min.y, .001);
    const front = (position.getZ(i) - min.z) / Math.max(max.z - min.z, .001);
    tint.fill(Math.round(255 * Math.min(1, .32 + height * .65 + front * .34)), i * 3, i * 3 + 3);
  }
  mesh.geometry.setAttribute('color', new THREE.BufferAttribute(tint, 3, true));
  material.vertexColors = true;
}

// The compact seat is a pair of flat cards. Preserve the four-triangle
// budget while shaping the lip, curved shell and shadow at the hinge.
function contourSeat(mesh: THREE.InstancedMesh, material: THREE.MeshStandardMaterial) {
  const geometry = mesh.geometry;
  const p = geometry.getAttribute('position');
  if (p.count !== 8 || geometry.index?.count !== 12) return;
  if (!geometry.hasAttribute('seatProfile')) {
    const profile = new Int8Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      profile[2 * i] = Math.sign(p.getX(i));
      profile[2 * i + 1] = p.getY(i) > 0 ? 1 : p.getZ(i) > 0 ? -1 : 0;
    }
    geometry.setAttribute('seatProfile', new THREE.BufferAttribute(profile, 2));
  }
  material.vertexColors = true;
  material.customProgramCacheKey = () => 'venue-contoured-seat';
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute vec2 seatProfile; varying vec2 shell;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        objectNormal.x -= .22 * seatProfile.x;
        shell = seatProfile;
        vColor.rgb *= .88 + .18 * fract(float(gl_InstanceID) * .38197);`);
    shader.fragmentShader = 'varying vec2 shell;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float lip = max(abs(shell.x), abs(shell.y) + .56 * max(0., abs(shell.x) - .65));
        float span = fwidth(lip);
        float detail = 1. - smoothstep(.10,.37,span);
        if (lip > 1.21 - .21 * detail) discard;
        float rolled = 1. - smoothstep(.0, .095, abs(lip - .86));
        float edge = smoothstep(.88,1.,lip);
        float hinge = smoothstep(0.,.36,abs(shell.y));
        diffuseColor.rgb *= (.70 + .33 * hinge) * (1. + detail * (.24 * rolled - .46 * edge));`);
  };
}

// Each step in the exported aisle is half a row below its neighbouring
// terrace slab. The slab masks every other tread. Bring both half-steps
// above it and move the vertical faces a few millimetres off the riser.
function dressTier(mesh: THREE.Mesh, material: THREE.MeshStandardMaterial, bowl: Bowl, garden: boolean) {
  const index = Number(/^Tier_(\d)_/.exec(mesh.name)?.[1]) - 1;
  const tier = bowl.tiers[index];
  if (!tier) return;
  const step = /aisle_steps|stair_treads|aisle_treads|fan_stairs/.test(mesh.name);
  const riser = mesh.name.endsWith('_riser_faces');
  if (step) {
    mesh.position.y += tier.rise / 2;
    const inset = .9995;
    mesh.position.x *= inset;
    mesh.position.z *= inset;
    mesh.scale.x *= inset;
    mesh.scale.z *= inset;
    // Some step quads in the chamfered bowl have reversed winding.
    material.side = THREE.DoubleSide;
    material.color.set(garden ? 0x888c76 : 0xb8b6a8);
    material.emissive.setRGB(.027, .030, .031);
  }
  // Retain the baked ambient term. Upper riser edges and the thin strip
  // under the first-row shoes have less access to sky than exposed nosings.
  const geometry = mesh.geometry;
  const p = geometry.getAttribute('position');
  const baked = geometry.getAttribute('color');
  const rgb = new Uint8Array(p.count * 3);
  const v = new THREE.Vector3();
  const first = tier.base - tier.rise;
  // The original hard-court exports close the front of the upper tier twice.
  // Keep the continuous glazed fascia. The buried riser fights it for depth
  // even with a still camera. Work in metres after GLB dequantization.
  const buried = riser && index === 1 && bowl === bowls['hard-open-arena']
    ? new Uint8Array(p.count) : undefined;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    const row = (v.y - first) / tier.rise;
    if (buried && row < .5) buried[i] = 1;
    const edge = Math.min(.5, Math.abs(row - Math.round(row))) * 2;
    const shade = step ? 1 - edge * .72 : riser ? .75 : row < 1.1 ? .48 : .81;
    for (let c = 0; c < 3; c++) {
      rgb[3 * i + c] = Math.round(255 * shade * (baked ? baked.getComponent(i, c) : 1));
    }
  }
  if (buried && geometry.index) {
    const indices = geometry.index.array;
    const visible: number[] = [];
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      if (!buried[a] && !buried[b] && !buried[c]) visible.push(a, b, c);
    }
    if (visible.length !== indices.length) geometry.setIndex(visible);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(rgb, 3, true));
  material.vertexColors = true;
}

// World-space seams use derivative filtering so a line narrows smoothly
// into the distance. 'section' holds the dimensions of the current finish.
const panelFunctions = `
  varying vec3 architecturalPoint;
  uniform vec4 section;
  uniform float fixtureLevel;
  uniform vec3 fixtureTint;
  uniform vec4 hallDaylight;
  float reveal(float s, float width) {
    float d = abs(fract(s + .5) - .5);
    float aa = max(.001, .55 * fwidth(s));
    return (1. - smoothstep(width - aa, width + aa, d)) * min(1., 1.5 * width / aa);
  }
`;

// The clay roof has a 62 m wide fixed aperture. Its moving leaves park
// against one end, overlapping the fixed canopy. Only the lip sees the
// full sky hemisphere. Past it the trusses receive mainly bounced light.
const roofShade = `
  float recess = max(abs(p.x) - 31., max(1.5 - p.z, p.z - 31.));
  float deep = smoothstep(.0, 21., recess);
  float overlap = (1. - smoothstep(.0, 1.5, p.z)) * (1. - smoothstep(27.2,28.5,p.y));
  vec3 bounce = mix(vec3(.51,.43,.40), vec3(.205,.165,.17), deep) * (1. - .34 * overlap);
`;

// The etched glass passes broad shapes and colours, losing small details.
// Interpolate a few horizontal samples instead of rendering a second scene.
const throughGlass = `
  float skyline(float x) {
    vec2 k = fract((floor(x) + vec2(.0,1.)) * .1031);
    k *= k + 33.33;
    k = fract(2. * k * k);
    return mix(k.x,k.y,smoothstep(.0,1.,fract(x))) - .5;
  }
`;

// Share one shader across the halls. The fourth component selects the
// roof profile independently of fixture height and the selected lighting.
function daylightProfile(tint: number, profile: 'timber' | 'truss' | 'vault') {
  const { r, g, b } = new THREE.Color(tint);
  return new THREE.Vector4(r, g, b, profile === 'timber' ? -1 : profile === 'vault' ? 1 : 0);
}

const hallSky: Partial<Record<VenueId, THREE.Vector4>> = {
  'timber-hall': daylightProfile(0xf4d3a1, 'timber'),
  'clay-stadium': daylightProfile(0x9ac4f3, 'truss'),
  'covered-grass-arena': daylightProfile(0xc7e8dc, 'vault'),
};

const finishes = {
  padding: `
    bool sidePanel = abs(p.x)-section.x > abs(p.z)-section.y;
    float along = sidePanel ? p.z : p.x;
    float edge = (sidePanel ? section.w : section.z) - p.y;
    float toe = smoothstep(.0, .29, p.y);
    float cove = smoothstep(.0, .21, edge);
    float fold = abs(fract(along * .50 + .5) - .5);
    float panel = smoothstep(.0, .046, fold) * .045 + .955;
    float stitches = reveal(along * .50, .005);
    float welt = 1. - smoothstep(.009, .025, abs(edge - .09));
    float kick = 1. - smoothstep(.009, .025, abs(p.y - .12));
    float crown = smoothstep(.06, .36, fold);
    float roll = 1. - smoothstep(.0, .033, abs(edge - .125));
    float dots = reveal(along * 1.5, .019) * (1. - smoothstep(.0,.016,abs(edge - .052)));
    float rubbed = (.5 + .5 * sin(along * 1.8 + 3. * sin(along * .44))) * (1. - smoothstep(.08, .55, p.y));
    outgoingLight = (outgoingLight * (1.01 + .05 * crown) + diffuseColor.rgb * .078)
      * (.33 + .67 * toe) * (.45 + .55 * cove) * panel
      * (1. - .36 * stitches) * (1. - .36 * (welt + kick)) * (1. + .28 * roll + .11 * rubbed)
      + vec3(.12,.15,.16) * dots;`,
  tunnel: `
    float recess = max(0., abs(p.x) - section.x);
    float side = abs(abs(p.z) - section.y);
    float corners = smoothstep(.0, .35, min(p.y, section.z - p.y));
    float openEnd = 1. - smoothstep(.0, section.w, recess);
    float door = smoothstep(section.w - .11, section.w, recess) * abs(dot(normal,viewMatrix[0].xyz));
    float split = 1. - smoothstep(.013, .035, side);
    float threshold = smoothstep(.06,.50,p.y);
    float slot = 1. - smoothstep(.05, .27, abs(recess - .48));
    float draw = smoothstep(.0, section.z, p.y);
    float pool = (.17 + .83 * slot) * (.42 + .58 * draw);
    float tile = reveal(recess * 1.25, .011) * (1. - door);
    float panel = smoothstep(.11, .22, side) * (1. - smoothstep(.84, .95, side));
    float lite = smoothstep(1.24, 1.31, p.y) * (1. - smoothstep(1.79, 1.84, p.y));
    vec3 glass = vec3(.024, .051, .066) * (.42 + 1.2 * draw) * panel * lite;
    vec3 revealLight = vec3(.108, .093, .073) * pool * (1. - door);
    outgoingLight = ((outgoingLight * (.56 + .52 * openEnd) + revealLight)
      * (.38 + .62 * corners) * (.57 + .43 * threshold) * (1. - .42 * tile)
      + (glass + vec3(.011, .016, .023)) * door) * (1. - .75 * split * door);`,
  glazing: `
    // Reflected light from the opposite stand and ceiling, with a second
    // layer of cooler glass. Vary the parallax across individual bays.
    vec3 view = normalize(cameraPosition - p);
    float h = p.y < section.z ? (p.y - section.x) / section.y : (p.y - section.z) / section.w;
    float bay = (abs(p.x) + abs(p.z)) / 2.5;
    float pane = fract((floor(bay) + 7.) * .38197);
    float tilt = (.5 - pane) * .095;
    float horizon = h - view.y * .6 + tilt;
    float sky = smoothstep(.41, .49, horizon) * (1. - smoothstep(.95, 1., horizon));
    float revealEdge = smoothstep(.0,.17,h) * (1. - smoothstep(.76,1.,h));
    float columns = reveal(bay, .018);
    float lamp = smoothstep(.66,.74,h) * (1.-smoothstep(.79,.86,h)) * step(.54,pane);
    float mullion = reveal((bay + .12 + tilt) * 3., .08) * (1. - smoothstep(.43,.56,horizon));
    outgoingLight = (outgoingLight * .48 + vec3(.025,.044,.055) * (.4 + pane * .8)
      + vec3(.061,.088,.125) * sky + vec3(.46,.31,.16) * lamp * (.46 + fixtureLevel))
      * (1. - .48 * mullion)
      * (.33 + .67 * revealEdge) * (1. - .69 * columns);`,
  canopy: `
    float radius = length(p.xz);
    float underEdge = smoothstep(.0, 3., min(abs(p.y-section.x), 3.));
    float radial = atan(p.z, p.x) * 20.37183;
    float bays = reveal(radial, .013);
    float panels = reveal(radius * .81, .023);
    float stepShade = .91 + .09 * fract((floor(radial) + 64.) * .38197);
    float pool = (1. - smoothstep(.0, 5.5, abs(abs(p.x) - section.y)))
      * (1. - smoothstep(25., 29., abs(p.z)));
    float lightGap = abs(fract(p.z / section.z + .5) - .5);
    vec3 reflected = vec3(.015,.017,.022) + vec3(.16,.12,.075) * pool * (1. - smoothstep(.0,.43,lightGap));
    if (section.w > .5) {
      // Pressed rectangular panels on the lower garden canopy.
      bays = reveal(p.x / 2.45, .014);
      panels = max(reveal(p.z / 1.2, .021), reveal(p.x / .6125, .012));
    } else {
      vec2 corner = max(abs(p.xz) - vec2(6.3, 15.3), vec2(0.));
      float lip = 1. - smoothstep(.0, 4.5, abs(length(corner) - 37.1));
      reflected += vec3(.042,.033,.02) * lip;
    }
    outgoingLight = (outgoingLight * stepShade + diffuseColor.rgb * .052 + reflected * fixtureLevel)
      * (1. - .52 * bays) * (1. - .38 * panels) * (1. - .29 * underEdge);`,
  membrane: `
    ${roofShade}
    float wing = step(28., p.y);
    float pitch = mix(4., 100. / 22., wing);
    float rib = reveal(p.x / pitch, .021);
    float pleat = reveal(p.x * 4. / pitch, .006);
    float lap = abs(fract((1.5 - p.z) / 4.225 + .5) - .5);
    float seam = 1. - smoothstep(.0, .26, lap);
    float under = 1. - smoothstep(-.28,.0,dot(normal, viewMatrix[1].xyz));
    outgoingLight = (outgoingLight + vec3(.023,.023,.021) * fixtureLevel)
      * (1. - .33 * rib) * (1. - .15 * pleat) * (1. - .27 * wing * seam)
      * mix(vec3(1.), bounce, under);`,
  truss: `
    ${roofShade}
    float under = smoothstep(-1., 3., p.y - cameraPosition.y);
    outgoingLight *= mix(vec3(1.), bounce * vec3(.70,.77,.86), under);`,
  gardenEnclosure: `
    // Folded enamel behind the top deck. Azimuth keeps the reveal pitch
    // continuous through curved corners, including the north-south seam.
    float bay = atan(p.x, p.z) * 11.459156;
    float u = abs(fract(bay + .5) - .5);
    float variation = fract(floor(bay + .5) * .381966);
    float depth = smoothstep(20.38,20.9,p.y) * (1. - smoothstep(23.08,23.75,p.y));
    float joint = max(reveal(bay + .5,.014), reveal((p.y - 20.4) / .74, .018));
    float ridge = reveal(bay * 12., .088);
    float lip = reveal(bay * 12. - .20, .081);
    float vents = smoothstep(21.42,21.50,p.y) * (1. - smoothstep(22.73,22.86,p.y));
    float aperture = (1. - smoothstep(.26,.32,u)) * vents;
    float louvres = reveal((p.y - 21.52) / .23, .10);
    float panel = (1. - .60 * joint) * (1. - .49 * ridge + .30 * lip);
    vec3 paint = (outgoingLight * vec3(.84,1.14,1.09) + vec3(.005,.018,.012)) * panel;
    vec3 recess = vec3(.004,.009,.010) + vec3(.012,.028,.021) * louvres;
    vec3 deck = mix(paint, recess, aperture);
    float lamp = (1. - smoothstep(.11,.13,u)) * (1. - smoothstep(.05,.10,abs(p.y - 23.04)));
    float pool = (1. - smoothstep(.04,.4,u)) * (1. - smoothstep(.03,1.15,abs(p.y - 23.04)));
    vec3 indirect = vec3(1.,.86,.63) * (.52 + .48 * variation) * (.43 + .66 * fixtureLevel);
    deck += indirect * (lamp * .67 + .063 * pool);
    outgoingLight = mix(outgoingLight, deck * (.29 + .71 * depth), smoothstep(19.5,20.4,p.y));`,
  gardenWindows: `
    // Straight press boxes turn into sixteen glazed bays per corner.
    // Reflect the opposite eave and the bank of terraces, with parallax
    // on the internal blinds and the lights behind the glass.
    float h = (p.y - section.x) / section.y;
    vec2 corner = vec2(abs(p.x),p.z) - vec2(15.7312,25.5312);
    float bay = corner.x < 0. ? p.x / 2.5 : sign(p.x) * (7. + atan(corner.x,corner.y) * 10.185916);
    float family = fract(floor(bay) * .61804 + .48);
    vec3 eye = normalize(cameraPosition - p);
    vec3 reflected = reflect(-eye, transformNormalByInverseViewMatrix(normal, viewMatrix));
    float tilt = (family - .5) * .17;
    float horizon = h + tilt + .63 * reflected.y;
    float court = smoothstep(.24,.49,horizon);
    float roof = smoothstep(.64,.97,horizon);
    float revealEdge = smoothstep(.0,.18,h) * (1. - smoothstep(.78,1.,h));
    float sash = max(reveal(bay,.034), reveal(h - .21,.021));
    float blind = reveal((bay + reflected.x * .16) * 7., .14);
    float glint = (1. - smoothstep(.016,.046,abs(h - .78 - tilt)))
      * (1. - smoothstep(.18,.31,abs(fract(bay + reflected.x * .13)-.5)));
    vec3 glass = mix(vec3(.019,.031,.028),vec3(.072,.108,.146),court) * (.84 + .29 * family);
    glass = mix(glass,vec3(.022,.042,.046), roof * .74);
    glass *= (1. - .38 * blind * (1. - court)) * (1. - .59 * clamp(fixtureLevel,.0,1.));
    vec3 lamp = vec3(.78,.61,.38) * glint * step(.39,family) * (.37 + .55 * fixtureLevel);
    outgoingLight = (outgoingLight * .36 + glass + lamp)
      * (.31 + .69 * revealEdge) * (1. - .70 * sash);`,
  gardenDeck: `
    // Signed distance from the inboard nosing of each rounded landing.
    bool low = p.y < 9.;
    bool high = p.y > 18.;
    float base = section.y > .5 ? 19.8 : low ? 5.12 : high ? 20.4 : 16.87;
    float start = low ? 8.88 : high ? 34.91 : 29.72;
    float width = low ? 1.6 : high ? 2.5 : .75;
    vec2 d = abs(p.xz) - vec2(8.7,18.5) - start * .22;
    float offset = length(max(d,0.)) - (3.5 + start * .78);
    float edge = smoothstep(.0,.48,min(offset,width-offset));
    float revealLine = 1. - smoothstep(.013,.031,abs(offset - .19));
    float tile = max(reveal(p.x / .91,.008), reveal(p.z / .91,.008));
    float bay = atan(p.x,p.z) * (section.y > .5 ? 12.732395 : low ? 20.37183 : 30.55775);
    float seam = reveal(bay, .008);
    float tread = abs(dot(normal,viewMatrix[1].xyz));
    float paving = (.48 + .52 * edge) * (1. - .46 * tile) * (1. - .32 * revealLine);
    float rim = smoothstep(.0,.28,abs(p.y - base));
    float riser = (.56 + .31 * rim) * (1. - .53 * seam);
    float rib = reveal(bay * 8., .065);
    float cap = 1. - smoothstep(.007,.023,abs(p.y - base - .69));
    vec3 rail = (outgoingLight + vec3(.002,.012,.007) + vec3(.043,.047,.026) * cap)
      * (1. - .66 * seam) * (1. - .40 * rib) * (.51 + .49 * rim);
    // Enamel soffit edge. Graze the returns directly behind the lamps.
    if (section.y > .5) {
      vec2 lamp = vec2(abs(p.x) - 30.5, fract(p.z / 11. + .5) * 11. - 5.5);
      float falloff = 1. / (1. + 1.35 * dot(lamp, lamp));
      rail += vec3(.005,.011,.008) + fixtureTint * .090 * fixtureLevel * falloff;
    }
    outgoingLight = mix(outgoingLight * mix(riser,paving,tread), rail, section.x);`,
  concourse: `
    vec2 d = abs(p.xz) - section.xy;
    float offset = max(max(d.x, d.y), (d.x + d.y + section.z) / (2. - section.w));
    float back = p.y < 12.5 ? 21.57 : p.y < 20. ? 22.32 : 36.;
    float light = smoothstep(.0, 1.06, back - offset);
    float fascia = 1. - abs(dot(normal,viewMatrix[1].xyz));
    float tiles = max(reveal(p.x / 1.2, .006), reveal(p.z / 1.2, .006));
    float ledge = 1. - smoothstep(.0, .20, abs(offset - 18.90));
    float joint = reveal((abs(p.x)+abs(p.z)) / 3.6, .005);
    float top = .57 * (.37 + .63 * light) * (1. - .35 * tiles) * (1. - .46 * ledge);
    float face = (1. - .40 * joint) * (.44 + .56 * smoothstep(13.68,13.95,p.y));
    outgoingLight *= mix(top,face,fascia);`,
  clerestory: `
    float side = abs(p.x) / section.x;
    float top = smoothstep(section.z - .2, section.z, p.y);
    // Match the fixed, symmetric frame on both end walls.
    bool vault = hallDaylight.w > .5;
    bool timber = hallDaylight.w < -.5;
    float rise = vault ? sqrt(max(.0, 1. - side * side)) : 1. - side;
    float h = mix((p.y - 4.) / (section.z - 5.3), (p.y - section.z) / max(.1, rise * (section.w - section.z)), top);
    float vertical = clamp(h, .0, 1.);
    float frame = mix((p.x + section.x - .5) / .95, p.x / 1.9, top);
    float jamb = abs(fract(frame + .5) - .5);
    float lintel = smoothstep(.0, .085, vertical) * (1. - smoothstep(.88, 1., vertical));
    float glass = .93 + .07 * fract(floor(frame) * .382 + 2.);
    float shade = (.62 + .38 * smoothstep(.0,.13,jamb)) * (.56 + .44 * lintel);
    // Stronger parallax in the near tree line, more diffuse hills behind.
    vec2 sight = normalize(p-cameraPosition).xy;
    float x = p.x + 3.8 * sight.x + sign(p.z) * (vault ? -9.2 : timber ? 8.2 : 2.7);
    float y = p.y + 3.8 * sight.y;
    float ridge = skyline((x + 5. * sight.x) * .118 + 3.7);
    float crown = skyline(x * (timber ? .31 : .23) - 5.);
    float leaf = skyline(x * .94 + p.y * .17);
    float groveEdge = max(1. - smoothstep(.0,8.6,abs(x - .2)),
      .52 * (1. - smoothstep(.0,7.8,abs(x + 20.3))));
    float branch = skyline(x * .413 - 2.3);
    float canopy = (vault ? 6.21 : timber ? 5.53 : 6.24)
      + (vault ? 4. : 2.6) * ridge + 1.99 * crown + 1.14 * leaf
      + (vault ? 5.5 : timber ? 3.6 : .65) * groveEdge + (vault ? 1.98 : .85) * branch;
    float trees = 1. - smoothstep(-.7,1.0,y - canopy);
    float hills = 1. - smoothstep(-1.6,1.5,y - canopy - 1.22 + crown);
    vec3 grove = vault ? vec3(.24,.42,.23) : timber ? vec3(.32,.35,.17) : vec3(.18,.34,.47);
    grove *= (.90 + .47 * crown + .22 * leaf + .25 * branch) * (.76 + .31 * smoothstep(4.,7.8,y));
    // Cool upper sky through a broad band of soft, high cloud.
    float high = smoothstep(6.9,section.w + 1.,y);
    float bank = section.z + 1.35 + 2.4 * skyline(x * .087 + 11.) + 1.28 * ridge;
    float cloud = 1. - smoothstep(.03,1.72,abs(y - bank));
    vec3 sky = mix(hallDaylight.rgb * 1.65 + vec3(.11,.14,.17),
      vault ? vec3(.47,1.,1.91) : timber ? vec3(.57,.76,1.) : vec3(.43,.75,1.13), high);
    sky += vec3(.49,.47,.45) * cloud;
    vec3 tint = mix(sky, mix(grove,sky,.47), hills);
    tint = mix(tint,grove,trees);
    vec2 glow = (vec2(p.x,y) - vec2(timber ? 9.6 : -6.4, vault ? 10.2 : 7.3)) * vec2(.16,.31);
    vec3 wash = timber ? vec3(1.65,.86,.31) : vault ? vec3(.95,1.1,.95) : vec3(.52,.66,.77);
    tint += wash / (1. + dot(glow, glow)) * (1. - .75 * trees);
    float daylight = (.70 + .24 * smoothstep(4.,8.,y)) * (1. - .32 * side);
    float seal = reveal(frame, .013) * top;
    float transom = 1. - smoothstep(.07,.28,abs(p.y - (4. + (section.z - 5.3) * .62)));
    // A broad reflection from the nearest pair of suspended lights moves
    // across the etched glass. Project into the mirrored fixture plane.
    vec2 reflected = p.xy + (p.xy - cameraPosition.xy) * ((abs(p.z) - 16.) / max(.5, abs(p.z - cameraPosition.z)));
    vec2 lamp = abs(reflected) - vec2(7.,section.y);
    vec2 centre = vec2(lamp.x * .63, lamp.y * 1.65);
    float glint = .92 / (1. + 2.7 * dot(centre, centre));
    outgoingLight = (outgoingLight*.22 + tint * daylight * glass + fixtureTint * fixtureLevel * glint)
      * shade * (1. - .68 * seal) * (1. - .22 * transom);`,
  walkway: `
    vec2 d = abs(p.xz);
    float wall = min(section.x - d.x, section.y - d.y) - .16;
    float terrace = max(d.y - 17.6, max(12.39 - d.x, d.x - section.z));
    float boards = min(max(abs(d.y - 21.4) - .1, d.x - 12.2), max(abs(d.x - 12.15) - .09, d.y - 17.6));
    float shade = smoothstep(.0, .82, min(wall,min(terrace,boards)));
    float joints = max(reveal(p.x / 1.2, .006), reveal(p.z / 1.2, .006));
    outgoingLight *= (.19 + .55 * shade) * (1. - .42 * joints);`,
  roofLight: `
    float bay = (section.y - .4) / 5.;
    float ribGap = abs(fract(p.z / bay + .5) - .5);
    float frame = max(reveal(p.x / 1.5, .015), reveal(p.z * 2. / bay, .008));
    float seal = smoothstep(.0, .18, ribGap);
    outgoingLight = (outgoingLight * .31 + hallDaylight.rgb * 1.65 + vec3(.12,.16,.24))
      * (.45 + .55 * seal) * (1. - .64 * frame);`,
  plaster: `
    float floorFill = smoothstep(.0, 3.8, p.y);
    float corner = smoothstep(0., 3., max(section.x - abs(p.x), section.y - abs(p.z)));
    float bay = (section.y - .4) / 5.;
    float ribGap = abs(fract(p.z / bay + .5) - .5) * bay;
    float ribs = smoothstep(.12, 1.25, ribGap);
    float side = smoothstep(section.x - .55, section.x - .2, abs(p.x));
    float wash = mix(floorFill, ribs, side);
    float joints = max(reveal(mix(p.x / 1.90, p.z / bay * 3., side), .007), reveal(p.y / 2., .006));
    float top = 1. - smoothstep(section.z - 1.2, section.z, p.y);
    float glazing = 1. - smoothstep(.0, .46, abs(p.y - 4.));
    float underSill = 1. - smoothstep(.0, .43, 2.5 - p.y);
    float cove = 1. - smoothstep(.0, .32, p.y);
    outgoingLight *= (.52 + .48 * corner) * (.44 + .60 * wash)
      * (1. - .60 * cove) * (1. - .50 * underSill * (1. - side) * step(p.y, 2.5))
      * (.59 + .41 * top) * (1. - .38 * joints) * (1. - .41 * glazing * (1. - side));
    // Diffuse return at the end-wall sills and nearby side reveals.
    float jamb = smoothstep(section.y - 6., section.y, abs(p.z)) * side;
    outgoingLight += (vec3(.014) + hallDaylight.rgb * .10)
      * floorFill * ((1. - side) * (.38 + .41 * glazing) + jamb) * corner;
    // Compact exports omit the thousands of acoustic slat faces. Match
    // their pitch and shade the backing behind the full model's slats.
    float band = step(2.5, p.y) * step(p.y, 3.9) * (1. - side);
    float lath = reveal((p.x + section.x - .30) / .18, .21) * section.w;
    float joint = reveal((p.x + .08) / 3.8, .008);
    float closure = smoothstep(.0, .23, min(3.9 - p.y, p.y - 2.5));
    vec3 base = vec3(.075,.054,.036) + vec3(.22,.107,.043) * lath;
    outgoingLight = mix(outgoingLight, base * corner * (.52 + .48 * closure) * (1. - .35 * joint), band);`,
  absorber: `
    float board = step(3.84, p.y) * step(p.y, 6.16) * step(abs(p.z), 17.94);
    float slat = reveal((p.z + 17.8) / .16, .20);
    float endcap = smoothstep(.0, .13, min(p.y - 3.8, 6.2 - p.y));
    vec3 oak = vec3(.205, .119, .064) * (.40 + .96 * slat);
    outgoingLight = mix(outgoingLight, oak * (.44 + .56 * endcap) * section.w, board);`,
  lining: `
    float bay = (section.y-.4)/5.;
    float ribGap = abs(fract(p.z/bay+.5)-.5)*bay;
    float daylight = 1.-smoothstep(.8,7.,abs(p.x));
    float occlusion = smoothstep(.0,1.18,ribGap);
    float panels = max(reveal(p.x * .83, .011), reveal(p.z * 3. / bay, .007));
    float corrugation = reveal(p.x * 4.15, .041);
    outgoingLight = (outgoingLight + (vec3(.031) + hallDaylight.rgb * .16) * daylight)
      * (.43+.57*occlusion) * (1.-.37*panels) * (1. - .09 * corrugation);`,
  diffuser: `
    float louver = reveal(p.x / .34, .025);
    float lens = reveal(p.z / .27, .025);
    vec3 led = mix(vec3(1.), fixtureTint, .66);
    outgoingLight = outgoingLight * .42 + led * fixtureLevel * (4.3 - 2.3 * max(louver,lens));`,
};

type Finish = keyof typeof finishes;

function finishMaterial(
  material: THREE.MeshStandardMaterial, finish: Finish, section: THREE.Vector4, fixtures: FixtureUniforms,
  daylight?: THREE.Vector4,
) {
  material.customProgramCacheKey = () => 'venue-finish-' + finish;
  material.onBeforeCompile = shader => {
    shader.uniforms.section = { value: section };
    shader.uniforms.fixtureLevel = fixtures.fixtureLevel;
    shader.uniforms.fixtureTint = fixtures.fixtureTint;
    if (daylight) shader.uniforms.hallDaylight = { value: daylight };
    shader.vertexShader = 'varying vec3 architecturalPoint;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        architecturalPoint = (modelMatrix * vec4(position,1.)).xyz;`);
    shader.fragmentShader = panelFunctions + (finish === 'clerestory' ? throughGlass : '') + shader.fragmentShader
      .replace('#include <opaque_fragment>', `{
        vec3 p = architecturalPoint;
        ${finishes[finish]}
      }
      #include <opaque_fragment>`);
  };
}

export function addGalleryGlazing(root: THREE.Group, venue: VenueId, fixtures: FixtureUniforms) {
  const garden = venue === 'grass-center-court';
  const [x, z, base, top] = garden ? [15.03, 53.96, 17.67, 20.12] : [26.25, 58.05, 24.11, 26.14];
  const vertices: number[] = [], indices: number[] = [];
  for (const k of garden ? [1] : [-1, 1]) {
    const n = vertices.length / 3;
    vertices.push(k * x, base, k * z, -k * x, base, k * z, -k * x, top, k * z, k * x, top, k * z);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  if (garden) gardenWings(bowls[venue]!, ([x1, z1], [x2, z2]) => {
    const n = vertices.length / 3;
    vertices.push(x2, base, z2, x1, base, z1, x1, top, z1, x2, top, z2);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const glass = new THREE.MeshStandardMaterial({ color: 0x32473e, metalness: .24, roughness: .21 });
  finishMaterial(glass, garden ? 'gardenWindows' : 'glazing', new THREE.Vector4(base, top - base, 99, 1), fixtures);
  const panel = new THREE.Mesh(geometry, glass);
  panel.name = 'Gallery glazing';
  panel.receiveShadow = true;
  root.add(panel);
}

/** Use the existing wall/roof draws. World coordinates keep seams continuous
 * across quantized meshes and eliminate a second screen-space lighting pass. */
export function dressStands(mesh: THREE.Mesh, venue: VenueId, fixtures = new FixtureUniforms(), compact = false) {
  const source = mesh.material;
  if (!(source instanceof THREE.MeshStandardMaterial)) return;
  if (mesh instanceof THREE.InstancedMesh) {
    if (/seating|moulded polypropylene/i.test(source.name)) {
      shadeSeats(mesh, source);
      if (compact) contourSeat(mesh, source);
      else fitSeatHinges(mesh);
    }
    return;
  }
  // Glass, padding, metal and stone are shared with furniture and court
  // objects in several GLBs. Split only the surfaces receiving a finish.
  const unique = () => mesh.material = source.clone();
  const bowl = bowls[venue];
  const hall = halls[venue];
  const { name } = mesh;
  if (bowl && name.startsWith('Tier_')) {
    if (name.endsWith('_seat_pedestals_and_arms')) {
      fitArmrests(mesh, bowl, venue === 'grass-center-court');
    } else if (/aisle_steps|stair_treads|aisle_treads|fan_stairs|riser_faces|precast_terraces/.test(name)) {
      dressTier(mesh, unique(), bowl, venue === 'grass-center-court');
    } else if (/recessed_terrace/.test(name)) {
      unique().color.multiplyScalar(.38);
    }
  } else if (bowl && mesh.userData.arenaPart === 'perimeterWall') {
    const material = unique();
    material.color.set(bowl.padding);
    material.roughness = .77;
    finishMaterial(material, 'padding', new THREE.Vector4(bowl.x, bowl.z, bowl.wall, bowl.wall), fixtures);
  } else if (venue === 'grass-center-court' && (mesh.userData.role === 'concertina-roof-truss'
    || mesh.userData.role === 'folded-roof-fabric' || name === 'Roof_carriage_wheels_and_drive_housings')) {
    mesh.position.y += gardenCarriageRise;
  } else if (venue === 'grass-center-court' && name === 'Concertina_rails_supports_and_travel_beams') {
    // Keep just the four full-length sections of track. The old free
    // hanging props are replaced by braced brackets in gardenRoof.
    const { geometry } = mesh;
    const p = geometry.getAttribute('position');
    const v = new THREE.Vector3();
    const rails: number[] = [];
    for (const i of geometry.index?.array ?? []) {
      if (Math.abs(v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).z) > 47.9) rails.push(i);
    }
    if (rails.length === 4 * 12 * 3) geometry.setIndex(rails);
  } else if (venue === 'grass-center-court' && name === 'Continuous_inner_enclosure_and_rear_canopy_reveal') {
    finishMaterial(unique(), 'gardenEnclosure', new THREE.Vector4(), fixtures);
  } else if (venue === 'grass-center-court' && /^Continuous_(dark_concourse_parapets|narrow_concourse_landings)$/.test(name)) {
    const parapet = name.endsWith('parapets');
    const material = unique();
    if (parapet) material.side = THREE.DoubleSide;
    finishMaterial(material, 'gardenDeck', new THREE.Vector4(parapet ? 1 : 0, 0, 0, 0), fixtures);
  } else if (venue === 'grass-center-court' && name === 'Deep_curved_canopy_aperture_fascia') {
    // The visible inner face of the downstand was culled from the court.
    const edge = unique();
    edge.side = THREE.DoubleSide;
    edge.color.set(0x344e42);
    finishMaterial(edge, 'gardenDeck', new THREE.Vector4(1, 1, 0, 0), fixtures);
  } else if (bowl && name === 'Continuous_hospitality_concourse_slabs') {
    finishMaterial(unique(), 'concourse', new THREE.Vector4(bowl.x, bowl.z, bowl.corner, bowl.growth), fixtures);
  } else if (bowl && name.endsWith('access_linings')) {
    const { z, height, depth } = bowl.access;
    const material = unique();
    material.color.set(0x455761);
    finishMaterial(material, 'tunnel', new THREE.Vector4(bowl.x, z, height, depth), fixtures);
  } else if (bowl && /Upper_hospitality_windows|Glazed_hospitality_ribbon|Mid-tier_fascia|Recessed_dark_access/.test(name)) {
    const material = unique();
    material.roughness = .18;
    const section = venue === 'hard-open-arena' ? new THREE.Vector4(11.8, 2.05, 23.6, 1.6)
      : new THREE.Vector4(11.65, 2.05, 23.2, 2.2);
    if (name.startsWith('Recessed_dark')) section.set(14.1, 1.9, 23.6, 1.6);
    finishMaterial(material, 'glazing', section, fixtures);
  } else if (bowl && /Roof_soffit|canopy_underside/.test(name)) {
    const material = unique();
    material.color.set(venue === 'hard-open-arena' ? 0x505862 : 0xa8aa96);
    const section = venue === 'hard-open-arena' ? new THREE.Vector4(28.5, 21.5, 6.25, 0)
      : new THREE.Vector4(20.6, 29.8, 11, 1);
    finishMaterial(material, 'canopy', section, fixtures);
  } else if (mesh.userData.roofMembrane && venue === 'clay-sunset-arena') {
    finishMaterial(source, 'membrane', new THREE.Vector4(), fixtures);
  } else if (venue === 'clay-sunset-arena' && source.name === 'Warm silver steel' && mesh.userData.arenaPart === 'roof') {
    finishMaterial(unique(), 'truss', new THREE.Vector4(), fixtures);
  } else if (/^(LED diffuser|Court fixture diffuser|Court light diffusers|Frosted luminaire)$/.test(source.name)) {
    source.emissive.set(0);
    source.color.set(0x879294);
    finishMaterial(source, 'diffuser', new THREE.Vector4(), fixtures);
  } else if (hall) {
    const section = new THREE.Vector4(hall.x, hall.z, hall.eave, hall.crown);
    const tint = hallSky[venue];
    if (source.name === 'Ivory roof lining') {
      finishMaterial(source, 'lining', section, fixtures, tint);
    } else if (source.name === 'Diffusing clerestory panels') {
      const overhead = mesh.userData.arenaPart === 'roof';
      if (!overhead) section.y = hall.lens;
      finishMaterial(unique(), overhead ? 'roofLight' : 'clerestory', section, fixtures, tint);
    } else if (name.startsWith('Hall_foundation')) {
      // Bring the concourse up to the wall, seats and door thresholds.
      // Leave a 2 mm reveal and bias it behind the overlapping court slab.
      mesh.position.y += .088;
      const floor = unique();
      floor.polygonOffset = true;
      floor.polygonOffsetFactor = 1;
      floor.polygonOffsetUnits = 2;
      section.z = 12.8 + (hall.rows - 1) * .82 + .41;
      finishMaterial(floor, 'walkway', section, fixtures);
    } else if (name.startsWith('Mineral_wall')) {
      section.w = compact ? 1 : 0;
      finishMaterial(unique(), 'plaster', section, fixtures, tint);
    } else if (name.startsWith('Clerestory_mullions') && compact) {
      section.w = venue === 'timber-hall' ? 1 : .74;
      finishMaterial(unique(), 'absorber', section, fixtures);
    } else if (source.name === 'Padded acoustic perimeter') {
      source.color.multiplyScalar(1.32);
      finishMaterial(source, 'padding', new THREE.Vector4(12.15, 21.4, 1.32, 1.04), fixtures);
    }
  }
}
