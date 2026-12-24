import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { REPLAY_LOOKAHEAD_MS } from './replayCues';

export function timestamp(ms: number, digits = 3) {
  const n = Math.floor(Math.max(0, ms));
  const seconds = Math.floor(n / 1000);
  const pad = (x: number) => String(x).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  return (hours ? pad(hours) + ':' : '') + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60)
    + '.' + String(n % 1000).padStart(3, '0').slice(0, digits);
}

/** The scene reads the full-resolution clock. React only refreshes the
 * transport at 30 Hz. A seek commits immediately, including while paused. */
export function useReplayClock(active: boolean, length: number, initial: number, onEnd: () => void, waiting = false, initialSpeed = 1) {
  const clock = useRef(initial);
  const onTick = useRef<((from: number, to: number, includeStart: boolean) => void) | null>(null);
  const includeStart = useRef(true);
  const [elapsed, setElapsed] = useState(initial);
  const [running, setRunning] = useState(false);
  const [restart, setRestart] = useState(0);
  const [speed, setSpeed] = useState(initialSpeed);
  const seek = useCallback((ms: number, play = false) => {
    includeStart.current = true;
    clock.current = ms;
    setElapsed(ms);
    setRunning(play);
    if (play) setRestart(id => id + 1);
  }, []);
  const pause = useCallback(() => {
    setRunning(false);
    setElapsed(clock.current);
  }, []);
  const finish = useEffectEvent(onEnd);
  useLayoutEffect(() => { if (!active) pause(); }, [active, pause]);
  useEffect(() => {
    // Keep the user's Play intent while the first model and court load.
    // The first contact should never disappear behind the loading overlay.
    if (!active || !running) return;
    if (document.hidden) { pause(); return; }
    const from = clock.current, start = performance.now();
    let frame = 0, last = start, rendered = start;
    const tick = (now: number) => {
      // A shader compilation or tab stall cannot jump past a stroke whose
      // sound hasn't been scheduled. Normal frames retain the full clock.
      const previous = clock.current;
      const delta = Math.max(0, now - rendered);
      rendered = Math.max(rendered, now);
      const ms = previous + Math.min(REPLAY_LOOKAHEAD_MS, delta) * speed;
      clock.current = Math.min(length, ms);
      onTick.current?.(previous, clock.current, includeStart.current);
      includeStart.current = false;
      if (ms >= length) {
        seek(length);
        finish();
        return;
      }
      if (now - last >= 1000 / 30) {
        last = now;
        setElapsed(ms);
      }
      frame = requestAnimationFrame(tick);
    };
    const onVisibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', pause);
    if (!waiting) {
      onTick.current?.(from, from, includeStart.current);
      if (onTick.current) includeStart.current = false;
      frame = requestAnimationFrame(tick);
    }
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', pause);
    };
  }, [active, running, length, speed, restart, pause, seek, waiting]);
  const toggle = () => running ? pause() : clock.current >= length ? seek(0, true) : setRunning(true);
  return { clock, onTick, elapsed, running, speed, setSpeed, pause, seek, toggle };
}
