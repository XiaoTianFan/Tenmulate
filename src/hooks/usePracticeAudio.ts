import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { SessionLaunch } from '../app/types';
import type { CompiledSession } from '../engine/session/compileSession';
import type { SessionPlayer } from './useSessionPlayer';
import { practiceAudio, type AudioLevels } from '../engine/audio/AudioCueEngine';
import { AudioCueCursor, cueSpatialMix, spatialSessionCues } from '../engine/audio/spatialCues';
import type { PreviewAudioFrame } from '../engine/audio/previewCues';

/** Dispatch on the same scene frame as the ball, with its actual camera pose. */
export function usePracticeAudio(session: CompiledSession, launch: SessionLaunch, player: SessionPlayer, levels: AudioLevels, enabled: boolean) {
  const cursor = useRef(new AudioCueCursor());
  const countdown = useRef<number | null>(null);
  const cues = useMemo(() => spatialSessionCues(session), [session]);
  const seed = useMemo(() => [...session.settings.seed].reduce((value, character) =>
    Math.imul(value ^ character.charCodeAt(0), 16777619), 2166136261), [session.settings.seed]);
  const state = useRef({ player, levels, enabled });
  const status = useSyncExternalStore(practiceAudio.subscribe, practiceAudio.getSnapshot, () => 'idle' as const);
  useLayoutEffect(() => { state.current = { player, levels, enabled }; }, [player, levels, enabled]);
  useLayoutEffect(() => {
    cursor.current.reset(); countdown.current = null; practiceAudio.resetTimeline();
    return () => practiceAudio.setPlayback('idle');
  }, [launch.session]);
  useLayoutEffect(() => {
    practiceAudio.configure(launch.environment, launch.surface, levels, enabled);
  }, [launch.environment, launch.surface, levels, enabled]);
  useLayoutEffect(() => {
    practiceAudio.setPlayback(document.hidden || player.status === 'buffering' ? 'paused' : player.status);
    if (player.status === 'countdown' && player.countdown !== countdown.current) {
      countdown.current = player.countdown;
      if (!document.hidden && enabled) practiceAudio.play('countdown', levels.countdown);
    }
  }, [session, player.status, player.countdown, levels.countdown, enabled]);
  const onAudioFrame = useCallback<PreviewAudioFrame>((time, _flights, camera) => {
    const { player, levels, enabled } = state.current;
    // A final bounce can coincide with completion. The cursor consumes it once.
    const running = enabled && !document.hidden && player.status !== 'paused' && player.status !== 'buffering';
    for (const cue of cursor.current.advance(cues, time, running)) {
      practiceAudio.playCue(cue, levels[cue.kind], seed, cueSpatialMix(cue.position, camera), time);
    }
    practiceAudio.tick();
  }, [cues, seed]);
  useEffect(() => {
    const visibility = () => {
      if (document.hidden) {
        practiceAudio.setPlayback('paused');
        cursor.current.seek(state.current.player.clock.current);
        if (state.current.player.status !== 'completed') state.current.player.pause();
      }
    };
    document.addEventListener('visibilitychange', visibility);
    return () => document.removeEventListener('visibilitychange', visibility);
  }, []);
  const play = useCallback(() => { practiceAudio.unlock(); player.play(); }, [player.play]);
  // A seek and resume can both happen between draws, even for adjacent shots.
  const stopAt = useCallback((action: () => void) => {
    practiceAudio.setPlayback('paused');
    action();
    cursor.current.seek(player.clock.current);
  }, [player.clock]);
  const pause = useCallback(() => stopAt(player.pause), [stopAt, player.pause]);
  const restart = useCallback(() => {
    practiceAudio.unlock(); practiceAudio.resetTimeline(); cursor.current.reset(); countdown.current = null;
    player.restart();
  }, [player.restart]);
  const previous = useCallback(() => stopAt(player.previous), [stopAt, player.previous]);
  const next = useCallback(() => stopAt(player.next), [stopAt, player.next]);
  return { status, onAudioFrame, player: { ...player, play, pause, restart, previous, next } };
}
