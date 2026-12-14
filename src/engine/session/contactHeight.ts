import motion from '../../content/opponent-motion.json';
import type { StrokeId } from './opponentTimeline';

/** Use the same reach to price each candidate and animate the chosen one.
 * In metres below the clip's calibrated contact, split the reach between
 * the legs and the swing above them. The pose is continuous through hip
 * height. Only a ball down by the thigh really needs a knee drop. */
export function contactReach(clip: StrokeId, y: number) {
  const authored = motion.clips[clip].contactLocal[1] * motion.scale + motion.floorOffset;
  const drop = Math.max(0, authored - y);
  const thigh = Math.max(0, .81 - y);
  // A volley starts with the head above the hand. Keep some of that
  // shape by loading the front leg more on a low block.
  const block = clip.endsWith('volley') ? .20 * Math.max(0, drop - .30) : 0;
  const legs = Math.min(drop, .035 * drop + .49 * (Math.hypot(.095, thigh) - .095) + block);
  return { legs, swing: drop - legs };
}

/** Lowering a two-hand grip shortens its horizontal radius. Step the
 * base closer instead of moving the whole torso out past the lead shoe.
 * On a skid leave a channel outside the knee for the handle. Both the
 * scheduler and the final arm solve account for this part of the reach. */
export function backhandStep(height: number) {
  const swing = contactReach('backhand', height).swing;
  const low = Math.min(1, Math.max(0, (.43 - height) / .18));
  const skid = low * low * (3 - 2 * low);
  // A small adjustment at the hands leaves the waist-high anchor intact.
  const reach = Math.min(1, Math.max(0, (1.1 - height) / .19));
  const depth = swing * swing * reach * reach * (3 - 2 * reach);
  return { x: (.68 - .44 * skid) * depth, z: (.244 - .074 * skid) * depth };
}
