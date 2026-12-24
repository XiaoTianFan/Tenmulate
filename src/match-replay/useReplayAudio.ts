import { useCallback, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Point } from '../../collaboration/match/decode.mjs';
import type { EnvironmentConfiguration } from '../domain/environment';
import { practiceAudio } from '../engine/audio/AudioCueEngine';
import { cueSpatialMix } from '../engine/audio/spatialCues';
import { useAudioSettings } from '../hooks/useAudioSettings';
import type { Alternative } from './alternative';
import { REPLAY_SOUND_SEED, ReplayCueQueue, replayCues } from './replayCues';
import { courtMaterial } from './replayEnvironment';
import type { reconstruct, ReplayFrame } from './timeline';
import type { useReplayClock } from './useReplayClock';

export function useReplayAudio(active: boolean, playback: ReturnType<typeof useReplayClock>, waiting: boolean,
  environment: EnvironmentConfiguration, timeline: ReturnType<typeof reconstruct>, point: Point, branch: Alternative | null,
  slice?: { startMs: number; endMs: number }) {
  const { audioLevels, soundEnabled, setSoundEnabled, crowdEnabled } = useAudioSettings();
  const status = useSyncExternalStore(practiceAudio.subscribe, practiceAudio.getSnapshot);
  const levels = useMemo(() => crowdEnabled ? audioLevels : { ...audioLevels, crowd: 0 }, [audioLevels, crowdEnabled]);
  const { running, onTick, speed } = playback;
  const playing = running && !waiting && point.coverage !== 'gap';
  const cues = useMemo(() => {
    const events = replayCues(point, timeline.hits, branch);
    if (!slice || branch) return events;
    return events.flatMap(event => {
      const time = point.startMs! + event.time * 1000;
      return time >= slice.startMs && time < slice.endMs ? [{ ...event, time: (time - slice.startMs) / 1000 }] : [];
    });
  }, [point, timeline, branch, slice]);
  const camera = useRef<ReplayFrame['camera'] | null>(null);

  // The app retains the replay tab. Release the shared audio graph when
  // switching modes and never let hidden replay effects configure a drill.
  useLayoutEffect(() => {
    if (!active) return;
    return () => practiceAudio.setPlayback('idle');
  }, [active]);
  useLayoutEffect(() => {
    if (active) practiceAudio.configure(environment, courtMaterial(environment), levels, soundEnabled);
  }, [active, environment, levels, soundEnabled]);
  useLayoutEffect(() => {
    if (active) practiceAudio.setPlayback(playing && !document.hidden ? 'playing' : 'paused');
  }, [active, playing]);
  useLayoutEffect(() => {
    if (!active || !playing || !soundEnabled) return;
    const queue = new ReplayCueQueue(cues);
    let start: number | undefined;
    onTick.current = (from, to, include) => {
      if (include) start = from;
      const time = practiceAudio.liveTime;
      if (document.hidden || time === null) return;
      queue.schedule(start ?? from, to, start !== undefined, speed, time, (cue, when) => {
        const mix = camera.current ? cueSpatialMix(cue.position, camera.current) : undefined;
        const voice = practiceAudio.playCue(cue, levels[cue.kind], REPLAY_SOUND_SEED, mix, Math.max(cue.time, to / 1000), when);
        if (voice) return () => voice.stop(0);
      });
      start = undefined;
      practiceAudio.tick();
    };
    return () => {
      onTick.current = null;
      queue.cancel(practiceAudio.liveTime);
    };
  }, [active, cues, levels, playing, soundEnabled, speed, onTick]);

  const unlock = useCallback(() => {
    if (soundEnabled && ['idle', 'locked', 'unavailable'].includes(practiceAudio.getSnapshot())) practiceAudio.unlock();
  }, [soundEnabled]);
  const audible = soundEnabled && status !== 'locked' && status !== 'unavailable';
  const toggleSound = () => {
    if (!audible) practiceAudio.unlock();
    setSoundEnabled(!audible);
  };
  return { camera, unlock, toggleSound, audible };
}
