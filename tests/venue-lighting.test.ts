import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import type { Sky } from 'three/addons/objects/Sky.js';
import { switchCourt } from '../src/domain/venueSelection';
import { arenaStyles, DEFAULT_ENVIRONMENT, SCENE_DEFINITIONS, VENUE_IDS, isOutdoorVenue, type VenueId } from '../src/domain/environment';
import { aimVenueFixture, configureVenueFixtures, resolveVenueLighting } from '../src/engine/rendering/venueLighting';
import { DynamicSkySystem } from '../src/engine/rendering/DynamicSkySystem';
import { WeatherSystem } from '../src/engine/rendering/WeatherSystem';

describe('shared venue lighting schedule', () => {
  it('balances a high directional daylight key against restrained sky fill', () => {
    const day = resolveVenueLighting(DEFAULT_ENVIRONMENT);
    expect(day.elevation).toBeGreaterThan(75);
    expect(day.sunIntensity).toBeGreaterThan(day.hemisphereIntensity * 10);
    expect(day.environmentIntensity).toBeLessThan(.08);
    expect(day.fixtureScale).toBe(0);
  });
  it('keeps warm oblique sunlight and court fixtures together through evening', () => {
    const dusk = resolveVenueLighting({ ...DEFAULT_ENVIRONMENT, timeOfDay: 18.5 });
    expect(dusk.elevation).toBeGreaterThan(30);
    expect(dusk.elevation).toBeLessThan(50);
    expect(dusk.golden).toBeGreaterThan(.8);
    expect(dusk.sunIntensity).toBeGreaterThan(3);
    expect(dusk.fixtureScale).toBeGreaterThan(.25);
    expect(dusk.exposure).toBeGreaterThan(resolveVenueLighting(DEFAULT_ENVIRONMENT).exposure);
  });
  it('keeps full floodlights and sky fill after the sun has set', () => {
    const night = resolveVenueLighting({ ...DEFAULT_ENVIRONMENT, timeOfDay: 22 });
    expect(night.elevation).toBe(-4);
    expect(night.golden).toBe(0);
    expect(night.sunIntensity).toBe(0);
    expect(night.fixtureScale).toBe(1);
    expect(night.hemisphereIntensity).toBe(.28);
    expect(night.environmentIntensity).toBe(.3);
  });
  it('adapts to the evening floodlight overlap and ignores zero-strength weather', () => {
    const evening = resolveVenueLighting({ ...DEFAULT_ENVIRONMENT, timeOfDay: 18.5 });
    const overlap = resolveVenueLighting({ ...DEFAULT_ENVIRONMENT, timeOfDay: 19.8 });
    expect(overlap.fixtureScale).toBeGreaterThan(.9);
    expect(overlap.exposure).toBeLessThan(evening.exposure);
    expect(resolveVenueLighting({ ...DEFAULT_ENVIRONMENT, weather: 'rain', weatherIntensity: 0 }))
      .toEqual(resolveVenueLighting(DEFAULT_ENVIRONMENT));
  });
  it('shares the outdoor model without leaking sunlight into indoor halls', () => {
    for (const venue of VENUE_IDS) {
      const state = resolveVenueLighting({ ...DEFAULT_ENVIRONMENT, venue, timeOfDay: 18.5 });
      expect(state.outdoor).toBe(isOutdoorVenue(venue));
      if (isOutdoorVenue(venue)) expect(state.sunIntensity).toBeGreaterThan(0);
      else { expect(state.sunIntensity).toBe(0); expect(state.fixtureScale).toBe(1); }
    }
  });
  it('attenuates direct sun under weather and has no discontinuous dark interval', () => {
    const clear = resolveVenueLighting(DEFAULT_ENVIRONMENT);
    const rain = resolveVenueLighting({ ...DEFAULT_ENVIRONMENT, weather: 'rain', weatherIntensity: 1 });
    expect(rain.sunIntensity).toBeLessThan(clear.sunIntensity * .3);
    expect(rain.hemisphereIntensity).toBeGreaterThan(clear.hemisphereIntensity);
    for (let timeOfDay = 17; timeOfDay <= 22; timeOfDay += .1) {
      const state = resolveVenueLighting({ ...DEFAULT_ENVIRONMENT, timeOfDay });
      expect(state.sunIntensity > .5 || state.fixtureScale > .9).toBe(true);
      const next = resolveVenueLighting({ ...DEFAULT_ENVIRONMENT, timeOfDay: timeOfDay + .01 });
      expect(Math.abs(next.fixtureScale - state.fixtureScale)).toBeLessThan(.025);
    }
  });
  it('fades diffuse twilight without an upward sun or a second burst of reflections', () => {
    const scene = new THREE.Scene(), sun = new THREE.DirectionalLight();
    const system = new DynamicSkySystem(scene, {} as THREE.WebGLRenderer, sun, new THREE.HemisphereLight());
    try {
      let previous = Infinity;
      for (let step = 0; step <= 50; step++) {
        const config = { ...DEFAULT_ENVIRONMENT, timeOfDay: 20 + step * .01 };
        system.apply(config, SCENE_DEFINITIONS[config.venue]);
        if (sun.position.y <= 0) expect(sun.visible).toBe(false);
        expect(scene.environmentIntensity).toBeLessThanOrEqual(previous + 1e-9);
        previous = scene.environmentIntensity;
      }
    } finally {
      system.dispose();
    }
  });
});

function fourBanks(venue: VenueId, height: number) {
  const group = new THREE.Group();
  const outdoor = isOutdoorVenue(venue);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    const lamp = new THREE.SpotLight();
    lamp.position.set(x * (outdoor ? 18 : 7), height, z * (outdoor ? 20 : 8));
    lamp.userData.baseIntensity = outdoor ? 4500 : 550;
    aimVenueFixture(lamp, venue);
    group.add(lamp, lamp.target);
  }
  return group;
}

// Horizontal irradiance from the actual cone, falloff and incidence angle.
function irradiance(lamps: THREE.SpotLight[], z: number) {
  return lamps.reduce((sum, light) => {
    const v = new THREE.Vector3(0, 0, z).sub(light.position);
    const axis = light.target.position.clone().sub(light.position).normalize();
    const d = v.length();
    const cone = THREE.MathUtils.smoothstep(v.dot(axis) / d, Math.cos(light.angle), Math.cos(light.angle * (1 - light.penumbra)));
    return sum + light.intensity * cone * light.position.y / d ** 3;
  }, 0);
}

it('covers both hall baselines while the player changes the key direction', () => {
  for (const venue of ['timber-hall', 'clay-stadium', 'covered-grass-arena'] as const) {
    const group = fourBanks(venue, venue === 'timber-hall' ? 7.9 : 9.7);
    const levels = [0, 180].map(lightDirection => {
      const lamps = configureVenueFixtures(group, { ...DEFAULT_ENVIRONMENT, venue, lightDirection }, 1);
      const near = irradiance(lamps, -12), far = irradiance(lamps, 12);
      expect(Math.min(near, far)).toBeGreaterThan(.55 * irradiance(lamps, 0));
      return { total: lamps.reduce((sum, lamp) => sum + lamp.intensity, 0), near, far };
    });
    expect(levels[0].total).toBeCloseTo(levels[1].total);
    expect(levels[0].far).toBeCloseTo(levels[1].near);
    expect(levels[0].far).toBeGreaterThan(levels[0].near);
  }
  const arena = fourBanks('hard-open-arena', 24);
  expect(configureVenueFixtures(arena, DEFAULT_ENVIRONMENT, 0)).toHaveLength(0);
  expect(configureVenueFixtures(arena, DEFAULT_ENVIRONMENT, 1)).toHaveLength(4);
});

it('shares the filtered cloud field, omits the solar disc from reflections and does not rebake on wind adjustments', () => {
  const generate = vi.spyOn(THREE.PMREMGenerator.prototype, 'fromScene')
    .mockImplementation((_scene, _sigma, _near, _far, options) => new THREE.WebGLRenderTarget((options?.size ?? 256) * 3, 64));
  const scene = new THREE.Scene(), renderer = {} as THREE.WebGLRenderer;
  const system = new DynamicSkySystem(scene, renderer, new THREE.DirectionalLight(), new THREE.HemisphereLight());
  try {
    const definition = SCENE_DEFINITIONS[DEFAULT_ENVIRONMENT.venue];
    system.setCompact(true);
    system.apply(DEFAULT_ENVIRONMENT, definition);
    system.update(performance.now());
    expect(scene.environment).toBeInstanceOf(THREE.Texture);
    const now = performance.now() + 500;
    system.update(now);
    const probe = generate.mock.calls[0][0].children[0] as Sky;
    const uniforms = system.sky.material.uniforms;
    expect(generate.mock.calls[0][4]?.size).toBe(128);
    expect(probe.material.uniforms.field!.value).toBe(uniforms.field!.value);
    expect(probe.material.uniforms.showSunDisc!.value).toBe(0);
    expect(system.sky.material.fragmentShader).toContain('texture2D(field');
    const offset: THREE.Vector2 = uniforms.cloudOffset!.value;
    const start = offset.clone();
    system.apply({ ...DEFAULT_ENVIRONMENT, windSpeedMps: 10, windDirection: 90 }, definition);
    system.update(now);
    expect(offset.equals(start)).toBe(true);
    system.update(now + 1000);
    expect(offset.x - start.x).toBeGreaterThan(.0009);
    expect(generate).toHaveBeenCalledTimes(1);
    const daylightGain = scene.environmentIntensity;
    const previousMap = scene.environment;
    system.apply({ ...DEFAULT_ENVIRONMENT, timeOfDay: 22 }, definition);
    // During the debounce the night gain must already be safe to use on
    // the bright daylight map, without rendering another probe immediately.
    expect(scene.environment).toBe(previousMap);
    expect(scene.environmentIntensity).toBeLessThan(daylightGain * .25);
    system.releaseTargets();
    expect(scene.environment).toBeNull();
    system.restore(renderer);
    system.update(now + 1500);
    expect(generate).toHaveBeenCalledTimes(2);
    system.releaseTargets();
    const hall = { ...DEFAULT_ENVIRONMENT, venue: 'timber-hall' as const };
    system.apply(hall, SCENE_DEFINITIONS[hall.venue]);
    expect(scene.environment).toBeNull();
    expect(generate).toHaveBeenCalledTimes(2);
    system.restore(renderer);
    expect(generate).toHaveBeenCalledTimes(3);
    expect(scene.environment).toBe(generate.mock.results.at(-1)?.value.texture);
  } finally {
    system.dispose();
    generate.mockRestore();
  }
});

it('preserves clear-day contrast across the bowl and retains haze in rain and floodlights', () => {
  const scene = new THREE.Scene(), sun = new THREE.DirectionalLight();
  const system = new DynamicSkySystem(scene, {} as THREE.WebGLRenderer, sun, new THREE.HemisphereLight());
  const config = { ...DEFAULT_ENVIRONMENT, venue: 'clay-sunset-arena' as const };
  const definition = SCENE_DEFINITIONS[config.venue];
  const haze = (distance: number) => {
    const fog = scene.fog as THREE.Fog;
    return THREE.MathUtils.smoothstep(distance, fog.near, fog.far);
  };
  try {
    system.apply(config, definition);
    expect(haze(25)).toBeLessThan(.002);
    const day = haze(90);
    expect(day).toBeLessThan(.07);
    const shadow = new THREE.WebGLRenderTarget();
    const release = vi.spyOn(shadow, 'dispose');
    sun.shadow.map = shadow;
    sun.shadow.autoUpdate = sun.shadow.needsUpdate = false;
    system.apply({ ...config, timeOfDay: 22 }, definition);
    expect(sun.visible).toBe(false);
    expect(sun.shadow.map).toBeNull();
    expect(release).toHaveBeenCalledTimes(1);
    const night = haze(90);
    expect(night).toBeGreaterThan(day);
    system.apply({ ...config, weather: 'rain', weatherIntensity: 1 }, definition);
    expect(sun.visible).toBe(true);
    expect(sun.shadow.needsUpdate).toBe(true);
    expect(haze(90)).toBeGreaterThan(night);
    expect(haze(25)).toBeLessThan(.03);
  } finally {
    system.dispose();
  }
});

it('emits rain only through open roof sections and clears the draw in halls', () => {
  const weather = new WeatherSystem(new THREE.Scene());
  const rain = { ...DEFAULT_ENVIRONMENT, weather: 'rain' as const, weatherIntensity: 1 };
  weather.apply({ ...rain, venue: 'clay-sunset-arena' });
  const opening: THREE.Vector4 = (weather.rain.material as THREE.ShaderMaterial).uniforms.opening!.value;
  expect(opening.z - opening.y * .5).toBeGreaterThanOrEqual(1.5);
  expect(opening.z + opening.y * .5).toBeLessThanOrEqual(31);
  expect(weather.rain.geometry.drawRange.count).toBeGreaterThan(0);
  weather.apply({ ...rain, venue: 'clay-sunset-arena', arenaStyle: 'metal-clay' });
  expect(opening.z).toBe(0);
  expect(opening.x).toBeLessThan(46);
  expect(opening.y).toBeGreaterThan(47);
  expect(opening.y).toBeLessThan(68);
  weather.apply({ ...rain, venue: 'timber-hall' });
  expect(weather.rain.visible).toBe(false);
  expect(weather.rain.geometry.drawRange.count).toBe(0);
  weather.dispose();
});

it('centres rain over both baselines on circuit courts and keeps closed arenas dry', () => {
  const system = new WeatherSystem(new THREE.Scene());
  try {
    for (const style of arenaStyles) {
      const environment = switchCourt(style);
      system.apply({ ...environment, weather: 'rain', weatherIntensity: 1 });
      const outdoor = isOutdoorVenue(environment.venue);
      expect(system.rain.visible).toBe(outdoor);
      if (!outdoor) continue;
      const opening = (system.rain.material as THREE.ShaderMaterial).uniforms.opening!.value as THREE.Vector4;
      expect(opening.z).toBe(0);
      expect(opening.x).toBeGreaterThan(20);
      expect(opening.y).toBeGreaterThan(30);
      if (style === 'petal-stadium') {
        expect(Math.hypot(opening.x / 108, opening.y / 128)).toBeLessThan(.35);
      }
    }
  } finally {
    system.dispose();
  }
});
