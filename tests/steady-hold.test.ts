import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSteadyHold } from '../src/video-comparison/speed/steadyHold';

describe('stationary court/ball placement', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('confirms after five seconds, preserving the last exact point despite touch jitter', () => {
    const confirm = vi.fn();
    const hold = createSteadyHold(confirm);
    hold.start({ x: 100, y: 200 }, { x: 0.25, y: 0.5 });
    vi.advanceTimersByTime(4000);
    const last = { x: 0.25125, y: 0.500625 };
    hold.move({ x: 101, y: 200.5 }, last);
    vi.advanceTimersByTime(999);
    expect(confirm).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(confirm).toHaveBeenCalledExactlyOnceWith(last);
  });

  it('restarts for cumulative drift even when each individual movement is small', () => {
    const confirm = vi.fn();
    const hold = createSteadyHold(confirm);
    hold.start({ x: 100, y: 200 }, { x: 0.25, y: 0.5 });
    for (let i = 1; i <= 3; i++) {
      vi.advanceTimersByTime(1000);
      hold.move({ x: 100 + i, y: 200 }, { x: (100 + i) / 400, y: 0.5 });
    }
    vi.advanceTimersByTime(4999);
    expect(confirm).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(confirm).toHaveBeenCalledExactlyOnceWith({ x: 103 / 400, y: 0.5 });
  });

  it('consumes a confirmed press until a new press starts', () => {
    const confirm = vi.fn();
    const hold = createSteadyHold(confirm);
    hold.start({ x: 0, y: 0 }, { x: 0.1, y: 0.2 });
    vi.advanceTimersByTime(5000);
    hold.move({ x: 200, y: 300 }, { x: 0.7, y: 0.8 });
    vi.advanceTimersByTime(10000);
    expect(confirm).toHaveBeenCalledTimes(1);
    hold.start({ x: 200, y: 300 }, { x: 0.7, y: 0.8 });
    vi.advanceTimersByTime(5000);
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(confirm).toHaveBeenLastCalledWith({ x: 0.7, y: 0.8 });
  });

  it('never confirms a cancelled or replaced gesture', () => {
    const confirm = vi.fn();
    const hold = createSteadyHold(confirm);
    hold.start({ x: 0, y: 0 }, { x: 0.1, y: 0.2 });
    vi.advanceTimersByTime(4999);
    hold.cancel();
    hold.move({ x: 0, y: 0 }, { x: 0.3, y: 0.4 });
    vi.advanceTimersByTime(10000);
    expect(confirm).not.toHaveBeenCalled();
    hold.start({ x: 0, y: 0 }, { x: 0.1, y: 0.2 });
    vi.advanceTimersByTime(3000);
    hold.start({ x: 200, y: 300 }, { x: 0.8, y: 0.9 });
    vi.advanceTimersByTime(4999);
    expect(confirm).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(confirm).toHaveBeenCalledExactlyOnceWith({ x: 0.8, y: 0.9 });
  });
});
