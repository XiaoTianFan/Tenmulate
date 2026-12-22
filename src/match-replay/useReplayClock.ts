import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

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
export function useReplayClock(active: boolean, length: number, initial: number, onEnd: () => void, waiting = false) {
  const clock = useRef(initial);
  const [elapsed, setElapsed] = useState(initial);
  const [running, setRunning] = useState(false);
  const [restart, setRestart] = useState(0);
  const [speed, setSpeed] = useState(1);
  const seek = useCallback((ms: number, play = false) => {
    clock.current = ms;
    setElapsed(ms);
    setRunning(play);
    if (play) setRestart(id => id + 1);
  }, []);
  const pause = useCallback(() => seek(clock.current), [seek]);
  const finish = useEffectEvent(onEnd);
  useLayoutEffect(() => { if (!active) pause(); }, [active, pause]);
  useEffect(() => {
    // Keep the user's Play intent while the first model and court load.
    // The first contact should never disappear behind the loading overlay.
    if (!active || !running) return;
    if (document.hidden) { pause(); return; }
    const from = clock.current, start = performance.now();
    let frame = 0, last = start;
    const tick = (now: number) => {
      const ms = from + Math.max(0, now - start) * speed;
      clock.current = Math.min(length, ms);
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
    if (!waiting) frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', pause);
    };
  }, [active, running, length, speed, restart, pause, seek, waiting]);
  const toggle = () => running ? pause() : seek(clock.current >= length ? 0 : clock.current, true);
  return { clock, elapsed, running, speed, setSpeed, pause, seek, toggle };
}
