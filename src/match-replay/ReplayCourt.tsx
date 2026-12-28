import { memo, useMemo, type RefObject } from 'react';
import { CourtViewport } from '../components/SharedCourt';
import type { EnvironmentConfiguration } from '../domain/environment';
import { courtId, courtMaterial } from './replayEnvironment';
import type { Orbit } from './orbit';
import { ReplayGuide, type ReplayRenderer, type ReplayReader } from './guide';
import type { reconstruct, ReplayFrame } from './timeline';

const camera = { lateral: 0, eyeHeight: 1.64, behindBaseline: 1, yaw: 0, pitch: -5, fov: 82 };
const ignore = () => {};

/** Read the clock from the renderer, without re-publishing the shared court
 * lease or uploading geometry on each React transport update. */
export const ReplayCourt = memo(function ReplayCourt({ timeline, offset, clock, guide, orbit, environment, listener, renderer, onRigState, ballOnly }: {
  ballOnly?: boolean;
  environment: EnvironmentConfiguration; listener: RefObject<ReplayFrame['camera'] | null>;
  orbit?: RefObject<Orbit>; renderer: RefObject<ReplayRenderer | null>; onRigState: ReplayReader['onRigState'];
  timeline: Pick<ReturnType<typeof reconstruct>, 'frameAt'>; offset: number; clock: RefObject<number>; guide: boolean;
}) {
  const venue = courtId(environment);
  const ribbon = useMemo(() => new ReplayGuide(ballOnly ? 0xd9fc57 : undefined), [ballOnly]);
  const reader = useMemo(() => {
    let lastMs = NaN, lastAspect = NaN, frame: ReplayFrame | null = null;
    let lastOrbit: Orbit | undefined;
    return { guide: ribbon, ballOnly, renderer, onRigState, orbit: !!orbit, sample: (aspect: number) => {
      const ms = offset + clock.current;
      if (lastMs !== ms || lastAspect !== aspect || lastOrbit !== orbit?.current) {
        lastOrbit = orbit?.current;
        frame = timeline.frameAt(ms, aspect, guide, lastOrbit, venue);
        listener.current = frame?.camera ?? null;
        lastMs = ms;
        lastAspect = aspect;
      }
      return frame;
    } };
  }, [timeline, offset, clock, guide, ribbon, orbit, renderer, onRigState, listener, venue, ballOnly]);
  return <CourtViewport camera={camera} surface={courtMaterial(environment)} environment={environment} replay={reader}
    trajectory={null} showTrajectory={false} loopTrajectory={false} highContrastBall running={false} resetToken={0} onMetrics={ignore}/>;
});
