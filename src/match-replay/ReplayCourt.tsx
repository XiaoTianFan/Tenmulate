import { memo, useMemo, type RefObject } from 'react';
import { CourtViewport } from '../components/SharedCourt';
import { DEFAULT_ENVIRONMENT } from '../domain/environment';
import { ReplayGuide } from './guide';
import type { reconstruct, ReplayFrame } from './timeline';

const camera = { lateral: 0, eyeHeight: 1.64, behindBaseline: 1, yaw: 0, pitch: -5, fov: 82 };
const ignore = () => {};

/** Read the clock from the renderer, without re-publishing the shared court
 * lease or uploading geometry on each React transport update. */
export const ReplayCourt = memo(function ReplayCourt({ timeline, offset, clock, guide }: {
  timeline: ReturnType<typeof reconstruct>; offset: number; clock: RefObject<number>; guide: boolean;
}) {
  const environment = useMemo(() => ({
    ...DEFAULT_ENVIRONMENT,
    venue: timeline.surface === 'clay' ? 'clay-stadium' as const
      : timeline.surface === 'grass' ? 'grass-center-court' as const : 'hard-open-arena' as const,
  }), [timeline.surface]);
  const ribbon = useMemo(() => new ReplayGuide(), []);
  const reader = useMemo(() => {
    let lastMs = NaN, lastAspect = NaN, frame: ReplayFrame | null = null;
    return { guide: ribbon, sample: (aspect: number) => {
      const ms = offset + clock.current;
      if (lastMs !== ms || lastAspect !== aspect) {
        frame = timeline.frameAt(ms, aspect, guide);
        lastMs = ms;
        lastAspect = aspect;
      }
      return frame;
    } };
  }, [timeline, offset, clock, guide, ribbon]);
  return <CourtViewport camera={camera} surface={timeline.surface} environment={environment} replay={reader}
    trajectory={null} showTrajectory={false} loopTrajectory={false} highContrastBall running={false} resetToken={0} onMetrics={ignore}/>;
});
