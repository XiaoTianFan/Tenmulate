import type { ReturnShotType } from '../../content/types';
import type { CameraConfiguration } from '../rendering/TennisScene';
import type { ResolvedTrajectory } from '../trajectory/physics';
import type { LandingZone } from '../trajectory/landingZone';
import { cameraPlayerPosition } from './playerCoverage';
import { contactsForTiming } from './bounceContact';
import { defaultReturnShot, RETURN_SHOT_PROFILES, returnShotContacts } from './returnShot';
import { landsInZone, resolveCourtFlight, trimFlight } from './courtFlight';
import type { RallyReturn } from './returnFlight';

export type PracticeReturn = Readonly<{ type: ReturnShotType; landingZone: LandingZone }>;
export const practiceReturnType = (category: string): ReturnShotType => category === 'Serve & Volley' ? 'volley'
  : category === 'Net & Overhead' ? 'overhead' : 'groundstroke';

/** A player response to an independent feed finishes its own flight. It never
 * invents a second opponent hit or changes the incoming ball's contact sample. */
export function resolvePracticeReturn(incoming: ResolvedTrajectory, configuration: PracticeReturn, camera: CameraConfiguration,
  target: { x: number; z: number }): { rally: RallyReturn; contact: ResolvedTrajectory['samples'][number] } | undefined {
  const { type, landingZone } = configuration, profile = RETURN_SHOT_PROFILES[type], shot = defaultReturnShot(type);
  const player = cameraPlayerPosition(camera);
  const height = type === 'volley' ? camera.eyeHeight - .1 : type === 'overhead' ? camera.eyeHeight + .65 : profile.height;
  const contacts = contactsForTiming(incoming, type, returnShotContacts(incoming, type), shot.contactTiming)
    .filter(sample => type !== 'overhead' || sample.velocity.y < 0);
  const score = (sample: typeof contacts[number]) => Math.hypot(sample.position.x - player.x, sample.position.z - player.z - .65)
    + Math.abs(sample.position.y - height) * 2;
  contacts.sort((a, b) => score(a) - score(b));
  for (const contact of contacts.slice(0, 8)) {
    const trajectory = resolveCourtFlight({ source: contact.position, target, landingZone, family: type,
      spin: profile.spin, spinRateRpm: profile.rpm, launchSpeedKmh: profile.pace, minimumNetClearanceM: profile.clearance,
      trajectoryMode: 'natural', surface: incoming.intent.surface, windVelocity: incoming.intent.windVelocity,
      bounceFactor: incoming.intent.bounceFactor });
    if (landsInZone(trajectory)) {
      // An independent response ends the point at its second bounce. Keeping
      // seconds of rolling samples adds neither playable motion nor useful preview.
      const secondBounce = trajectory.events.find(event => event.type === 'second-bounce');
      const end = secondBounce && trajectory.samples.find(sample => sample.time >= secondBounce.time);
      const flight = end ? trimFlight(trajectory, end) : trajectory;
      return { contact, rally: { trajectory: flight, contactTime: contact.time,
        duration: flight.samples.at(-1)!.time, contactErrorM: 0, speedRatio: flight.resolved.launchSpeedKmh / profile.pace } };
    }
  }
  return undefined;
}
