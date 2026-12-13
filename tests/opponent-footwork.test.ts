import { describe, expect, it } from 'vitest';
import { courtTravel, gatherTravel, runningTravel, spacingTravel, travelPeaks } from '../src/engine/session/courtTravel';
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

  it('leaves the feet quiet on a close read and keeps the first push available under pressure', () => {
    const close = move(.59), patient = { ...close, end: 1.4 };
    const support = (leg: TravelLeg, t: number) => sampleTravel(leg, t, 'right');
    const read = support(patient, .32);
    expect(read.root.x).toBeGreaterThan(.015);
    expect(read.root.x).toBeLessThan(.09);
    expect(read.footTargets).toEqual(support(patient, 0).footTargets);
    expect(read.movement!.pattern).toBe('shuffle');
    expect(support(close, .12).steps!.right.lift).toBeGreaterThan(.25);
    expect(support(close, .25).movement!.speed).toBeGreaterThan(1.5);

    function measure(leg: TravelLeg) {
      let last = support(leg, 0).steps!, count = 0, speed = 0, height = 0;
      const y = last.left.point.y;
      for (let i = 1; i <= 120; ++i) {
        const pose = support(leg, leg.end * i / 120);
        for (const side of ['left', 'right'] as const) {
          const shoe = pose.steps![side];
          if (shoe.lift > .5 && last[side].lift <= .5) count++;
          height = Math.max(height, shoe.point.y - y);
        }
        last = pose.steps!;
        speed = Math.max(speed, pose.movement!.speed);
      }
      return { count, speed, height };
    }
    const easy = measure(patient), urgent = measure(close), wider = measure(move(1.45));
    expect(easy.count).toBe(2);
    expect(urgent.count).toBe(2);
    expect(wider.count).toBe(4);
    expect(easy.speed).toBeLessThan(.7 * urgent.speed);
    expect(easy.height).toBeLessThan(.04);
    expect(easy.height).toBeLessThan(wider.height);
    expect(support(patient, .32)).toEqual(read);
  });

  it('spends only spare time on a weight shift, on one bounded distance clock at every pace', () => {
    expect(spacingTravel(1.5, 3, .5, 1)).toBeUndefined();
    for (const rate of [.5, 1, 1.5, 3]) for (const d of [.05, .25, .59, .87, 1.12]) {
      const { duration, ramp } = courtTravel(d, rate);
      const limit = travelPeaks(d, duration, ramp);
      expect(spacingTravel(d, duration, ramp, rate)).toBeUndefined();
      for (const slack of [.21, 1.45]) {
        const seconds = duration + slack;
        const read = spacingTravel(d, seconds, ramp, rate);
        if (!read && slack < 1) continue;
        const { curve, active } = read!;
        expect(active).toBeGreaterThanOrEqual(duration);
        expect(curve(0).progress).toBe(0);
        expect(curve(1).progress).toBeCloseTo(1, 8);
        expect(curve(1).velocity).toBeCloseTo(0, 8);
        let maxSpeed = 0, maxAcceleration = 0;
        for (let i = 0; i <= 100; i++) {
          const { velocity, acceleration } = curve(i / 100);
          maxSpeed = Math.max(maxSpeed, velocity * d / seconds);
          maxAcceleration = Math.max(maxAcceleration, Math.abs(acceleration) * d / seconds ** 2);
        }
        expect(maxSpeed).toBeLessThanOrEqual(limit.peakSpeed + 1e-7);
        expect(maxAcceleration).toBeLessThanOrEqual(limit.peakAcceleration + 1e-7);
        const delta = 1e-6;
        for (const u of [.06, .15, .3, .64, .79, .96]) {
          const a = curve(u - delta), b = curve(u + delta);
          expect(curve(u).velocity).toBeCloseTo((b.progress - a.progress) / (2 * delta), 5);
          expect(curve(u).acceleration).toBeCloseTo((b.velocity - a.velocity) / (2 * delta), 3);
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
