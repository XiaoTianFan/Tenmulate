import { TennisScene, type CameraConfiguration, type QualityMode } from './engine/rendering/TennisScene';
import { courtId, courtLabel, switchCourt } from './domain/venueSelection';
import { arenaStyles, isArenaStyle, isIndoorArenaStyle, isPracticeHall, SCENE_DEFINITIONS, normalizeAudienceOccupancy, normalizeVenueId, type EnvironmentConfiguration, type LightingPreset } from './domain/environment';
import { bindVenueGestures, reviewCamera } from './engine/rendering/venueGestures';
import { getLocale, message, t } from './i18n/locale';
import { normalizeHardCourtColors, type HardCourtColors } from './domain/hardCourtColors';
import { registerPwa } from './app/registerPwa';

const canvas = document.querySelector('canvas')!;
const status = document.querySelector('#status')!;
const venue = document.querySelector<HTMLSelectElement>('[aria-label="Venue"]')!;
const clock = document.querySelector<HTMLSelectElement>('[aria-label="Time of day"]')!;
const lamps = document.querySelector<HTMLSelectElement>('[aria-label="Lighting"]')!;
const quality = document.querySelector<HTMLSelectElement>('[aria-label="Render quality"]')!;
const occupancy = document.querySelector<HTMLSelectElement>('[aria-label="Audience"]')!;
const menu = document.querySelector<HTMLDetailsElement>('#color-menu')!;
const panel = document.querySelector<HTMLElement>('#color-panel')!;
menu.querySelector('summary')!.textContent = t('Hard court colors');
const retry = document.querySelector<HTMLButtonElement>('#retry')!;

if (navigator.maxTouchPoints > 0) {
  document.querySelector('footer span:last-child')!.textContent = 'Drag to look · Pinch to zoom';
}
for (const item of document.querySelectorAll('nav button, nav option, nav a, footer span')) {
  item.textContent = t(item.textContent!);
}
for (const field of document.querySelectorAll('nav[aria-label], select[aria-label]')) {
  field.setAttribute('aria-label', t(field.getAttribute('aria-label')!));
}
const parameters = new URLSearchParams(location.search);
function rememberReviewChoice(key: string, value: string): void {
  const url = new URL(location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  history.replaceState(null, '', url);
}
registerPwa();
const initialQuality: QualityMode = parameters.get('quality') === 'performance' ? 'performance'
  : parameters.get('quality') === 'quality' ? 'quality' : 'auto';
const paris = 'paris-practice';
for (const id of arenaStyles) venue.add(new Option(t(courtLabel(id)), id));
const reviewCourt = (id: string | null) => switchCourt(
  id === paris ? 'paris' : isArenaStyle(id) || isPracticeHall(id) ? id : normalizeVenueId(id));
const initial = reviewCourt(parameters.get('venue'));
let requestedAudience = parameters.get('audience');
const reviewAudience = (env: EnvironmentConfiguration) =>
  env.hardCourtStyle ? 'empty' : env.arenaStyle && env.audience === 'empty' && requestedAudience === null
    ? env.audience : normalizeAudienceOccupancy(requestedAudience);
const hasOption = (field: HTMLSelectElement, value: string) =>
  Array.from(field.options).some(option => option.value === value);

// Keep the outdoor clock when visiting a hall. A hall's fixture preset
// belongs to that venue and never replaces the time of day.
function lightingForVenue(id: EnvironmentConfiguration['venue'], preset?: string | null) {
  const definition = SCENE_DEFINITIONS[id];
  const indoor = definition.setting === 'indoor';
  clock.hidden = indoor;
  lamps.hidden = !indoor;
  if (indoor) {
    lamps.value = preset && hasOption(lamps, preset) ? preset : definition.defaultLighting;
    return lamps.value as LightingPreset;
  }
  const hours = Number(clock.value);
  return hours > 20 ? 'night' : hours > 17 ? 'golden-hour' : 'day';
}
const clockChoice = parameters.get('timeOfDay');
if (clockChoice && hasOption(clock, clockChoice)) clock.value = clockChoice;
else if (initial.lighting === 'night') clock.value = '22';
let environment: EnvironmentConfiguration = {
  ...initial, timeOfDay: Number(clock.value),
  lighting: lightingForVenue(initial.venue, parameters.get('lighting') ?? initial.lighting),
  hardCourtColors: normalizeHardCourtColors({ court: parameters.get('court'), runoff: parameters.get('runoff') }),
  audience: reviewAudience(initial),
};
const scene = new TennisScene(canvas, metrics => {
  const source = canvas.dataset.venueSource === 'blender'
    ? 'Blender · ' + (canvas.dataset.venueVariant === 'performance' ? t('Performance') : t('Quality'))
    : metrics.venueAsset.status === 'error' ? t('Venue unavailable') : t('Loading arena…');
  const crowd = metrics.audience.status === 'loading' ? t('Loading spectators…')
    : metrics.audience.status === 'error' ? t('Audience unavailable')
      : t('{0} spectators', { 0: metrics.audience.count.toLocaleString(getLocale()) });
  const details = [source, t('{0} draws', { 0: metrics.drawCalls }),
    t('{0}k triangles', { 0: (metrics.triangles / 1000).toFixed(0) }), metrics.fps + ' fps', crowd];
  if (metrics.venueAsset.status === 'error') details.push(message(metrics.venueAsset.message));
  if (metrics.audience.status === 'error') details.push(message(metrics.audience.message));
  status.textContent = details.filter(Boolean).join(' · ');
  canvas.dataset.audience = metrics.audience.status;
  canvas.dataset.spectators = String(metrics.audience.count);
  retry.hidden = metrics.venueAsset.status !== 'error' && metrics.audience.status !== 'error';
  canvas.dataset.drawCalls = String(metrics.drawCalls);
  canvas.dataset.triangles = String(metrics.triangles);
  canvas.dataset.textures = String(metrics.textures);
}, { quality: initialQuality, environment });
scene.setSurface(SCENE_DEFINITIONS[environment.venue].defaultSurface);
scene.setEnvironment(environment);
const views: Record<string, CameraConfiguration> = {
  player: { eyeHeight: 1.7, behindBaseline: 2.1, lateral: 0, yaw: 0, pitch: 4, fov: 85 },
  corner: { eyeHeight: 7, behindBaseline: 10, lateral: 16, yaw: -35, pitch: -5, fov: 87 },
  sideline: { eyeHeight: 8.2, behindBaseline: -11.885, lateral: 19, yaw: -90, pitch: 5, fov: 103 },
  overview: { eyeHeight: 62, behindBaseline: 55, lateral: 56, yaw: -40, pitch: -37, fov: 82 },
  roof: { eyeHeight: 72, behindBaseline: 63, lateral: 56, yaw: -37, pitch: -40, fov: 82 },
};
const initialCamera = parameters.get('camera') ?? 'player';
let cameraPreset = Object.hasOwn(views, initialCamera) ? initialCamera : 'player';
function cameraView(name: string): CameraConfiguration {
  const style = environment.arenaStyle;
  if ((style === 'harbour-arena' || style === 'riverbank-arena' || style === 'adelaide-hard') && name === 'roof')
    return { ...views.player!, behindBaseline: 4, pitch: 51, fov: 113 };
  if (style === 'arch-indoor' && name === 'roof')
    return { ...views.player!, lateral: 6.55, behindBaseline: 6.7, yaw: -19, pitch: 57, fov: 117 };
  if ((style === 'nordic-indoor' || style === 'nordic-charcoal' || style === 'bluff-indoor') && name === 'roof')
    return { ...views.player!, behindBaseline: 6.5, pitch: 48, fov: 116 };
  const lakeside = style === 'lake-indoor' || style === 'lake-clay';
  const compactHall = style === 'neva-indoor' || style === 'milan-indoor' || style === 'antwerp-indoor' || lakeside
    || style === 'nis-indoor' || style === 'trier-indoor' || style === 'glasgow-indoor'
    || style === 'marseille-indoor' || style === 'metz-indoor' || style === 'cologne-indoor';
  if (compactHall && name === 'roof')
    return { ...views.player!, behindBaseline: 6, pitch: 48, fov: 114 };
  const wideHall = style === 'valley-indoor' || style === 'pavilion-indoor' || style === 'exhibition-black'
    || style === 'belgrade-indoor' || style === 'birmingham-indoor'
    || style === 'malaga-indoor' || style === 'sofia-indoor';
  if (wideHall && name === 'roof')
    return { ...views.player!, behindBaseline: 6, lateral: -6, yaw: 20, pitch: 49, fov: 119 };
  if (style === 'pavilion-indoor' && name === 'sideline')
    return { ...views.sideline!, eyeHeight: 7.4, lateral: -13.3, yaw: 90, pitch: 9, fov: 104 };
  if (style === 'nordic-indoor' || style === 'nordic-charcoal' || style === 'bluff-indoor' || compactHall) {
    if (name === 'overview') return { eyeHeight: 86, behindBaseline: 29, lateral: 37, yaw: -42, pitch: -55, fov: 93 };
  }
  if (style === 'seville-04' || style === 'seville-11') {
    if (name === 'roof') return { ...views.player!, lateral: -5, behindBaseline: 6, yaw: 21, pitch: 40, fov: 112 };
    if (name === 'overview') return { eyeHeight: 126, behindBaseline: 74, lateral: 70, yaw: -39, pitch: -45, fov: 98 };
  }
  if (wideHall || style === 'pacific-bowl') {
    if (name === 'overview') return { eyeHeight: 103, behindBaseline: 46, lateral: 52, yaw: -41, pitch: -53, fov: 103 };
  }
  if ((style === 'buenos-aires-clay' || style === 'estoril-clay' || style === 'los-angeles-hard'
    || style === 'bavarian-clay' || style === 'adriatic-clay' || style === 'hill-clay'
    || style === 'riviera-clay' || style === 'pacific-bowl') && name === 'roof')
    return { eyeHeight: 127, behindBaseline: 58, lateral: 55, yaw: -38, pitch: -51, fov: 97 };
  if (style === 'rotterdam-indoor' && name === 'roof')
    return { ...views.player!, lateral: 6.85, behindBaseline: 6.6, yaw: -21, pitch: 37, fov: 116 };
  if (style === 'vienna-indoor' && name === 'roof')
    return { ...views.player!, behindBaseline: 5.8, pitch: 28, fov: 116 };
  if (style === 'iberian-indoor' && name === 'roof')
    return { ...views.player!, behindBaseline: 6.2, pitch: 47, fov: 117 };
  if (style === 'metropolitan-hard' || style === 'metropolitan-open') {
    if (name === 'overview') return { eyeHeight: 95, behindBaseline: 78, lateral: 74, yaw: -39, pitch: -41, fov: 93 };
    if (name === 'roof') return style === 'metropolitan-open'
      ? { eyeHeight: 152, behindBaseline: 53, lateral: 56, yaw: -40, pitch: -52, fov: 94 }
      : { eyeHeight: 171, behindBaseline: 61, lateral: 62, yaw: -40, pitch: -56, fov: 98 };
  }
  if (style === 'sydney-open' || style === 'queens-grandstand' || style === 'classic-clay' || style === 'melbourne-green' || style === 'houston-hard'
    || style === 'madrid-ring' || style === 'valencia-ring' || style === 'benidorm-clay') {
    if (name === 'overview') return { eyeHeight: 98, behindBaseline: 70, lateral: 61, yaw: -37, pitch: -41, fov: 96 };
    if (name === 'roof') return { eyeHeight: 139, behindBaseline: 55, lateral: 54, yaw: -39, pitch: -55, fov: 97 };
  }
  if (style === 'bay-stadium' || style === 'bay-blue') {
    if (name === 'roof') return { eyeHeight: 204, behindBaseline: 104, lateral: 39, yaw: -19, pitch: -54, fov: 101 };
    if (name === 'overview') return { eyeHeight: 97, behindBaseline: 70, lateral: 58, yaw: -36, pitch: -40, fov: 94 };
  }
  if (style === 'eastbourne-grass' || style === 'westphalia-grass' || style === 'club-grass' || style === 'hill-grass') {
    if (style === 'hill-grass' && name === 'roof')
      return { eyeHeight: 129, behindBaseline: 49, lateral: 51, yaw: -40, pitch: -53, fov: 97 };
    if (name === 'overview') return { eyeHeight: 72, behindBaseline: 50, lateral: 55, yaw: -40, pitch: -40, fov: 96 };
    if (name === 'roof') return { eyeHeight: 118, behindBaseline: 45, lateral: 48, yaw: -40, pitch: -54, fov: 96 };
    if (name === 'sideline') return { ...views.sideline!, lateral: 13.2, pitch: 1, fov: 106 };
  }
  if (style === 'garden-clay' || style === 'pacific-arena' || style === 'lagoon-arena' || style === 'lotus-stadium') {
    if (style === 'lotus-stadium' && name === 'roof')
      return { eyeHeight: 149, behindBaseline: 60, lateral: 51, yaw: -35, pitch: -52, fov: 97 };
    if (style === 'lagoon-arena' && name === 'roof')
      return { eyeHeight: 115, behindBaseline: 60, lateral: 57, yaw: -38, pitch: -45, fov: 97 };
    if (name === 'overview') return { eyeHeight: 79, behindBaseline: 59, lateral: 55, yaw: -38, pitch: -38, fov: 93 };
    if (name === 'roof') return { eyeHeight: 96, behindBaseline: 53, lateral: 51, yaw: -38, pitch: -45, fov: 94 };
  }
  if (style === 'canopy-clay') {
    if (name === 'roof') return { eyeHeight: 144, behindBaseline: 48, lateral: 41, yaw: -34, pitch: -58, fov: 89 };
    if (name === 'overview') return { eyeHeight: 91, behindBaseline: 71, lateral: 69, yaw: -40, pitch: -41, fov: 94 };
  }
  if (style === 'canopy-arena' && name === 'roof') {
    // Frame the tops of the four masts and the entire perimeter truss.
    return { eyeHeight: 163, behindBaseline: 92, lateral: 67, yaw: -33, pitch: -49, fov: 91 };
  }
  if (style === 'oasis-arena') {
    if (name === 'roof') return { eyeHeight: 72, behindBaseline: 49, lateral: 49, yaw: -39, pitch: -42, fov: 90 };
    if (name === 'overview') return { eyeHeight: 60, behindBaseline: 46, lateral: 42, yaw: -36, pitch: -38, fov: 88 };
  }
  if (style === 'dune-arena' || style === 'capital-hard') {
    if (style === 'capital-hard' && name === 'roof')
      return { eyeHeight: 96, behindBaseline: 58, lateral: 55, yaw: -38, pitch: -46, fov: 97 };
    if (name === 'roof') return { eyeHeight: 83, behindBaseline: 55, lateral: 48, yaw: -36, pitch: -41, fov: 92 };
    if (name === 'overview') return { eyeHeight: 73, behindBaseline: 52, lateral: 49, yaw: -37, pitch: -38, fov: 93 };
  }
  if (isIndoorArenaStyle(environment.arenaStyle) && name === 'roof')
    return { ...views.player!, pitch: 41, fov: 104 };
  if (environment.arenaStyle === 'petal-stadium' && name === 'roof')
    return { eyeHeight: 170, behindBaseline: 30, lateral: 24, yaw: -30, pitch: -71, fov: 89 };
  if (style === 'diamond-stadium' && name === 'roof')
    return { eyeHeight: 149, behindBaseline: 63, lateral: 46, yaw: -32, pitch: -57, fov: 93 };
  if (style === 'metal-clay' || style === 'blue-clay' || style === 'river-arena' || style === 'island-arena' || style === 'canopy-arena'
    || style === 'maple-arena' || style === 'park-arena' || style === 'diamond-stadium') {
    if (name === 'overview') return { eyeHeight: 87, behindBaseline: 74, lateral: 68, yaw: -40, pitch: -41, fov: 93 };
    if (name === 'roof') return style === 'metal-clay' || style === 'blue-clay'
      ? { eyeHeight: 148, behindBaseline: 65, lateral: 51, yaw: -38, pitch: -58, fov: 91 }
      : { eyeHeight: 98, behindBaseline: 70, lateral: 68, yaw: -40, pitch: -43, fov: 94 };
  }
  const indoor = SCENE_DEFINITIONS[environment.venue].setting === 'indoor';
  if (environment.hardCourtStyle && name === 'overview')
    return { eyeHeight: 24, lateral: 0, behindBaseline: -11.885, yaw: 0, pitch: -90, fov: 112 };
  if (environment.hardCourtStyle === 'air-hall') {
    if (name === 'sideline') return { ...views.sideline!, eyeHeight: 1.74, lateral: 7.4, behindBaseline: -9, pitch: 2, fov: 102 };
    if (name === 'corner') return { eyeHeight: 4.35, lateral: 7.15, behindBaseline: 5.75, yaw: -25, pitch: -9, fov: 85 };
    if (name === 'roof') return { ...views.player!, pitch: 35, fov: 109 };
  }
  if (environment.hardCourtStyle === 'paris') {
    if (name === 'sideline') return { ...views.sideline!, eyeHeight: 3.1, lateral: 8.85, pitch: -9, fov: 115 };
    if (name === 'corner') return { eyeHeight: 4.3, lateral: 8.8, behindBaseline: 5.6, yaw: -28, pitch: -10, fov: 82 };
    if (name === 'roof') return { ...views.player!, pitch: 39, fov: 97 };
  }
  if (indoor && name === 'sideline') return { ...views.sideline!, eyeHeight: 3.8, lateral: 11.5, pitch: 6, fov: 105 };
  if (indoor && name === 'corner') return { ...views.corner!, eyeHeight: 4.2, lateral: 11.2, behindBaseline: 7, pitch: 1 };
  return { ...(views[name] ?? views.player!) };
}
let view: CameraConfiguration = cameraView(cameraPreset);
scene.setCamera(view);
scene.setVenueReview(parameters.get('camera') !== 'overview');
document.querySelectorAll<HTMLButtonElement>('[data-camera]').forEach(button => {
  button.setAttribute('aria-pressed', String(button.dataset.camera === cameraPreset));
  button.addEventListener('click', () => {
    cameraPreset = button.dataset.camera!;
    rememberReviewChoice('camera', cameraPreset);
    view = cameraView(cameraPreset);
    scene.setCamera(view);
    scene.setVenueReview(button.dataset.camera !== 'overview');
    document.querySelectorAll('[data-camera]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
  });
});
clock.addEventListener('change', () => {
  if (clock.hidden) return;
  environment = { ...environment, timeOfDay: Number(clock.value), lighting: lightingForVenue(environment.venue) };
  rememberReviewChoice('timeOfDay', clock.value);
  scene.setEnvironment(environment);
});
lamps.addEventListener('change', () => {
  if (lamps.hidden) return;
  environment = { ...environment, lighting: lightingForVenue(environment.venue, lamps.value) };
  rememberReviewChoice('lighting', lamps.value);
  scene.setEnvironment(environment);
});
let palette: ReturnType<typeof import('./venueReviewColors').createReviewColors> | undefined;
let urlTimer: number | undefined;
function applyPalette(hardCourtColors?: HardCourtColors) {
  environment = { ...environment, hardCourtColors };
  scene.setEnvironment(environment);
  palette?.draw(environment);
  // Avoid flooding Safari's history API while the picker is dragged.
  clearTimeout(urlTimer);
  urlTimer = window.setTimeout(() => {
    const url = new URL(location.href);
    for (const key of ['court', 'runoff'] as const) {
      if (hardCourtColors) url.searchParams.set(key, hardCourtColors[key]);
      else url.searchParams.delete(key);
    }
    history.replaceState(null, '', url);
  }, 200);
}
menu.addEventListener('toggle', async () => {
  if (!menu.open) return;
  const { createReviewColors } = await import('./venueReviewColors');
  if (!menu.open || !menu.isConnected) return;
  (palette ??= createReviewColors(panel, applyPalette)).draw(environment);
});
menu.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    menu.open = false;
    menu.querySelector('summary')?.focus();
  }
});
function updateReviewIdentity() {
  menu.hidden = SCENE_DEFINITIONS[environment.venue].defaultSurface !== 'hard';
  if (menu.hidden) menu.open = false;
  else palette?.draw(environment);
  occupancy.hidden = !!environment.hardCourtStyle;
  const name = t(courtLabel(courtId(environment)));
  document.title = t('{0} — Tenmulate review', { 0: name });
  document.querySelector('h1')!.textContent = t('{0} / venue study', { 0: name });
  canvas.setAttribute('aria-label', t('{0} scene review', { 0: name }));
}
venue.value = initial.hardCourtStyle === 'paris' ? paris : courtId(environment);
updateReviewIdentity();
venue.addEventListener('change', () => {
  const selected = reviewCourt(venue.value);
  const { venue: id, arenaStyle, hardCourtStyle, lighting } = selected;
  status.textContent = t('Loading arena…');
  environment = { ...environment, venue: id, lighting: lightingForVenue(id, lighting), arenaStyle, hardCourtStyle,
    audience: reviewAudience(selected) };
  occupancy.value = environment.audience;
  rememberReviewChoice('lighting', '');
  rememberReviewChoice('venue', venue.value);
  scene.setSurface(SCENE_DEFINITIONS[id].defaultSurface);
  scene.setEnvironment(environment);
  updateReviewIdentity();
  view = cameraView(cameraPreset);
  scene.setCamera(view);
});
quality.value = initialQuality;
quality.addEventListener('change', () => {
  rememberReviewChoice('quality', quality.value);
  scene.setQualityMode(quality.value as QualityMode);
});
occupancy.value = environment.audience;
occupancy.addEventListener('change', () => {
  requestedAudience = occupancy.value;
  environment = { ...environment, audience: normalizeAudienceOccupancy(occupancy.value) };
  rememberReviewChoice('audience', environment.audience);
  scene.setEnvironment(environment);
});
retry.addEventListener('click', () => scene.retryVenue());
const unbind = bindVenueGestures(canvas, (dx, dy, zoom) => {
  view = reviewCamera(view, dx, dy, zoom);
  scene.setCamera(view);
});
function dispose() {
  menu.open = false;
  palette?.dispose();
  clearTimeout(urlTimer);
  unbind();
  scene.dispose();
}
window.addEventListener('pagehide', event => {
  if (!event.persisted) dispose();
});
if (import.meta.hot) import.meta.hot.dispose(dispose);
