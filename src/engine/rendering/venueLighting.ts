import { MathUtils, PointLight, SpotLight, type Group } from 'three';
import { isOutdoorVenue, type EnvironmentConfiguration, type VenueId } from '../../domain/environment';

/** Set the axes before the arena freezes its transforms. Low hall luminaires
 * cover the near baseline, high stadium banks cross-light the opposite apron. */
export function aimVenueFixture(light: SpotLight, venue: VenueId): void {
  const outdoor = isOutdoorVenue(venue);
  const { x, z } = light.position;
  light.target.position.set(x * (outdoor ? -.21 : .14), 0, z * (outdoor ? -.05 : 1.22));
  light.angle = outdoor ? 1.08 : 1.34;
  light.penumbra = outdoor ? .73 : .46;
}

/** Balance the banks in opposing pairs so the hall direction control can
 * move the key without rotating physical fixtures or varying total power. */
export function configureVenueFixtures(group: Group, configuration: EnvironmentConfiguration, level: number): SpotLight[] {
  const active: SpotLight[] = [];
  const outdoor = isOutdoorVenue(configuration.venue);
  const direction = MathUtils.degToRad(configuration.lightDirection);
  const color = outdoor ? 0xf6f8ff
    : configuration.lighting === 'indoor-warm' ? 0xffe0bd
      : configuration.lighting === 'indoor-bright' ? 0xe6efff : 0xf1f6ff;
  group.traverse(light => {
    if (!(light instanceof PointLight || light instanceof SpotLight)) return;
    const { x, y, z } = light.position;
    const balance = outdoor ? 1 : 1 + .23 * Math.cos(direction - Math.atan2(x, z));
    // The lower grass stadium and timber hall need less power per lamp.
    const gain = outdoor
      ? MathUtils.lerp(.57, .635, MathUtils.smoothstep(y, 19.8, 24.5))
      : MathUtils.lerp(.66, .76, MathUtils.smoothstep(y, 7.9, 9.7));
    light.intensity = Number(light.userData.baseIntensity ?? 35) * level * gain * balance;
    light.color.setHex(color);
    // Hidden banks skip Three's per-fragment spot evaluation in full daylight.
    light.visible = light.intensity > 0;
    if (light.visible && light instanceof SpotLight) active.push(light);
  });
  return active;
}

/** The sky, key light, exposure and fixtures share one solar schedule
 * to keep the court lit throughout dusk. */
export function resolveVenueLighting(configuration: EnvironmentConfiguration) {
  const intensity = MathUtils.clamp(configuration.lightIntensity, .35, 1.5);
  const progress = MathUtils.clamp((configuration.timeOfDay - 5.5) / 15, 0, 1);
  const arc = progress > 0 && progress < 1 ? Math.sin(progress * Math.PI) : 0;
  const elevation = MathUtils.lerp(-4, 82, Math.pow(arc, .65));
  // Preserve warm sky scattering through twilight, but allow direct light
  // only while the sun is above the horizon.
  const daylight = MathUtils.smoothstep(elevation, -3, 16);
  const lowSun = 1 - MathUtils.smoothstep(elevation, 36, 68);
  const golden = lowSun * daylight;
  const direct = MathUtils.smoothstep(elevation, 0, 16);
  const outdoor = isOutdoorVenue(configuration.venue);
  const cloud = !outdoor || configuration.weather === 'clear' ? 0 : configuration.weatherIntensity;
  const rain = configuration.weather === 'rain' ? cloud : 0;
  const attenuation = 1 - cloud * (.77 + .1 * rain);
  const bounce = configuration.venue === 'clay-sunset-arena' ? .36
    : configuration.venue === 'grass-center-court' ? .07 : 0;
  // In cloud the direct beam softens, while the rest of the sky becomes a
  // larger source. Preserve legibility of both halves in deep roof shade.
  const fill = .45 + bounce + .12 * golden + cloud * (1.30 + .4 * rain);
  // The canopy can be illuminated by both the low sun and all four banks.
  // Compensate for that short overlap without darkening either endpoint.
  const fixtureScale = outdoor ? 1 - MathUtils.smoothstep(elevation, 20, 62) : 1;
  const overlap = daylight * fixtureScale * fixtureScale * (1 - .4 * cloud);
  const exposure = outdoor ? .59 + daylight * .025 + golden * .05 + cloud * .063 - .092 * overlap
    : configuration.lighting === 'indoor-bright' ? .695 : configuration.lighting === 'indoor-warm' ? .646 : .62;
  // Weight the sky probe by relative radiance. A straight crossfade raises
  // the night gain while daylight is still bright, flashing the roof soffits.
  const reflected = MathUtils.lerp(.3, .075 + lowSun * .018 + cloud * .065, daylight / (.12 + .88 * daylight));
  return {
    outdoor, arc, elevation, daylight, lowSun, golden, cloud, rain,
    sunIntensity: outdoor ? (4.85 - lowSun * .95) * direct * attenuation * intensity : 0,
    hemisphereIntensity: (outdoor ? MathUtils.lerp(.28, fill, daylight) : .66) * intensity,
    environmentIntensity: outdoor ? reflected : .35,
    fixtureScale,
    exposure: exposure * (1 - .12 * (intensity - 1)),
  };
}
