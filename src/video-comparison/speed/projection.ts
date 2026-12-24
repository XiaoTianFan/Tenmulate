import { cameraAt, normalizedRows } from './cameraMotion';
import { distortLens, projectImage } from './lens';
import type { Camera, CameraMotion } from './types';

export type Projection = { camera: Camera; motion?: CameraMotion };

/** The two matrices have arbitrary homogeneous scales. Normalize the start
 * and end just once per trial before projecting every RK4 sample. */
export function flightProjection({ camera, motion }: Projection, advanceFraction: number) {
  const contact = cameraAt(camera, motion, -advanceFraction);
  const bounce = cameraAt(camera, motion, 1);
  if (!motion) return { contact, bounce, pixel: (xyz: number[]) => projectImage(camera, xyz) };
  const { lens } = camera;
  const from = normalizedRows(contact),
    to = normalizedRows(bounce);
  const delta = to.map((row, i) => row.map((v, j) => v - from[i][j]));
  const pixel = (xyz: number[], t: number) => {
    const w = dot(from[2], xyz) + t * dot(delta[2], xyz);
    if (!(w > 1e-6))
      throw new Error('The reconstructed flight is behind the camera. Check court and net marks.');
    const x = (dot(from[0], xyz) + t * dot(delta[0], xyz)) / w;
    const y = (dot(from[1], xyz) + t * dot(delta[1], xyz)) / w;
    return lens ? distortLens({ x, y }, lens.strength, lens.width, lens.height) : { x, y };
  };
  return { contact, bounce, pixel };
}
function dot(r: number[], p: number[]) {
  return r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + r[3];
}
