import { memo, useMemo, type RefObject } from 'react';
import { CourtViewport } from '../components/SharedCourt';
import { DEFAULT_ENVIRONMENT, SCENE_DEFINITIONS } from '../domain/environment';
import type { Orbit } from './orbit';
import { ReplayGuide, type ReplayRenderer, type ReplayReader } from './guide';
import type { reconstruct, ReplayFrame } from './timeline';

export type ReplayVenue = 'indoor' | 'paris' | 'outdoor';
const camera = { lateral: 0, eyeHeight: 1.64, behindBaseline: 1, yaw: 0, pitch: -5, fov: 82 };
const ignore = () => {};

/** Read the clock from the renderer, without re-publishing the shared court
 * lease or uploading geometry on each React transport update. */
export const ReplayCourt = memo(function ReplayCourt({ timeline, offset, clock, guide, orbit, venue: choice, renderer, onRigState }: {
  venue: ReplayVenue; orbit?: RefObject<Orbit>; renderer: RefObject<ReplayRenderer | null>; onRigState: ReplayReader['onRigState'];
  timeline: ReturnType<typeof reconstruct>; offset: number; clock: RefObject<number>; guide: boolean;
}) {
  const environment = useMemo(() => {
    // The package specifies a surface, not a stadium. Start with the
    // lighter indoor model, with an outdoor option for the same surface.
    const indoor = choice !== 'outdoor';
    const venue = timeline.surface === 'clay' ? indoor ? 'clay-stadium' : 'clay-sunset-arena'
      : timeline.surface === 'grass' ? indoor ? 'covered-grass-arena' : 'grass-center-court'
      : indoor ? 'timber-hall' : 'hard-open-arena';
    return { ...DEFAULT_ENVIRONMENT,
      ...(choice === 'paris' && timeline.surface === 'hard' ? { hardCourtStyle: 'paris' as const } : {}),
      audience: 'empty' as const, venue: SCENE_DEFINITIONS[venue].id,
      lighting: SCENE_DEFINITIONS[venue].defaultLighting };
  }, [timeline.surface, choice]);
  const ribbon = useMemo(() => new ReplayGuide(), []);
  const reader = useMemo(() => {
    let lastMs = NaN, lastAspect = NaN, frame: ReplayFrame | null = null;
    let lastOrbit: Orbit | undefined;
    return { guide: ribbon, renderer, onRigState, courtOnly: timeline.courtOnly, sample: (aspect: number) => {
      const ms = offset + clock.current;
      if (lastMs !== ms || lastAspect !== aspect || lastOrbit !== orbit?.current) {
        lastOrbit = orbit?.current;
        frame = timeline.frameAt(ms, aspect, guide, lastOrbit, choice === 'paris');
        lastMs = ms;
        lastAspect = aspect;
      }
      return frame;
    } };
  }, [timeline, offset, clock, guide, ribbon, orbit, renderer, onRigState, choice]);
  return <CourtViewport camera={camera} surface={timeline.surface} environment={environment} replay={reader}
    trajectory={null} showTrajectory={false} loopTrajectory={false} highContrastBall running={false} resetToken={0} onMetrics={ignore}/>;
});
