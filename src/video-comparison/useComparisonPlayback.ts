import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ComparisonClip } from './types';
import type { createPlayback } from './decodedVideo';
import { loadVideoTools } from './loadVideoTools';

type Props = {
  clips: ComparisonClip[];
  canvases: Map<string, HTMLCanvasElement>;
  time: number;
  rate: number;
  linked: boolean;
  playing: boolean;
  active: boolean;
  onTime: (time: number) => void;
  onPause: () => void;
  onError: (message: string) => void;
  onCompatibility: () => void;
  onPresented?: (id: string, frame: number) => void;
};

/** Manual seeks and shared decoded-frame playback have separate ownership. */
export function useComparisonPlayback(props: Props): boolean {
  const latest = useRef(props);
  const [buffering, setBuffering] = useState(false);
  useLayoutEffect(() => { latest.current = props; });

  useEffect(() => {
    if (!props.playing || !props.active || !props.linked) { setBuffering(false); return; }
    let stopped = false, request = 0;
    const controller = new AbortController();
    let engine: ReturnType<typeof createPlayback> | undefined;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    const pending = (busy: boolean) => {
      if (!busy) {
        if (waiting !== undefined) {
          clearTimeout(waiting); waiting = undefined;
          setBuffering(false);
        }
      } else if (waiting === undefined) {
        waiting = setTimeout(() => setBuffering(true), 300);
      }
    };
    pending(true);
    const tick = (now: number) => {
      if (!engine) return;
      if (stopped || !latest.current.playing || !latest.current.active || !latest.current.linked) {
        engine.dispose(); return;
      }
      try {
        engine.setRate(latest.current.rate, now);
        const result = engine.tick(now);
        latest.current.onTime(result.time);
        pending(result.buffering);
        if (result.ended) { latest.current.onPause(); return; }
        request = requestAnimationFrame(tick);
      } catch (error) {
        engine.dispose();
        latest.current.onError(error instanceof Error ? error.message : 'Playback could not start. Try another video codec.');
        latest.current.onPause();
      }
    };
    void loadVideoTools(() => import('./decodedVideo'), controller.signal).then(({ createPlayback }) => {
      if (stopped) return;
      const state = latest.current;
      const views = state.clips.map(clip => {
        const canvas = state.canvases.get(clip.id);
        if (!canvas || !clip.index || clip.contact === null || clip.error)
          throw new Error('Playback could not start. Try another video codec.');
        const aligned = { ...clip, index: clip.index, contact: clip.contact };
        return { clip: aligned, canvas, present: (frame: number) => latest.current.onPresented?.(clip.id, frame) };
      });
      // Anchor only after the module is ready; network time must not advance clips.
      engine = createPlayback(views, state.time, state.rate,
        message => latest.current.onError(message), () => latest.current.onCompatibility());
      request = requestAnimationFrame(tick);
    }).catch(error => {
      if (!stopped) { latest.current.onError(error instanceof Error ? error.message : 'Could not load video tools. Check your connection and try again.'); latest.current.onPause(); }
    });
    const hide = () => { if (document.hidden) latest.current.onPause(); };
    document.addEventListener('visibilitychange', hide);
    return () => {
      stopped = true; clearTimeout(waiting); cancelAnimationFrame(request); document.removeEventListener('visibilitychange', hide);
      controller.abort(); engine?.dispose();
    };
  }, [props.playing, props.active, props.linked]);
  return buffering;
}
