import * as THREE from 'three';
import type { VenueId } from '../../domain/environment';

// Dimensions match build_indoor_venues.py. Structural bays are spaced over
// ten spans with the first and last ribs 40 cm inside the end walls.
const HALLS: Partial<Record<VenueId, readonly [number, number, number]>> = {
  'timber-hall': [18, 26, 8.8],
  'clay-stadium': [20, 28, 11],
  'covered-grass-arena': [19, 27, 7.5],
};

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

const finishes = {
  clerestory: `
    // Cool daylight through frosted glass, shaded under the lintel.
    float reveal = smoothstep(4., 4.55, p.y) * (1.-smoothstep(hall.z-2., hall.z-1.3, p.y));
    float transom = smoothstep(hall.z-.1, hall.z+.7, p.y);
    float central = 1.-smoothstep(.5,1.,abs(p.x)/hall.x);
    float sky = (.36 + .62*reveal + .68*transom) * (.54 + .46*central);
    float exposure = smoothstep(3.8, hall.z, p.y);
    outgoingLight = outgoingLight*.45 + vec3(.82,.95,1.)*sky*(.58+.61*exposure);`,
  plaster: `
    float floorFill = smoothstep(.0,3.8,p.y);
    float corner = smoothstep(0.,3.,max(hall.x-abs(p.x),hall.y-abs(p.z)));
    float bay = (hall.y-.4)/5.;
    float ribGap = abs(fract(p.z/bay+.5)-.5)*bay;
    float ribs = smoothstep(.12,1.25,ribGap);
    float side = smoothstep(hall.x-.55, hall.x-.2, abs(p.x));
    float wash = mix(floorFill,ribs,side);
    outgoingLight *= (.58+.42*corner) * (.55+.60*wash);
    outgoingLight += vec3(.095,.108,.12)*floorFill*(1.-side)*corner;`,
  lining: `
    float bay = (hall.y-.4)/5.;
    float ribGap = abs(fract(p.z/bay+.5)-.5)*bay;
    float daylight = 1.-smoothstep(.8,7.,abs(p.x));
    float occlusion = smoothstep(.0,1.18,ribGap);
    float panels = abs(fract(p.x*.83+.5)-.5);
    float seam = (1.-smoothstep(.0,.036,panels))*(1.-smoothstep(.04,.14,fwidth(p.x)));
    outgoingLight = (outgoingLight + vec3(.10,.12,.14)*daylight)
      * (.58+.42*occlusion) * (1.-.22*seam);`,
  padding: `
    float along = abs(p.z) > 18. ? p.x : p.z;
    float edge = abs(fract(along*.5+.5)-.5);
    float groove = (1.-smoothstep(.0,.023,edge))*(1.-smoothstep(.06,.3,fwidth(along)));
    float height = smoothstep(.0,1.3,p.y);
    outgoingLight *= (.49+.66*height)*(1.-.34*groove);`,
};

type Finish = keyof typeof finishes;
const finishByName: Record<string, Finish> = {
  'Diffusing clerestory panels': 'clerestory',
  'Warm mineral wall': 'plaster',
  'Ivory roof lining': 'lining',
  'Padded acoustic perimeter': 'padding',
  'Forest green court padding': 'padding',
  'Matte padded perimeter': 'padding',
};

/** Use the existing wall/roof draws. World coordinates keep seams continuous
 * across quantized meshes and eliminate a second screen-space lighting pass. */
export function dressStands(mesh: THREE.Mesh, venue: VenueId) {
  const material = mesh.material;
  if (!(material instanceof THREE.MeshStandardMaterial)) return;
  if (mesh instanceof THREE.InstancedMesh) {
    if (/seating|moulded polypropylene/i.test(material.name)) shadeSeats(mesh, material);
    return;
  }
  const finish = finishByName[material.name];
  if (!finish) return;
  const dimensions = HALLS[venue];
  if (!dimensions && finish !== 'padding') return;
  material.customProgramCacheKey = () => 'venue-finish-' + finish;
  material.onBeforeCompile = shader => {
    if (dimensions) shader.uniforms.hall = { value: new THREE.Vector3(...dimensions) };
    shader.vertexShader = 'varying vec3 architecturalPoint;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        architecturalPoint = (modelMatrix * vec4(position,1.)).xyz;`);
    shader.fragmentShader = 'varying vec3 architecturalPoint; uniform vec3 hall;\n' + shader.fragmentShader
      .replace('#include <opaque_fragment>', `{
        vec3 p = architecturalPoint;
        ${finishes[finish]}
      }
      #include <opaque_fragment>`);
  };
}
