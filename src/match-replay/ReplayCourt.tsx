import { memo, useMemo, type RefObject } from 'react';
import { CourtViewport } from '../components/SharedCourt';
import type { EnvironmentConfiguration } from '../domain/environment';
import { courtMaterial } from './replayEnvironment';
import type { Orbit } from './orbit';
import { ReplayGuide, type ReplayRenderer, type ReplayReader } from './guide';
import type { reconstruct, ReplayFrame } from './timeline';

const camera = { lateral: 0, eyeHeight: 1.64, behindBaseline: 1, yaw: 0, pitch: -5, fov: 82 };
const ignore = () => {};

/** Read the clock from the renderer, without re-publishing the shared court
 * lease or uploading geometry on each React transport update. */
export const ReplayCourt = memo(function ReplayCourt({ timeline, offset, clock, guide, orbit, environment, listener, renderer, onRigState }: {
  environment: EnvironmentConfiguration; listener: RefObject<ReplayFrame['camera'] | null>;
  orbit?: RefObject<Orbit>; renderer: RefObject<ReplayRenderer | null>; onRigState: ReplayReader['onRigState'];
  timeline: ReturnType<typeof reconstruct>; offset: number; clock: RefObject<number>; guide: boolean;
}) {
  const paris = environment.hardCourtStyle === 'paris';
  const ribbon = useMemo(() => new ReplayGuide(), []);
  const reader = useMemo(() => {
    let lastMs = NaN, lastAspect = NaN, frame: ReplayFrame | null = null;
    let lastOrbit: Orbit | undefined;
    return { guide: ribbon, renderer, onRigState, courtOnly: timeline.courtOnly, sample: (aspect: number) => {
      const ms = offset + clock.current;
      if (lastMs !== ms || lastAspect !== aspect || lastOrbit !== orbit?.current) {
        lastOrbit = orbit?.current;
        frame = timeline.frameAt(ms, aspect, guide, lastOrbit, paris);
        listener.current = frame?.camera ?? null;
        lastMs = ms;
        lastAspect = aspect;
      }
      return frame;
    } };
  }, [timeline, offset, clock, guide, ribbon, orbit, renderer, onRigState, listener, paris]);
  return <CourtViewport camera={camera} surface={courtMaterial(environment)} environment={environment} replay={reader}
    trajectory={null} showTrajectory={false} loopTrajectory={false} highContrastBall running={false} resetToken={0} onMetrics={ignore}/>;
});
