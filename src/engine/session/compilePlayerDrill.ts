import { minimumContactEffort, opponentContactEffort, resolveOpponentStroke } from './opponentStroke';
import { defensiveSpin, driveHeight, fitDriveFlight, groundedOpponentShot, opponentContactCeiling } from './opponentContact';
import { resolveOpponentOpening } from './opponentOpening';
import type { OpponentBall, DrillDefinitionV2, OpeningFeed, PlayerShotEventV2, ShotDefinitionV1 } from '../../content/types';
import type { CompiledRepetition, CompiledSession, SessionSettings } from './compileSession';
import type { Vec3 } from '../../domain/vector';
import type { CameraConfiguration } from '../rendering/TennisScene';
import type { FlightSample, RallySearch, ResolvedTrajectory } from '../trajectory/physics';
import { landingZoneCenter, sampleLandingZone, sampleParameter, type LandingZone } from '../trajectory/landingZone';
import { createSeededRandom } from '../random/seeded';
import { cameraTravelSeconds, DEFAULT_DRILL_CAMERA, type CameraTransition } from './cameraTimeline';
import { planTennisCamera, TENNIS_CAMERA, type TennisCameraExchange } from './tennisCamera';
import { cameraPlayerPosition, type Reachability } from './playerCoverage';
import { contactDistance, contactHeight, landsInZone, opponentContacts, playerContacts, playerFamilyContacts, playerContactAnchor, playerContactCamera, playerContactHeight, playerContactHeightCost, resolveCourtFlight, trimFlight } from './courtFlight';
import { minimumMotionGap, motionEvent, withPreparedApproach } from './opponentTimeline';
import { movementRelease, recoveryTiming } from './opponentMovement';
import { normalizeRhythm, normalizeShotInterval } from './rhythm';
import { solveShotInterval } from './shotTiming';
import { defaultReturnShot } from './returnShot';
import { bounceContactCost, bounceContactPhase, bounceContactPreference, incomingContact, type BounceContactPhase } from './bounceContact';

export type ScheduledDrillFlight = Readonly<{ owner: 'player' | 'opponent'; phase: 'opening' | 'player' | 'response';
  eventIndex: number; startTime: number; endTime: number; trajectory: ResolvedTrajectory }>;
export type CompiledPlayerEvent = Readonly<{ index: number; event: PlayerShotEventV2; setIndex: number;
  contactCamera: CameraConfiguration;
  startTime: number; incomingIndex: number; responseIndex?: number; trajectory: ResolvedTrajectory;
  timing?: Readonly<{ requested: number; actual: number; limited: boolean }>;
  opponentContactPhase?: BounceContactPhase; }>;
export type DrillPlanningIssue = Readonly<{ index: number; phase: 'opening' | 'player' | 'response'; message: string }>;
type IncomingFit = { trajectory: ResolvedTrajectory; contact: FlightSample | null; score: number };
type ResponseFit = { contact: FlightSample; fit: IncomingFit; rep: CompiledRepetition; score: number };
export type PlayerShotSelection = Readonly<{ eventId: string; opening: boolean; initialOpening?: boolean }>;
export type ShotPreviewTrajectories = Readonly<{ player?: ResolvedTrajectory; opponent?: ResolvedTrajectory }>;
export const MAX_PLAYER_DRILL_SHOTS = 200;

/** Reply placements for a player crossing the net area between volleys.
 * The small adjustment retains at least two thirds of the seeded placement.
 * Reserve the centre and inside lane for an otherwise broken exchange. */
function volleyAims(zone: LandingZone, target: { x: number; z: number }, fromX: number) {
  const center = landingZoneCenter(zone);
  const inside = { ...center, x: center.x + Math.sign(fromX - center.x) * .42 * (zone.maxX - zone.minX) };
  const dx = inside.x - target.x, dz = inside.z - target.z;
  const distance = Math.hypot(dx, dz);
  const fraction = distance > 0 ? Math.min(1 / 3, .35 / distance) : 0;
  const near = fraction ? { x: target.x + dx * fraction, z: target.z + dz * fraction } : undefined;
  return { center, inside, near };
}

export function compilePlayerDrill(drill: DrillDefinitionV2, settings: SessionSettings, selection?: PlayerShotSelection,
  onProgress?: (session: CompiledSession) => void): CompiledSession {
  if (!drill.events.length) throw new Error('A drill needs at least one player shot.');
  const count = Math.max(1, Math.min(MAX_PLAYER_DRILL_SHOTS, Math.floor(settings.repetitions)));
  const rhythm = normalizeRhythm(settings.rhythmPercent ?? drill.defaultRhythmPercent ?? 100);
  const movement = normalizeRhythm(settings.movementPercent ?? drill.defaultMovementPercent ?? 100);
  const interval = normalizeShotInterval(settings.shotIntervalSeconds ?? settings.interval ?? drill.defaultInterval);
  const workBlock = Math.max(1, Math.min(drill.events.length, Math.floor(settings.workBlockSize)));
  const continuesPoint = (sequence: readonly PlayerShotEventV2[], index: number) =>
    !!sequence[index + 1] && (index + 1) % workBlock !== 0 && !sequence[index + 1]!.openingFeed;
  const cameraScale = Math.max(0, Math.min(1, settings.cameraMotionScale ?? 1));
  let initialCamera = drill.events[0]!.camera;
  const events = Array.from({ length: count }, (_, index) => {
    const event = drill.events[index % drill.events.length]!;
    return event.camera.fov === initialCamera.fov ? event : { ...event, camera: { ...event.camera, fov: initialCamera.fov } };
  });
  const repetitions: CompiledRepetition[] = [], playerEvents: CompiledPlayerEvent[] = [], flights: ScheduledDrillFlight[] = [];
  const issues: DrillPlanningIssue[] = [], restPeriods: { afterIndex: number; startTime: number; endTime: number }[] = [];
  const transitions: CameraTransition[] = [];
  const cameraExchanges: TennisCameraExchange[] = [];
  let incoming: IncomingFit | null = null, incomingIndex = -1, setIndex = -1;
  let endTime = 0, lastCamera: CameraConfiguration = initialCamera, motionTimingAdjusted = false;

  const random = (role: string, index: number, parameter: string) => createSeededRandom(`${settings.seed}:player-drill:${role}:${index}:${parameter}`);
  const sampleZone = (zone: LandingZone, role: string, index: number) => {
    const draw = random(role, index, 'landing');
    const x = draw(), z = draw();
    // Reflect the horizontal quantile, not just the rectangle. Uniform coverage
    // and the seed's relative placement remain consistent when changing hands.
    let axis = 0;
    return sampleLandingZone(zone, () => axis++ === 0 ? drill.playerHand === 'left' ? 1 - x : x : z);
  };
  const sampleBall = (ball: OpponentBall, role: string, index: number): OpponentBall => ({ ...ball,
    paceKmh: sampleParameter(ball.paceKmh, ball.variationPercent / 100, 20, 260, random(role, index, 'speed')),
    spinRateRpm: sampleParameter(ball.spinRateRpm, ball.variationPercent / 100, 0, 6000, random(role, index, 'spin')) });
  const resolve = (source: Vec3, ball: OpponentBall, zone: LandingZone, target: { x: number; z: number }, pace = ball.paceKmh,
    accepts?: (flight: ResolvedTrajectory) => boolean, { fixedLaunchSpeed = false, search = 'best' }:
      { fixedLaunchSpeed?: boolean; search?: RallySearch } = {}) =>
    resolveCourtFlight({ source, target, landingZone: zone, family: ball.family, opponentHand: ball.hand,
      launchSpeedKmh: pace, spin: ball.spin, spinRateRpm: ball.spinRateRpm, surface: settings.surface,
      minimumNetClearanceM: ball.netClearanceM, bounceFactor: ball.bounceFactor, trajectoryMode: ball.trajectoryMode, windVelocity: settings.windVelocity, fixedLaunchSpeed }, accepts, search);
  // Fit the incoming height before choosing the stroke. Filtering only
  // after the bounce has been solved can leave a drive at ankle height
  // even when every contact on that particular arc is too low.
  const playerArc = (source: Vec3, player: OpponentBall, zone: LandingZone, target: { x: number; z: number },
    response?: OpponentBall, accepts?: (flight: ResolvedTrajectory, contact: FlightSample) => boolean) => {
    if (!response) return resolve(source, player, zone, target);
    const playable = (flight: ResolvedTrajectory, minimum: number) => opponentContacts(flight, response)
      .some(contact => contact.position.y >= minimum && (!accepts || accepts(flight, contact)));
    const floor = player.trajectoryMode === 'natural' ? driveHeight(response) : 0;
    return fitDriveFlight(floor, minimum => resolve(source, player, zone, target, player.paceKmh,
      flight => playable(flight, minimum)), playable);
  };
  const replyAt = (ball: OpponentBall, contact: FlightSample): OpponentBall => {
    const change = defensiveSpin(contact.position.y, driveHeight(ball), ball.contactTiming, ball.trajectoryMode);
    return change ? { ...ball, ...change } : ball;
  };
  const fitIncoming = (source: Vec3, ball: OpponentBall, zone: LandingZone, target: { x: number; z: number }, receiver?: PlayerShotEventV2, desired?: number,
    canReceive?: (contact: FlightSample) => boolean, preferHeight = true): IncomingFit => {
    let best: IncomingFit | undefined;
    const receivingContacts = (flight: ResolvedTrajectory) => receiver ? playerContacts(flight, receiver) : [];
    const reachable = (contact: FlightSample) => !canReceive || canReceive(contact);
    const netReceiver = receiver && ['volley', 'half-volley'].includes(receiver.ball.family);
    const matchesHeight = (contact: FlightSample) => !netReceiver || Math.abs(contact.position.y - playerContactHeight(receiver!)) <= .15;
    for (const factor of ball.trajectoryMode === 'exact' || ['groundstroke', 'approach', 'half-volley'].includes(ball.family) ? [1] : [1, .85, 1.15]) {
      let trajectory = resolve(source, ball, zone, target, ball.paceKmh * factor,
        receiver ? flight => receivingContacts(flight).some(reachable) : undefined);
      let eligible = receiver && landsInZone(trajectory) ? receivingContacts(trajectory).filter(reachable) : [];
      // A height-constrained search is a subset of the same physical search.
      // Only refine a connection that actually reaches the player's racket.
      if (preferHeight && netReceiver && ball.trajectoryMode === 'natural' && eligible.length && !eligible.some(matchesHeight)) {
        const preferred = resolve(source, ball, zone, target, ball.paceKmh * factor,
          flight => receivingContacts(flight).some(c => matchesHeight(c) && reachable(c)));
        const playable = landsInZone(preferred) ? receivingContacts(preferred).filter(reachable) : [];
        if (playable.some(matchesHeight)) { trajectory = preferred; eligible = playable; }
      }
      const comfortable = eligible.filter(matchesHeight), contacts = comfortable.length ? comfortable : eligible;
      const preference = receiver ? bounceContactPreference(trajectory, receiver.ball.family, receiver.ball.contactTiming) : null;
      const scoreContact = (contact: FlightSample) => (desired === undefined ? 0 : Math.abs(contact.time - desired))
        + bounceContactCost(contact, preference) + contactDistance(contact, receiver!) * .24 + playerContactHeightCost(contact, receiver!);
      const contact = [...contacts].sort((a, b) => scoreContact(a) - scoreContact(b))[0] ?? null;
      const score = (receiver ? contact ? scoreContact(contact) : 1000 : landsInZone(trajectory) ? 0 : 1000) + Math.abs(1 - factor) * .15;
      if (!best || score < best.score) best = { trajectory, contact, score };
      if (!receiver && score < 1) break;
    }
    return best!;
  };
  const shotDefinition = (source: Vec3, ball: OpponentBall, target: { x: number; z: number }, label: string): ShotDefinitionV1 => ({
    schemaVersion: 1, id: 'resolved-opponent-contact', label, cue: label, family: ball.family, source, target,
    paceKmh: ball.paceKmh, spin: ball.spin, opponentHand: ball.hand, stroke: ball.stroke === 'auto' ? 'forehand' : ball.stroke, surface: settings.surface,
    direction: Math.abs(target.x) < .5 ? 'Body' : target.x > 0 ? 'Near left' : 'Near right',
    depth: ball.family === 'serve' ? 'Service box' : Math.abs(target.z) > 8 ? 'Deep' : Math.abs(target.z) > 4.5 ? 'Mid' : 'Short',
    serveRhythm: ball.serveRhythm, netClearanceM: ball.netClearanceM });
  const repetition = (shot: ShotDefinitionV1, trajectory: ResolvedTrajectory, time: number, event: PlayerShotEventV2): CompiledRepetition => {
    const reachability: Reachability = { reachable: false, reason: 'outside-coverage', contact: null, playerPosition: cameraPlayerPosition(event.camera), marginM: 0 };
    return { index: repetitions.length, shot, trajectory, startTime: time, camera: event.camera,
      intervalSeconds: event.intervalSeconds ?? interval, motionRate: normalizeRhythm(event.rhythmPercent ?? rhythm) / 100,
      movementRate: normalizeRhythm(event.movementPercent ?? movement) / 100, recoveryPolicy: 'auto', reachability,
      returnLandingZone: event.landingZone, returnShot: defaultReturnShot('groundstroke'), returnStatus: 'end' };
  };
  const addFlight = (owner: ScheduledDrillFlight['owner'], phase: ScheduledDrillFlight['phase'], eventIndex: number,
    startTime: number, trajectory: ResolvedTrajectory, contact?: FlightSample | null) => {
    const flight = contact ? trimFlight(trajectory, contact) : trajectory;
    flights.push({ owner, phase, eventIndex, startTime, endTime: startTime + flight.samples.at(-1)!.time, trajectory: flight });
    endTime = Math.max(endTime, flights.at(-1)!.endTime);
  };
  const startPoint = (feed: OpeningFeed, event: PlayerShotEventV2, index: number) => {
    setIndex = Math.floor(index / workBlock);
    const ball = sampleBall(feed.ball, 'opening', index), target = sampleZone(feed.landingZone, 'opening', index);
    const sourceHeight = Math.min(contactHeight(ball.family), opponentContactCeiling({ ...ball, stroke: ball.stroke === 'auto' ? 'forehand' : ball.stroke }));
    const source = { ...feed.position, y: sourceHeight };
    // Serve reception owns its pace and viewpoint. Fit the illustrative player
    // response to that serve, never slow the serve to reach a player-shot phase.
    const serve = ball.family === 'serve';
    const opening = resolveOpponentOpening(shotDefinition(source, ball, target, 'Opening shot'), feed.position,
      repetitions.length, (shot): IncomingFit => {
        if (!serve) return fitIncoming(shot.source, ball, feed.landingZone, target, event);
        const trajectory = resolve(shot.source, ball, feed.landingZone, target, ball.paceKmh, undefined, { fixedLaunchSpeed: true });
        const contact = landsInZone(trajectory) ? [...playerFamilyContacts(trajectory, event)]
          .sort((a, b) => contactDistance(a, event) - contactDistance(b, event)
            || Math.abs(a.position.y - playerContactHeight(event)) - Math.abs(b.position.y - playerContactHeight(event)))[0] ?? null : null;
        return { trajectory, contact, score: 0 };
      });
    const fit = opening.fit;
    const contactCamera = !serve && fit.contact ? playerContactCamera(event, fit.contact.position) : event.camera;
    if (index === 0 && !selection) initialCamera = contactCamera;
    let rep: CompiledRepetition = { ...repetition(opening.shot, fit.trajectory, Math.max(3, endTime + .5), event),
      openingFeed: !serve };
    const previous = repetitions.at(-1), lead = motionEvent(rep).contactTime - motionEvent(rep).start;
    const restStart = endTime, restSeconds = index > 0 && index % workBlock === 0 ? Math.max(0, settings.restSeconds) : 0;
    const travel = index === 0 ? 0 : cameraTravelSeconds(lastCamera, contactCamera, movement / 100);
    const departure = index === 0 ? 0 : (playerEvents.at(-1)?.startTime ?? endTime) + TENNIS_CAMERA.release;
    const reset = { start: departure, end: departure + travel, from: lastCamera, to: contactCamera };
    let time = Math.max(3, endTime + restSeconds + lead + .15, departure + travel + (serve ? lead : 0));
    if (previous) {
      rep = withPreparedApproach(previous, { ...rep, startTime: time });
      const solved = solveShotInterval(previous, rep, time - previous.startTime);
      const route = recoveryTiming(motionEvent(solved.previous), motionEvent(solved.next));
      repetitions[previous.index] = { ...solved.previous, recoveryPolicy: route.kind === 'direct' ? 'direct' : 'recover' };
      time = previous.startTime + solved.gap; rep = solved.next;
    }
    if (restSeconds) restPeriods.push({ afterIndex: index - 1, startTime: restStart, endTime: restStart + restSeconds });
    rep = { ...rep, startTime: time }; repetitions.push(rep); incomingIndex = rep.index; incoming = fit;
    const previousPlayer = playerEvents.at(-1), configuration = previousPlayer?.event.cameraTransition;
    const custom = configuration && (configuration.movement && configuration.movement.destination !== 'auto'
      || Object.values(configuration.focus ?? {}).some(target => target.mode !== 'auto'));
    if (custom && previousPlayer && fit.contact) {
      const plan = planTennisCamera({ start: previousPlayer.startTime, end: time + fit.contact.time, opponentContact: time,
        from: lastCamera, to: contactCamera, playerTarget: previousPlayer.trajectory.intent.target,
        currentFamily: previousPlayer.event.ball.family, nextFamily: event.ball.family, opponentFamily: ball.family,
        movementRate: movement / 100, configuration });
      // Between points, Automatic movement keeps the existing reset before the
      // feed. Focus can still be authored without changing that movement clock.
      const authored = !configuration.movement || configuration.movement.destination === 'auto'
        ? { ...plan, strategy: 'custom' as const, legs: travel > 0 ? [reset] : [], advance: undefined,
          ready: contactCamera, feasible: true, requiredSeconds: travel, availableSeconds: time - departure }
        : plan;
      if (!authored.feasible) issues.push({ index, phase: 'opening', message: `Camera before shot ${index + 1}: this route needs more travel time. Start earlier, shorten the delay or move the intermediate position closer.` });
      else transitions.push(...authored.legs);
      cameraExchanges.push({ ...authored, outgoing: previousPlayer.trajectory, ...(!serve ? { incoming: fit.trajectory } : {}) });
      if (serve) {
        // Keep the authored between-point route, but finish it before the toss.
        // The next serve never starts while that route or its focus turn runs.
        time = Math.max(time, authored.end + lead);
        repetitions[rep.index] = { ...rep, startTime: time };
      }
    } else if (travel > 0) transitions.push(reset);
    addFlight('opponent', 'opening', index, time, fit.trajectory, fit.contact);
    lastCamera = contactCamera;
  };

  let shotPreview: ShotPreviewTrajectories | undefined;
  let opponentIdle: CompiledSession['opponentIdle'];
  if (selection) {
    // Editing a shot must not depend on an earlier/next camera being reachable.
    // Use the same seeded physics and real bounce contacts as gameplay, but start
    // at this player's configured racket anchor. Point endings match gameplay.
    const index = drill.events.findIndex(event => event.id === selection.eventId);
    const event = drill.events[index];
    if (!event) throw new Error('The selected shot no longer exists.');
    if (selection.opening) {
      startPoint(selection.initialOpening ? drill.launch : event.openingFeed ?? drill.launch, event, index);
      const trajectory = repetitions[0]!.trajectory;
      shotPreview = { opponent: trajectory };
      if (!landsInZone(trajectory)) issues.push({ index, phase: 'opening', message: 'The opening ball cannot reach its landing zone with these settings.' });
    } else {
      const continues = continuesPoint(drill.events, index);
      const ball = sampleBall(event.ball, 'player', index), target = sampleZone(event.landingZone, 'player', index);
      const playerFlight = playerArc(playerContactAnchor(event), ball, event.landingZone, target,
        continues ? event.opponentReturn.ball : undefined);
      shotPreview = { player: playerFlight };
      const playerTime = 3;
      const feed = drill.events.slice(0, index + 1).reverse().find(candidate => candidate.openingFeed)?.openingFeed ?? drill.launch;
      if (!continues) {
        // A winner keeps its complete flight and never schedules a return swing.
        opponentIdle = { ...feed.position, hand: feed.ball.hand };
        addFlight('player', 'player', index, playerTime, playerFlight);
        if (!landsInZone(playerFlight)) issues.push({ index, phase: 'player', message: 'The player ball cannot reach its landing zone with these settings.' });
      } else {
        const response = event.opponentReturn, replyBall = sampleBall(response.ball, 'response', index);
        const replyTarget = sampleZone(response.landingZone, 'response', index);
        const preference = bounceContactPreference(playerFlight, replyBall.family, replyBall.contactTiming);
        // A single-shot preview has no preceding recovery. Compare each stance
        // from the point's opening position, without adding a new opening ball.
        const previewOrigin = { ...feed.position, y: 0 };
        const automatic = replyBall.contactTiming === 'auto' && replyBall.family !== 'half-volley';
        const contacts = landsInZone(playerFlight) ? opponentContacts(playerFlight, replyBall) : [];
        const minimum = driveHeight(replyBall);
        const ranked = contacts.map(contact => {
          const shot = shotDefinition(contact.position, replyAt(replyBall, contact), replyTarget, `${event.label} — opponent return`);
          const draft = resolveOpponentStroke(null, { index: 0, shot, previewOrigin, startTime: playerTime + contact.time,
            incomingContact: incomingContact(playerFlight, contact, playerTime) }, replyBall.stroke);
          const score = automatic ? opponentContactEffort(null, draft) : bounceContactCost(contact, preference)
            + Math.abs(contact.position.y - contactHeight(replyBall.family)) * .4;
          return { contact, score, pickup: Number(contact.position.y < minimum) };
        }).sort((a, b) => a.pickup - b.pickup || a.score - b.score);
        let reply: { contact: FlightSample; trajectory: ResolvedTrajectory } | undefined;
        for (const { contact } of ranked.slice(0, 8)) {
          const fit = fitIncoming(contact.position, replyAt(replyBall, contact), response.landingZone, replyTarget);
          if (landsInZone(fit.trajectory)) { reply = { contact, trajectory: fit.trajectory }; break; }
        }
        addFlight('player', 'player', index, playerTime, playerFlight, reply?.contact);
        if (reply) {
          const time = playerTime + reply.contact.time;
          const draft = { ...repetition(shotDefinition(reply.contact.position, replyAt(replyBall, reply.contact), replyTarget, `${event.label} — opponent return`), reply.trajectory, time, event),
            previewOrigin, incomingContact: incomingContact(playerFlight, reply.contact, playerTime) };
          repetitions.push(resolveOpponentStroke(null, draft, replyBall.stroke));
          addFlight('opponent', 'response', index, time, reply.trajectory);
          shotPreview = { player: playerFlight, opponent: reply.trajectory };
        } else issues.push({ index, phase: landsInZone(playerFlight) ? 'response' : 'player', message: landsInZone(playerFlight)
          ? 'The opponent cannot return this ball with the selected shot type and contact timing. Adjust the player ball or opponent contact timing.'
          : 'The player ball cannot reach its landing zone with these settings.' });
      }
    }
  }

  const snapshot = (playableUntil?: number): CompiledSession => {
    const last = repetitions.at(-1);
    return { solverVersion: 'ball-v13-rally-zone', plannerVersion: 'gameplay-player-drills-v28', contentVersion: '2026.09.09',
      drill, settings: { ...settings, mode: 'drill', rhythmPercent: rhythm, movementPercent: movement, shotIntervalSeconds: interval, workBlockSize: workBlock },
      mode: 'drill', repetitions: [...repetitions], restPeriods: [...restPeriods], duration: Math.max(endTime, last ? recoveryTiming(motionEvent(last)).end + .15 : 3),
      motionTimingAdjusted, rhythmPercent: rhythm, cameraTimeline: { initial: initialCamera ?? DEFAULT_DRILL_CAMERA,
        transitions: [...transitions], ...(!selection ? { tennis: { exchanges: [...cameraExchanges], motionScale: cameraScale } } : {}) },
      playerEvents: [...playerEvents], scheduledFlights: [...flights], planningIssues: [...issues],
      ...(shotPreview ? { shotPreview } : {}), ...(opponentIdle ? { opponentIdle } : {}),
      ...(playableUntil === undefined ? {} : { preparation: { playableUntil, totalRepetitions: count } }),
    };
  };
  let publishedIndex = -3;
  const publish = (index: number) => {
    if (!onProgress || index - publishedIndex < 3 || index >= events.length - 1 || repetitions.length < 2 || issues.length) return;
    // Leave both the unfinished opponent recovery and the next camera exchange
    // beyond the playable boundary. Previously published motion stays immutable.
    const playableUntil = Math.min(movementRelease(motionEvent(repetitions.at(-2)!)), playerEvents.at(-1)!.startTime) - 1e-6;
    if (playableUntil > 0) { onProgress(snapshot(playableUntil)); publishedIndex = index; }
  };
  for (let index = 0; !selection && index < events.length; index++) {
    const event = events[index]!, next = events[index + 1];
    const newPoint = index === 0 || index % workBlock === 0 || !!event.openingFeed;
    if (newPoint) startPoint(event.openingFeed ?? drill.launch, event, index);
    const current: IncomingFit | null = incoming;
    if (!current?.contact) {
      const serve = newPoint && repetitions[incomingIndex]?.shot.family === 'serve';
      issues.push({ index, phase: newPoint ? 'opening' : 'player', message: serve
        ? !current || !landsInZone(current.trajectory)
          ? `Opening serve ${index + 1}: the configured speed cannot reach this landing zone with the current spin and net clearance. Adjust the serve or landing zone; its speed and your camera are kept fixed.`
          : `Opening serve ${index + 1}: this serve has no legal ${event.ball.family} return contact. Change the player shot type; the serve speed and your camera are kept fixed.`
        : `Shot ${index + 1}: the incoming ball does not reach this ${event.ball.family} at the player camera with the selected contact timing. Adjust the preceding return zone, ball settings, contact timing or camera.` });
      break;
    }
    const arrival = repetitions[incomingIndex]!, playerTime = arrival.startTime + current.contact.time;
    const fixedOpening = newPoint && arrival.shot.family === 'serve';
    const contactCamera = fixedOpening ? event.camera : playerContactCamera(event, current.contact.position);
    if (newPoint && cameraExchanges.at(-1)?.end !== playerTime) cameraExchanges.push({ ...planTennisCamera({ start: transitions.at(-1)?.end ?? 0, end: playerTime,
      opponentContact: arrival.startTime, from: contactCamera, to: contactCamera, opening: true,
      playerTarget: current.trajectory.intent.target, currentFamily: event.ball.family, nextFamily: event.ball.family,
      opponentFamily: arrival.shot.family }), incoming: current.trajectory,
      ...(fixedOpening ? { fixedCamera: contactCamera } : {}) });
    repetitions[incomingIndex] = { ...arrival, reachability: { ...arrival.reachability, reachable: true, reason: 'reachable', contact: current.contact } };
    const ball = sampleBall(event.ball, 'player', index), target = sampleZone(event.landingZone, 'player', index);
    const continues = continuesPoint(events, index);
    const response = event.opponentReturn, replyBall = sampleBall(response.ball, 'response', index);
    const replyTarget = sampleZone(response.landingZone, 'response', index);
    const previous = repetitions.at(-1)!;
    const fastest = { ...previous, motionRate: 3, movementRate: 3 };
    const approach = (flight: ResolvedTrajectory, contact: FlightSample, fast: boolean, aim: typeof replyTarget) => {
      const shot = shotDefinition(contact.position, replyAt(replyBall, contact), aim, `${event.label} — opponent return`);
      return resolveOpponentStroke(fast ? fastest : previous, { index: repetitions.length, shot,
        startTime: playerTime + contact.time, incomingContact: incomingContact(flight, contact, playerTime, replyBall.stroke),
        motionRate: fast ? 3 : normalizeRhythm(event.rhythmPercent ?? rhythm) / 100,
        movementRate: fast ? 3 : normalizeRhythm(event.movementPercent ?? movement) / 100 }, replyBall.stroke);
    };
    const canMeet = (flight: ResolvedTrajectory, contact: FlightSample, aim = replyTarget) => {
      const ceiling = approach(flight, contact, true, aim);
      return groundedOpponentShot(ceiling.shot) && minimumMotionGap(fastest, ceiling) <= ceiling.startTime - previous.startTime + 1e-8;
    };
    let playerFlight = playerArc(current.contact.position, ball, event.landingZone, target,
      continues ? replyBall : undefined, canMeet);
    playerEvents.push({ index, event, contactCamera, setIndex, startTime: playerTime, incomingIndex, trajectory: playerFlight });
    if (!landsInZone(playerFlight)) {
      addFlight('player', 'player', index, playerTime, playerFlight);
      issues.push({ index, phase: 'player', message: `Shot ${index + 1}: the player ball cannot reach its landing zone with these settings.` }); break;
    }
    // The last player action finishes the point. Its response configuration is
    // retained for reuse/reordering, but no extra opponent stroke is invented.
    if (!continues) { addFlight('player', 'player', index, playerTime, playerFlight); publish(index); continue; }
    const requested = normalizeShotInterval(event.intervalSeconds ?? interval);
    const receiver = continues ? next : undefined;
    const cameraPlan = (opponentTime: number, nextContact: FlightSample) => planTennisCamera({ start: playerTime, opponentContact: opponentTime,
      end: opponentTime + nextContact.time, from: contactCamera, to: playerContactCamera(next, nextContact.position), playerTarget: target,
      currentFamily: event.ball.family, nextFamily: next.ball.family, opponentFamily: replyBall.family,
      movementRate: normalizeRhythm(next.movementPercent ?? movement) / 100, configuration: event.cameraTransition });
    const netShot = ball.trajectoryMode === 'natural' && ['volley', 'half-volley'].includes(ball.family);
    const volley = netShot && replyBall.contactTiming === 'auto' && replyBall.trajectoryMode === 'natural'
      && receiver && ['volley', 'half-volley'].includes(receiver.ball.family)
      ? volleyAims(response.landingZone, replyTarget, current.contact.position.x) : undefined;
    const automatic = replyBall.contactTiming === 'auto' && replyBall.family !== 'half-volley';
    const lowerBound = automatic && minimumContactEffort(previous, playerTime, replyBall);
    const drive = driveHeight(replyBall);
    const fitResponse = (flight: ResolvedTrajectory, aim = replyTarget, feasibilityOnly = false, floor?: number): ResponseFit | undefined => {
      // Filter motion feasibility before reducing the physics search. A short
      // legal window near the end of a bounce must not disappear in downsampling.
      const eligible = opponentContacts(flight, replyBall).filter(contact =>
        contact.position.y >= (floor ?? drive) && canMeet(flight, contact, aim));
      const desired = requested / 2;
      const preference = bounceContactPreference(flight, replyBall.family, replyBall.contactTiming);
      const ranked = eligible.map(contact => {
        const effort = automatic ? opponentContactEffort(previous, approach(flight, contact, false, aim))
          : bounceContactCost(contact, preference) + Math.abs(contact.position.y - contactHeight(replyBall.family)) * .4;
        return { contact, score: effort + Math.abs(contact.time - desired) * .25 };
      }).sort((a, b) => a.score - b.score).map(r => r.contact);
      // Reserve the best route before spacing out the more expensive flight
      // fits. Keep the ends of the window in case the next feed needs them.
      const selected: FlightSample[] = [];
      for (const c of [automatic && ranked[0], eligible.at(-1), eligible[0], ...ranked]) {
        if (c && selected.length < 8 && selected.every(s => Math.abs(s.time - c.time) > .07)) selected.push(c);
      }
      const fitContact = (contact: FlightSample, point: typeof aim): ResponseFit | undefined => {
        const time = playerTime + contact.time;
        const stroke = replyAt(replyBall, contact);
        const draftShot = shotDefinition(contact.position, stroke, point, `${event.label} — opponent return`);
        const fit = fitIncoming(contact.position, stroke, response.landingZone, point, receiver, requested - contact.time,
          sample => cameraPlan(time, sample).feasible, !feasibilityOnly);
        if (!landsInZone(fit.trajectory) || receiver && !fit.contact) return;
        const total = contact.time + (fit.contact?.time ?? 0);
        const postureCost = Math.max(0, contactHeight(replyBall.family) - contact.position.y) ** 2 * 8;
        const rep = resolveOpponentStroke(previous, { ...repetition(draftShot, fit.trajectory, time, event),
          incomingContact: incomingContact(flight, contact, playerTime, replyBall.stroke) }, replyBall.stroke);
        // Wind and spin can turn the final launch away from the draft target.
        // Recheck the resulting stance before making this intercept immutable.
        if (minimumMotionGap(fastest, { ...rep, movementRate: 3, motionRate: 3 }) > time - previous.startTime + 1e-8) return;
        const timingCost = receiver ? Math.abs(total - requested) + fit.score * .1 : Math.abs(contact.time - desired);
        const score = automatic ? opponentContactEffort(previous, rep) + .2 * timingCost
          : timingCost + postureCost + bounceContactCost(contact, preference);
        return { contact, fit, rep, score };
      };
      let best: ResponseFit | undefined;
      for (const contact of selected) {
        // A defensive slice has a different contact radius from the drive.
        if (best && lowerBound && replyAt(replyBall, contact) === replyBall
          && lowerBound(contact.position) > best.score + 1e-7) continue;
        const option = fitContact(contact, aim);
        if (option && (!best || option.score < best.score)) best = option;
        if (feasibilityOnly && best) break;
      }
      // A shot to the edge of the volley zone can force a long retreat just
      // to give the player time to cross. Test one nearby aim for the most
      // comfortable stance. Preserve the draw unless it saves a full step.
      const preferred = ranked[0];
      const near = volley?.near;
      if (near && best && preferred && best.contact !== preferred && !feasibilityOnly && aim === replyTarget
        && automatic && receiver?.ball.trajectoryMode === 'natural') {
        const effort = opponentContactEffort(previous, approach(flight, preferred, false, near));
        if (effort + .6 < opponentContactEffort(previous, best.rep) && canMeet(flight, preferred, near)) {
          const option = fitContact(preferred, near);
          if (option && option.score + .6 < best.score) best = option;
        }
      }
      // Reserve the low ball until after checking the full link. A higher
      // intercept may be reachable yet leave the next player stranded.
      if (!best && drive && floor === undefined) return fitResponse(flight, aim, feasibilityOnly, 0);
      return best;
    };
    let best = fitResponse(playerFlight);
    // A marginal drive can trade too much travel for a few centimetres
    // of height. On a difficult pickup compare a second, higher arc
    // to the same landing, including the outgoing shot and next camera.
    const comfortable = replyBall.family === 'volley' ? 1.1 : drive ? .82 : .65;
    const longStretch = () => automatic && ball.trajectoryMode === 'natural' && best !== undefined
      && best.contact.position.y < comfortable && opponentContactEffort(previous, best.rep) > 2.48;
    if ((!best && netShot) || longStretch()) {
      // Keep the sampled landing and require a playable route all the
      // way to the next camera. Re-evaluate stance and height once the
      // player's launch has been selected.
      const refit = (aim: typeof replyTarget, search: RallySearch, floor?: number) => {
        const alternate = resolve(current.contact!.position, ball, event.landingZone, target, ball.paceKmh,
          flight => landsInZone(flight) && !!fitResponse(flight, aim, true, floor), { search });
        if (!landsInZone(alternate)) return;
        const link = fitResponse(alternate, aim, false, floor);
        if (!link || (best && link.score + .35 >= best.score)) return;
        best = link;
        playerFlight = alternate;
        playerEvents[index] = { ...playerEvents[index]!, trajectory: alternate };
      };
      // Two close volleys may leave too little time to cross for a reply
      // aimed at the far edge of its zone. Try the centre and inside lane
      // before searching the speed and spin of the player's volley.
      if (volley) {
        const { center, inside } = volley;
        if (!best) {
          for (const aim of [center, inside]) {
            if (aim.x === replyTarget.x && aim.z === replyTarget.z) continue;
            best = fitResponse(playerFlight, aim);
            if (best || inside.x === center.x) break;
          }
        }
        if (!best || longStretch()) refit(inside, 'first-playable', comfortable);
        // The higher window is a preference. Keep a low volley in play
        // if it is the only legal link to the next shot.
        if (!best) refit(inside, 'first-playable');
      } else if (longStretch()) refit(replyTarget, 'best', comfortable);
      if (!best) refit(replyTarget, 'best');
    }
    if (!best) {
      addFlight('player', 'player', index, playerTime, playerFlight);
      issues.push({ index, phase: 'response', message: `Shot ${index + 1}: the opponent cannot connect this landing, response and next player position. Adjust the return zone, shot type, pace, contact timing or next camera.${event.cameraTransition?.movement && event.cameraTransition.movement.destination !== 'auto' ? ' The custom camera route must also fit: try starting earlier, shortening delays or moving the intermediate position closer.' : ''}` }); break;
    }
    const gap = best.rep.startTime - previous.startTime, solved = solveShotInterval(previous, best.rep, gap);
    if (solved.gap > gap + 1e-7) {
      addFlight('player', 'player', index, playerTime, playerFlight);
      issues.push({ index, phase: 'response', message: `Shot ${index + 1}: the opponent needs more travel or preparation time for this return.` }); break;
    }
    const route = recoveryTiming(motionEvent(solved.previous), motionEvent(solved.next));
    repetitions[previous.index] = { ...solved.previous, recoveryPolicy: route.kind === 'direct' ? 'direct' : 'recover' };
    repetitions.push({ ...solved.next, startTime: best.rep.startTime });
    const actual = best.contact.time + (best.fit.contact?.time ?? best.fit.trajectory.samples.at(-1)!.time);
    playerEvents[index] = { ...playerEvents[index]!, responseIndex: best.rep.index, opponentContactPhase: bounceContactPhase(best.contact),
      ...(continues ? { timing: { requested, actual, limited: Math.abs(actual - requested) > 1 / 240 } } : {}) };
    addFlight('player', 'player', index, playerTime, playerFlight, best.contact);
    addFlight('opponent', 'response', index, best.rep.startTime, best.fit.trajectory, best.fit.contact);
    if (receiver && best.fit.contact) {
      const plan = cameraPlan(best.rep.startTime, best.fit.contact);
      transitions.push(...plan.legs);
      cameraExchanges.push({ ...plan, outgoing: playerFlight, incoming: best.fit.trajectory });
    }
    incoming = best.fit; incomingIndex = best.rep.index;
    lastCamera = receiver && best.fit.contact ? playerContactCamera(receiver, best.fit.contact.position) : contactCamera;
    if (solved.previous.motionRate !== previous.motionRate || solved.next.motionRate !== best.rep.motionRate || Math.abs(actual - requested) > .01) motionTimingAdjusted = true;
    publish(index);
  }
  return snapshot();
}
