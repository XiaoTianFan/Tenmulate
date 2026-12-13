import { describe, expect, it } from 'vitest';
import { courtTravel, gatherTravel, runningTravel } from '../src/engine/session/courtTravel';
import { sampleTravel, type TravelLeg } from '../src/engine/session/opponentMovement';

const move = (x: number, z = 0, slow = false): TravelLeg => {
  const profile = courtTravel(Math.hypot(x, z), 1);
  return {
    from: { x: 0, y: 0, z: 13 }, to: { x, y: 0, z: 13 + z }, fromYaw: Math.PI, toYaw: Math.PI,
    stage: 'approach', start: 0, end: slow ? 1.6 : profile.duration,
    ramp: profile.ramp, launch: true, gather: slow ? .42 : undefined,
  };
};

describe('directional footwork', () => {
  it.each(['left', 'right'] as const)('opens laterally, crosses once at middle range and runs on a long chase (%s)', hand => {
    const mirror = hand === 'right' ? 1 : -1;
    for (const side of [-1, 1]) {
      for (const x of [.39, 1.22, 2.32, 4.9]) {
        const leg = move(x * side, .05, x < .4);
        const step = (u: number) => sampleTravel(leg, u * leg.end, hand);
        const pattern = step(.5).movement!.pattern;
        expect(pattern).toBe(x < .4 ? 'adjust' : x < 1.5 ? 'shuffle' : x < 3 ? 'cross-front' : 'run');
        let openings = 0, reversed = false, minWidth = Infinity, maxAir = 0, peak = 0;
        const start = step(0).steps!;
        for (let i = 0; i <= 180; i++) {
          const pose = step(i / 180), { left, right } = pose.steps!;
          const width = (right.point.x - left.point.x) * mirror;
          if (width < 0 && !reversed) openings++;
          reversed = width < 0;
          minWidth = Math.min(minWidth, width);
          maxAir = Math.max(maxAir, Math.min(left.point.y - start.left.point.y, right.point.y - start.right.point.y));
          peak = Math.max(peak, left.point.y - start.left.point.y, right.point.y - start.right.point.y);
        }
        if (x < 1.5) {
          expect(minWidth).toBeGreaterThan(.4);
          expect(peak).toBeLessThan(.08);
          if (x < .4) expect(maxAir).toBeLessThan(.003);
        } else if (x < 3) {
          expect(openings).toBe(1);
          expect(reversed).toBe(false);
        } else {
          expect(step(.5).layers.some(layer => layer.clip.startsWith('cross-'))).toBe(false);
          expect(peak).toBeGreaterThan(.12);
          expect(peak).toBeLessThan(.19);
        }
      }
    }
  });

  it('uses the same timing for position, speed and acceleration on a running strike and a gather', () => {
    const distance = 3.8, seconds = 1.8, tail = .24, speed = 1.74;
    const clock = runningTravel(distance, seconds, tail, speed, .5);
    const t = seconds / clock.duration;
    expect(clock.carry).toBeCloseTo(tail * speed / 2);
    expect(clock.curve(t).progress * (distance + clock.carry)).toBeCloseTo(distance, 8);
    expect(clock.curve(t).velocity * (distance + clock.carry) / clock.duration).toBeCloseTo(speed, 8);
    expect(clock.curve(t + .04).acceleration).toBeLessThan(0);
    for (const sample of [clock.curve, (u: number) => gatherTravel(u, .5, .46)]) {
      expect(sample(0).progress).toBe(0);
      expect(sample(1).velocity).toBeCloseTo(0, 8);
      expect(sample(1).progress).toBeCloseTo(1, 8);
      const delta = 1e-6;
      for (const u of [.02, .21, .32, .5, .63, .7, .83, t, .96]) {
        const a = sample(u - delta), b = sample(u + delta);
        expect(sample(u).velocity).toBeGreaterThan(0);
        expect(sample(u).velocity).toBeCloseTo((b.progress - a.progress) / (2 * delta), 5);
        expect(sample(u).acceleration).toBeCloseTo((b.velocity - a.velocity) / (2 * delta), 3);
      }
    }
  });
});
