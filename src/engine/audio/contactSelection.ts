import { audioRandom } from './acoustics';
import type { SpatialCue } from './spatialCues';

/** Source groups describe the actual recordings; intensity is a ball-speed proxy. */
export class ContactSelector {
  private recent = new Map<number, number[]>();
  reset() { this.recent.clear(); }
  select(cue: SpatialCue, seed: number) {
    const group = cue.family === 'serve' || cue.family === 'overhead' ? 1
      : cue.spin === 'slice' || cue.family === 'volley' || cue.family === 'drop-shot' ? 2 : 0;
    let hash = seed | 0;
    for (const char of cue.id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    const random = audioRandom(hash), recent = this.recent.get(group) ?? [];
    const candidates = [0, 1, 2, 3].map(i => group * 4 + i).filter(i => !recent.includes(i));
    const index = candidates[Math.floor(random() * candidates.length)]!;
    this.recent.set(group, [...recent.slice(-1), index]);
    const intensity = Math.max(0, Math.min(1, ((cue.speedKmh ?? 90) - 30) / 170));
    // A blocked volley has a short bright attack. A cushioned drop shot
    // should be quieter and darker even at the same outgoing speed.
    const drop = cue.family === 'drop-shot', volley = cue.family === 'volley';
    const level = drop ? .72 : volley ? .92 : 1;
    const tone = drop ? .68 : volley ? 1.15 : cue.spin === 'slice' ? 1.06 : 1;
    const sustain = drop ? .54 : volley ? .68 : cue.family === 'overhead' ? .88 : 1;
    return { index, rate: .995 + random() * .01, gain: (.38 + .62 * Math.sqrt(intensity)) * level,
      cutoff: (4200 + 6800 * intensity) * tone, decay: (.11 + .13 * intensity) * sustain };
  }
}
