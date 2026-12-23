import type { SurfaceId } from '../../domain/court';
import { BounceSelector, SURFACE_SOUND, cueVariation } from './acoustics';
import type { AudioPalette } from './AudioPalette';
import { ContactSelector } from './contactSelection';
import type { SpatialCue } from './spatialCues';

type Mix = { gain: number; pan: number; brightness?: number };

/** The same recorded variations, fallbacks and impact envelopes for
 * interactive practice, match playback and offline video. */
export class ImpactPalette {
  private readonly bounces = new BounceSelector();
  private readonly contacts = new ContactSelector();
  reset() { this.contacts.reset(); this.bounces.reset(); }

  select(palette: AudioPalette, material: SurfaceId, cue: SpatialCue, volume: number,
    seed: number, spatial: Mix = { gain: 1, pan: 0 }) {
    const variation = cueVariation(cue.id, seed);
    const speed = Math.max(.45, Math.min(1, (cue.speedKmh ?? 85) / 140)) * (cue.secondaryBounce ? .65 : 1);
    const contact = cue.kind === 'contact' ? this.contacts.select(cue, seed) : null;
    const source = contact ? palette.contactSource(contact.index) : undefined;
    const buffer = contact ? palette.contact(contact.index) : palette.bounce(material, this.bounces.select(variation));
    const surface = SURFACE_SOUND[material];
    const cutoff = (contact?.cutoff ?? surface.cutoff * (.65 + .65 * speed)) * (spatial.brightness ?? 1);
    const options = {
      gain: volume * .42 * (contact?.gain ?? speed) * variation.gain * spatial.gain,
      rate: contact?.rate ?? variation.rate * (.95 + .08 * speed), cutoff,
      decay: contact?.decay ?? surface.decay * (3 + 3 * speed), pan: spatial.pan,
    };
    return { source, buffer, options };
  }
}
