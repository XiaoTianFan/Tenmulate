import { cameraPoint } from './lens';
import { cameraMotion, forAnchor, mappingIssue } from './cameraMotion';
import { flightProjection, type Projection } from './projection';
import { measureStreak, refineAdvance } from './streak';
import { fitFlight, flightResidual, refitFlight, type FlightObservation } from './flightFit';
import { calibrate, atHeight, atDepth, contactCourtDepth, COURT } from './geometry';
import { reconstruct } from './physics';
import { lateralBend, serveArc } from './serveArc';
import {
  type Point,
  type ServeSetup,
  type SpeedInput,
  type SpeedResult,
  type Camera,
  type CourtAnchor,
  type StreakFit
} from './types';
import { courtRequirement, markedCourtKeys } from './courtCoverage';
const clone = (s: ServeSetup): ServeSetup => ({
  ...s,
  lines: Object.fromEntries(
    Object.entries(s.lines).map(([k, line]) => [k, { ...line!, points: line!.points.map((p) => ({ ...p })) }])
  ),
  motion: s.motion?.enabled ? { ...s.motion, lines: structuredClone(s.motion.lines) } : s.motion,
  contact: s.contact && { ...s.contact },
  streak: s.streak && { ...s.streak },
  bounce: s.bounce && { ...s.bounce },
  flight: s.flight.map((p) => ({ ...p }))
});
function frameHalfSpan(input: SpeedInput, f: number) {
  const times = input.index.timestamps;
  return Math.max(
    f > 0 ? times[f] - times[f - 1] : times[Math.min(1, times.length - 1)] - times[0],
    f + 1 < times.length ? times[f + 1] - times[f] : input.index.end - times[f]
  );
}
function candidate(
  setup: ServeSetup,
  projection: ReturnType<typeof flightProjection>,
  duration: number,
  depth: number,
  drag: number,
  lift: number,
  bend = 0
) {
  const contact = atDepth(
      projection.contact.p,
      cameraPoint(projection.contact, setup.contact!),
      contactCourtDepth(setup, depth)
    ),
    bounce = atHeight(projection.bounce.p, cameraPoint(projection.bounce, setup.bounce!), COURT.ballRadius);
  const height = contact[2];
  if (!(height >= 0.3 && height <= 5.5))
    throw new Error(
      'The derived contact height is implausible. Check the ball mark, serving end and contact depth.'
    );
  const dx = bounce[0] - contact[0],
    dy = bounce[1] - contact[1],
    distance = Math.hypot(dx, dy);
  if (
    distance < 1 ||
    distance > 40 ||
    Math.min(Math.abs(contact[1]), Math.abs(contact[1] - COURT.length)) > 3 ||
    Math.abs(contact[0]) > COURT.halfWidth + 2 ||
    (contact[1] - COURT.net) * (bounce[1] - COURT.net) >= 0
  )
    throw new Error(
      'The reconstructed contact and bounce do not describe a serve across the net. Check serving end, contact depth, court lines and ball marks.'
    );
  const arc = serveArc(dx, dy, bend);
  const model = reconstruct(arc.distance, duration, height, COURT.ballRadius, drag, lift);
  const path = model.path.map((q) => {
    const [x, y] = arc.step(q.distance);
    const xyz: [number, number, number] = [contact[0] + x, contact[1] + y, q.z];
    return { ...projection.pixel(xyz, q.time / duration), z: q.z, time: q.time, world: xyz };
  });
  let clearance = Infinity;
  for (let i = 1; i < path.length; i++)
    if ((path[i].world[1] - COURT.net) * dy >= 0) {
      const a = path[i - 1],
        b = path[i];
      const t = (COURT.net - a.world[1]) / (b.world[1] - a.world[1]);
      const x = a.world[0] + (b.world[0] - a.world[0]) * t;
      const support = setup.netSupports === 'doubles' ? 6.399 : 5.029;
      clearance =
        a.z +
        (b.z - a.z) * t -
        COURT.ballRadius -
        (COURT.centerHeight + (COURT.postHeight - COURT.centerHeight) * (x / support) ** 2);
      break;
    }
  return { contact, bounce, distance, model, path, clearance, tangent: arc.tangent };
}

export function estimateServe(
  input: SpeedInput,
  progress: (fraction: number) => void = () => {}
): SpeedResult {
  const s = input.setup,
    times = input.index.timestamps;
  if (!(input.width > 0 && input.height > 0))
    throw new Error('Read the video dimensions before mapping the court.');
  const moving = !!s.motion?.enabled;
  const anchors: CourtAnchor[] = moving ? ['first', 'second'] : ['first'];
  if (input.contact === null || !s.contact || s.contact.frame !== input.contact)
    throw new Error('Mark the ball on the selected contact frame.');
  if (
    !s.bounce ||
    s.bounce.frame <= input.contact ||
    s.bounce.frame > input.end ||
    s.bounce.frame >= times.length ||
    input.contact < input.start ||
    input.contact < 0 ||
    !Number.isInteger(s.bounce.frame) ||
    !Number.isInteger(input.contact)
  )
    throw new Error('Mark the first bounce after contact, inside the excerpt.');
  for (const anchor of anchors) {
    const group = forAnchor(s, anchor),
      requirement = courtRequirement(group);
    if (requirement) throw new Error(requirement);
    for (const key of markedCourtKeys(group)) {
      const frame = group.lines[key]!.frame;
      if (!Number.isInteger(frame) || frame < 0 || frame >= times.length)
        throw new Error('Each court line needs a valid source frame.');
    }
  }
  const issue = mappingIssue(s, input.index);
  if (issue) throw new Error(issue);
  if (
    ![
      s.contactDepth,
      s.depthError,
      s.pixelError,
      s.frameError,
      s.slowdown,
      s.drag,
      s.dragError,
      s.liftError
    ].every(Number.isFinite) ||
    s.contactDepth < -1 ||
    s.contactDepth > 3 ||
    s.depthError < 0 ||
    s.depthError > 1.5 ||
    !['near', 'far'].includes(s.servingEnd) ||
    s.pixelError < 0.25 ||
    s.pixelError > 30 ||
    s.frameError < 0.5 ||
    s.frameError > 3 ||
    s.slowdown < 1 ||
    s.slowdown > 16 ||
    s.drag < 0 ||
    s.drag > 0.06 ||
    s.dragError < 0 ||
    s.dragError > s.drag ||
    s.liftError < 0 ||
    s.liftError > 0.02
  )
    throw new Error('Check the measurement uncertainties and physical assumptions.');
  if (s.streak && s.streak.frame !== s.contact.frame)
    throw new Error('Mark the end of the streak on the same frame as contact.');
  const marks = [s.contact, s.bounce, ...s.flight, ...(s.streak ? [s.streak] : [])];
  if (
    s.flight.length > 24 ||
    !marks.every(
      (p) =>
        Number.isInteger(p.frame) &&
        p.frame >= input.contact! &&
        p.frame <= s.bounce!.frame &&
        Number.isFinite(p.x + p.y + p.radius) &&
        (p.offsetSeconds === undefined ||
          Math.abs(p.offsetSeconds) <= 0.501 * frameHalfSpan(input, p.frame)) &&
        p.x >= 0 &&
        p.x <= 1 &&
        p.y >= 0 &&
        p.y <= 1 &&
        p.radius >= 0
    )
  )
    throw new Error('Ball checks must lie between contact and the first bounce.');
  // A manual streak and a fitted strike are alternative timing cues.
  // The two-frame camera model is anchored to the original picture times.
  const hitOffset = s.streak || moving ? 0 : (s.contact.offsetSeconds ?? 0);
  const bounceOffset = moving ? 0 : (s.bounce.offsetSeconds ?? 0);
  const nominal = (times[s.bounce.frame] + bounceOffset - times[input.contact] - hitOffset) / s.slowdown;
  const timeError =
    (s.frameError * (frameHalfSpan(input, input.contact) + frameHalfSpan(input, s.bounce.frame))) /
    s.slowdown;
  if (!Number.isFinite(nominal + timeError) || nominal - timeError <= 0.03 || nominal + timeError > 3)
    throw new Error('Contact and bounce timing is too uncertain. Check the frames and recording slowdown.');
  const { width, height, index } = input;
  const camera = calibrate(s, width, height);
  const second = moving ? calibrate(forAnchor(s, 'second'), width, height) : undefined;
  const motion = second && cameraMotion(s, index, width, height, camera, second);
  const cameras = { camera, motion };
  const annotationError = Math.max(camera.pixelError, second?.pixelError ?? 0);
  const observations = (setup: ServeSetup, advance: number): FlightObservation[] =>
    setup.flight
      .filter((p) => p.frame > input.contact! && p.frame < s.bounce!.frame)
      .map((p) => ({
        ...p,
        fraction:
          ((times[p.frame] + (moving ? 0 : (p.offsetSeconds ?? 0)) - times[input.contact!] - hitOffset) /
            s.slowdown +
            advance) /
          (nominal + advance),
        sigma: Math.max(1, annotationError, p.radius)
      }));
  // Independent lateral agreement protects the lift fit from a slice.
  // Keep the original straight ground path with sparse/contradictory marks.
  const bend = lateralBend(
    (side) => candidate(s, flightProjection(cameras, 0), nominal, s.contactDepth, s.drag, 0, side),
    observations(s, 0),
    width
  );
  const solve = (advance: number, strict: boolean) => {
    const projection = flightProjection(cameras, advance / nominal);
    return fitFlight(
      (lift) => candidate(s, projection, nominal + advance, s.contactDepth, s.drag, lift, bend),
      observations(s, advance),
      width,
      height,
      strict
    );
  };

  // Locate the visible end on a trial flight. The implied travel changes
  // contact time, which in turn changes the path. Reproject until stable.
  let advance = 0,
    streakFit: StreakFit | undefined;
  if (s.streak) {
    let trial = solve(0, false);
    for (let i = 0; i < 4; i++) {
      streakFit = measureStreak(input, s, nominal, trial.value.path, annotationError);
      if (streakFit.status !== 'used') {
        advance = 0;
        break;
      }
      let next = streakFit.advanceSeconds;
      if (trial.fit.observations.length) {
        const initial = trial.fit.lift;
        next = refineAdvance(streakFit, (offset) => {
          const projection = flightProjection(cameras, offset / nominal);
          const points = observations(s, offset);
          const make = (lift: number) =>
            candidate(s, projection, nominal + offset, s.contactDepth, s.drag, lift, bend);
          const fitted = refitFlight(
            make,
            points.filter((_, j) => trial.fit.observations[j].used),
            width,
            height,
            initial
          );
          return points.reduce(
            (sum, p) => sum + Math.min(16, (flightResidual(fitted.path, p, width, height) / p.sigma) ** 2),
            0
          );
        });
      }
      const settled = Math.abs(next - advance) < 0.00002;
      advance = next;
      if (settled || i === 3) break;
      trial = solve(advance, false);
    }
    if (streakFit) streakFit.advanceSeconds = advance;
  }
  const duration = nominal + advance;
  const { value: base, fit } = solve(advance, true);
  // A curved solution may clear the net even when the zero-lift solution would not.
  if (base.clearance < 0 || base.model.path.slice(0, -1).some((q) => q.z < COURT.ballRadius - 1e-4))
    throw new Error(
      'The model reaches the net or ground before the marked bounce. Check for an earlier collision or revise the annotations.'
    );
  const speeds = [base.model.kph],
    heights = [base.contact[2]];
  const accepted = fit.observations.filter((o) => o.used);
  const flightRms = accepted.length
    ? Math.hypot(...accepted.map((o) => o.residualPixels)) / Math.sqrt(accepted.length)
    : null;
  const usedFrames = new Set(accepted.map((o) => o.frame));
  // Keep the original full-frame timing envelope even with a streak. The
  // shutter phase is inferred, and may not constrain the true contact.
  const centre = { setup: s, duration: nominal, depth: s.contactDepth, drag: s.drag, lift: fit.lift };
  type Variant = typeof centre & { cameras?: Projection; refit?: CourtAnchor; nominalClock?: boolean };
  const variants: Variant[] = [];
  for (const a of [-1, 1])
    for (const b of [-1, 1])
      for (const c of [-1, 1])
        for (const d of [-1, 1])
          variants.push({
            setup: s,
            duration: (times[s.bounce.frame] - times[input.contact]) / s.slowdown + a * timeError,
            depth: s.contactDepth + b * s.depthError,
            drag: s.drag + c * s.dragError,
            lift: (d < 0 ? fit.liftRange[0] : fit.liftRange[1]) + d * s.liftError,
            cameras,
            nominalClock: true
          });
  const perturb = (p: Point, axis: 'x' | 'y', delta: number) => {
    p[axis] += delta / (axis === 'x' ? width : height);
  };
  // Both photos use the same device. Shift their assumed principal points
  // together, even if one has enough controls for an unrestricted fit.
  if (camera.reduced || second?.reduced) {
    const shifted = (reference: Camera, anchor: CourtAnchor, x: number, y: number) => {
      if (!reference.reduced) return reference;
      const { principal, principalErrorPixels: d } = reference.reduced;
      return calibrate(forAnchor(s, anchor), width, height, false, reference.mapping, {
        reference,
        principal: { x: principal.x + (x * d) / width, y: principal.y + (y * d) / height }
      });
    };
    for (const x of [-1, 0, 1])
      for (const y of [-1, 0, 1]) {
        if (!x && !y) continue;
        const a = shifted(camera, 'first', x, y);
        const b = second && shifted(second, 'second', x, y);
        variants.push({
          ...centre,
          cameras: { camera: a, motion: b && cameraMotion(s, index, width, height, a, b) }
        });
      }
  }
  for (const anchor of anchors)
    for (const mark of markedCourtKeys(forAnchor(s, anchor)))
      for (let endpoint = 0; endpoint < 2; endpoint++)
        for (const axis of ['x', 'y'] as const)
          for (const sign of [-1, 1]) {
            const setup = clone(s);
            const annotation = forAnchor(setup, anchor).lines[mark]!;
            perturb(
              annotation.points[endpoint],
              axis,
              sign * Math.max(annotationError, annotation.pixelFloor)
            );
            variants.push({ ...centre, setup, refit: anchor });
          }
  const ballKeys: ('contact' | 'bounce' | 'streak')[] = ['contact', 'bounce'];
  if (streakFit?.status === 'used') ballKeys.push('streak');
  for (const key of ballKeys)
    for (const axis of ['x', 'y'] as const)
      for (const sign of [-1, 1]) {
        const setup = clone(s);
        perturb(setup[key]!, axis, sign * Math.max(annotationError, s[key]!.radius));
        variants.push({ ...centre, setup, cameras });
      }
  let seed = 0x1472abcd;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 4294967296) * 2 - 1;
  };
  for (let i = 0; i < 64; i++) {
    const setup = clone(s);
    for (const anchor of anchors) {
      const biasX = random(),
        biasY = random();
      for (const line of Object.values(forAnchor(setup, anchor).lines))
        for (const p of line!.points) {
          perturb(p, 'x', (i % 2 ? random() : biasX) * Math.max(annotationError, line!.pixelFloor));
          perturb(p, 'y', (i % 2 ? random() : biasY) * Math.max(annotationError, line!.pixelFloor));
        }
    }
    for (const key of ballKeys) {
      perturb(setup[key]!, 'x', random() * Math.max(annotationError, setup[key]!.radius));
      perturb(setup[key]!, 'y', random() * Math.max(annotationError, setup[key]!.radius));
    }
    for (const mark of setup.flight) {
      perturb(mark, 'x', random() * Math.max(annotationError, mark.radius));
      perturb(mark, 'y', random() * Math.max(annotationError, mark.radius));
    }
    variants.push({
      setup,
      duration: nominal + random() * timeError,
      depth: s.contactDepth + random() * s.depthError,
      drag: s.drag + random() * s.dragError,
      lift: fit.lift + random() * s.liftError
    });
  }

  const refitCameras = (v: Variant): Projection => {
    if (v.cameras) return v.cameras;
    const a =
      v.refit === 'second'
        ? camera
        : calibrate(v.setup, width, height, false, camera.mapping, { reference: camera });
    const b =
      !second || v.refit === 'first'
        ? second
        : calibrate(forAnchor(v.setup, 'second'), width, height, false, second.mapping, {
            reference: second
          });
    return { camera: a, motion: b && cameraMotion(v.setup, index, width, height, a, b) };
  };
  let collisionVariants = 0;
  variants.forEach((v, i) => {
    try {
      const fitted = refitCameras(v);
      let phase = v.nominalClock ? 0 : advance;
      if (streakFit?.status === 'used' && !v.nominalClock) {
        const trial = candidate(
          v.setup,
          flightProjection(fitted, phase / nominal),
          v.duration + phase,
          v.depth,
          v.drag,
          v.lift,
          bend
        );
        const mark = measureStreak(input, v.setup, nominal, trial.path, annotationError);
        // Move with the perturbed endpoint, keeping the fitted phase inside
        // its feasible interval. If the cue is no longer resolved, use PTS.
        phase =
          mark.travelSeconds === null
            ? 0
            : Math.max(
                mark.travelSeconds - mark.frameSeconds / 2,
                Math.min(mark.frameSeconds / 2, advance + (mark.travelSeconds - streakFit.travelSeconds!) / 2)
              );
      }
      const projection = flightProjection(fitted, phase / nominal);
      const make = (lift: number) =>
        candidate(v.setup, projection, v.duration + phase, v.depth, v.drag, lift, v.nominalClock ? 0 : bend);
      const r = make(v.lift);
      let collision = r.clearance < 0;
      if (accepted.length) {
        const refit = refitFlight(
          make,
          observations(v.setup, phase).filter((o) => usedFrames.has(o.frame)),
          width,
          height,
          fit.lift
        );
        speeds.push(refit.model.kph);
        collision ||= refit.clearance < 0;
      }
      speeds.push(r.model.kph);
      heights.push(r.contact[2]);
      if (collision) collisionVariants++;
    } catch {
      throw new Error(
        'Small annotation changes make this estimate unstable. Refine court, net and ball marks.'
      );
    }
    progress((i + 1) / variants.length);
  });
  const rangeKph: [number, number] = [Math.min(...speeds), Math.max(...speeds)];
  if ((rangeKph[1] - rangeKph[0]) / base.model.kph > 0.5)
    throw new Error(
      'The speed range is too wide to report reliably. Refine timing, court marks or contact-depth uncertainty.'
    );
  return {
    launchKph: base.model.kph,
    rangeKph,
    horizontalMeanKph: (3.6 * base.distance) / duration,
    flightSeconds: duration,
    ...(hitOffset !== 0 || bounceOffset !== 0 ? { fittedTiming: { hitOffset, bounceOffset } } : {}),
    distance: base.distance,
    contact3D: base.contact,
    contactHeightRange: [Math.min(...heights), Math.max(...heights)],
    bounce3D: base.bounce,
    velocity: base.model.velocity,
    camera,
    ...(motion && { motion }),
    ...(streakFit && { streakFit }),
    netClearance: base.clearance,
    flightRms,
    checkedPoints: fit.observations.length,
    ...(bend ? { launchDirection: base.tangent } : {}),
    flightFit: bend ? { ...fit, lateralBendMeters: bend } : fit,
    variants: variants.length,
    collisionVariants,
    path: base.path
  };
}
