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
