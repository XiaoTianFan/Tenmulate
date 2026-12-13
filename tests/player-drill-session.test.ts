import { describe, expect, it } from 'vitest';
import { PLAYER_DRILLS } from '../src/content/playerDrills';
import { compileSession, type SessionSettings } from '../src/engine/session/compileSession';
import { sessionFlights } from '../src/engine/session/sessionFlights';
import { createSeededRandom } from '../src/engine/random/seeded';
import { sampleLandingZone } from '../src/engine/trajectory/landingZone';
import { horizontalDistance, receivingBase } from '../src/engine/session/opponentRecovery';
import { cameraEase, sampleCameraTimeline } from '../src/engine/session/cameraTimeline';
import { motionEvent, minimumMotionGap } from '../src/engine/session/opponentTimeline';
import { PLAYER_CONTACT_RADIUS_M, contactDistance, landsInZone, playerContactAnchor, rotateCourtFlight } from '../src/engine/session/courtFlight';
import { legalReturnContacts } from '../src/engine/session/playerCoverage';
import { sessionCues } from '../src/engine/audio/sessionCues';
import { bounceContactPhase } from '../src/engine/session/bounceContact';
import { receivingZone } from '../src/content/playerShots';
import type { ContactTiming } from '../src/content/types';
import { groundedOpponentShot } from '../src/engine/session/opponentContact';

const settings: SessionSettings = { repetitions: 4, mode: 'drill', launchSpeedKmh: 78, surface: 'hard', seed: 'player-drill-check',
  variationPercent: 0, timingVariationPercent: 0, spin: 'preset', opponentHand: 'right', workBlockSize: 50,
  restSeconds: 0, serveRhythm: 'normal' };
describe('player-owned drill clock and physical handoffs', () => {
  it.each((['rise', 'apex', 'descent'] as ContactTiming[]).flatMap(player =>
    (['rise', 'apex', 'descent'] as ContactTiming[]).map(opponent => [player, opponent] as const)))
  ('honors player %s and supported opponent %s contacts independently', (player, opponent) => {
    const original = PLAYER_DRILLS[0]!;
    const events = original.events.map(event => ({ ...event, ball: { ...event.ball, contactTiming: player },
      opponentReturn: { ...event.opponentReturn, ball: { ...event.opponentReturn.ball, contactTiming: opponent } } }));
    const drill = { ...original,
      launch: { ...original.launch, landingZone: receivingZone(events[0]!.camera, 'groundstroke', events[0]!.ball) },
      events: events.map((event, index) => {
        const next = events[(index + 1) % events.length]!;
        return { ...event, opponentReturn: { ...event.opponentReturn, landingZone: receivingZone(next.camera, next.ball.family, next.ball, {
          x: (event.landingZone.minX + event.landingZone.maxX) / 2, z: (event.landingZone.minZ + event.landingZone.maxZ) / 2 + 3,
        }) } };
      }) };
    const session = compileSession(drill, { ...settings, repetitions: 3 });
    expect(session.planningIssues).toEqual([]);
    expect(session.playerEvents).toHaveLength(3);
    for (const event of session.playerEvents!) {
      expect(bounceContactPhase(session.repetitions[event.incomingIndex]!.reachability.contact!)).toBe(player);
      if (event.responseIndex !== undefined) {
        const response = session.repetitions[event.responseIndex]!;
        expect(opponent === 'apex' ? ['apex', 'descent'] : [opponent]).toContain(event.opponentContactPhase);
        expect(groundedOpponentShot(response.shot)).toBe(true);
        if (event.opponentContactPhase !== opponent) expect(response.incomingContact!.contactTime).toBeGreaterThan(response.incomingContact!.apexTime!);
      }
    }
  });
  it.each([
    ['net-overhead', '52614', 0],
    ['tactical-approach-close', '55725', 1],
    // A flight within 18 cm of this deep aim can still cross the zone edge.
    ['tactical-approach-close', '60483', 0],
    ['serve-volley', '54627', 2],
  ] as const)('connects the next volley inside both authored zones in %s (seed %s)', (id, seed, index) => {
    const drill = PLAYER_DRILLS.find(d => d.id === id)!;
    const session = compileSession(drill, { ...settings, seed, repetitions: drill.events.length });
    expect(session.planningIssues).toEqual([]);
    expect(session.playerEvents).toHaveLength(drill.events.length);
    const play = session.playerEvents![index]!;
    const response = session.repetitions[play.responseIndex!]!;
    const zone = drill.events[index]!.opponentReturn.landingZone;
    expect(play.trajectory.intent.landingZone).toEqual(drill.events[index]!.landingZone);
    expect(landsInZone(play.trajectory)).toBe(true);
    expect(landsInZone(response.trajectory)).toBe(true);
    expect(groundedOpponentShot(response.shot)).toBe(true);
    expect(response.incomingContact!.releaseTime).toBe(play.startTime);
    expect(response.incomingContact!.contactTime).toBeCloseTo(response.startTime, 6);
    const contacts = legalReturnContacts(play.trajectory, 'opponent');
    const mirrored = legalReturnContacts(rotateCourtFlight(play.trajectory));
    expect(contacts.map(s => s.time)).toEqual(mirrored.map(s => s.time));
    const hit = contacts.find(s => Math.abs(play.startTime + s.time - response.startTime) < 1e-7);
    expect(hit?.position).toEqual(response.shot.source);
    expect(response.trajectory.intent.landingZone).toEqual(zone);
    expect(response.shot.target.x).toBeGreaterThanOrEqual(zone.minX);
    expect(response.shot.target.x).toBeLessThanOrEqual(zone.maxX);
    expect(response.shot.target.z).toBeGreaterThanOrEqual(zone.minZ);
    expect(response.shot.target.z).toBeLessThanOrEqual(zone.maxZ);
    expect(response.reachability.contact!.bounced).toBe(false);
  });
  it.each(['auto', 'descent'] as const)('limits placement changes for a close net reply with %s timing', timing => {
    const original = PLAYER_DRILLS.find(d => d.id === 'net-half-volley')!;
    const events = original.events.map((event, i) => i !== 1 ? event : { ...event, opponentReturn: {
      ...event.opponentReturn, ball: { ...event.opponentReturn.ball, contactTiming: timing },
    } });
    const seed = '18427', session = compileSession({ ...original, events }, { ...settings, seed, repetitions: events.length });
    expect(session.planningIssues).toEqual([]);
    const exchange = session.playerEvents![1]!;
    const before = motionEvent(session.repetitions[exchange.incomingIndex]!);
    const reply = session.repetitions[exchange.responseIndex!]!;
    const zone = events[1]!.opponentReturn.landingZone;
    const drawn = sampleLandingZone(zone, createSeededRandom(`${seed}:player-drill:response:1:landing`));
    expect(landsInZone(reply.trajectory)).toBe(true);
    expect(reply.reachability.contact!.bounced).toBe(false);
    if (timing === 'auto') {
      const base = receivingBase(before, exchange.startTime).center;
      expect(horizontalDistance(motionEvent(reply).root, base)).toBeLessThan(.6);
      expect(Math.hypot(reply.shot.target.x - drawn.x, reply.shot.target.z - drawn.z)).toBeLessThanOrEqual(.35 + 1e-8);
    } else {
      expect(reply.incomingContact!.phase).toBe(timing);
      expect(reply.shot.target).toEqual(drawn);
    }
  });

  it('connects the default player pattern with continuous contacts and one opening', () => {
    const drill = PLAYER_DRILLS[0]!, session = compileSession(drill, settings);
    expect(session.planningIssues).toEqual([]);
    expect(session.playerEvents).toHaveLength(4);
    expect(session.scheduledFlights!.filter(f => f.phase === 'opening')).toHaveLength(1);
    for (const event of session.playerEvents!) {
      const incoming = session.repetitions[event.incomingIndex]!;
      const contact = incoming.reachability.contact!;
      expect(bounceContactPhase(contact)).toBe('descent');
      expect(contactDistance(contact, event.event)).toBeLessThanOrEqual(PLAYER_CONTACT_RADIUS_M);
      expect(event.trajectory.intent.source).toEqual(contact.position);
      expect(event.startTime).toBeCloseTo(incoming.startTime + contact.time, 8);
      if (event.responseIndex === undefined) continue;
      const response = session.repetitions[event.responseIndex]!;
      expect(event.event.opponentReturn.ball.contactTiming).toBe('auto');
      expect(response.shot.source.y).toBeGreaterThanOrEqual(.65);
      const playerFlight = session.scheduledFlights!.find(f => f.owner === 'player' && f.eventIndex === event.index)!;
      expect(playerFlight.trajectory.samples.at(-1)!.position).toEqual(response.shot.source);
      expect(playerFlight.endTime).toBeCloseTo(response.startTime, 8);
      const phase = bounceContactPhase(playerFlight.trajectory.samples.at(-1)!);
      expect(event.opponentContactPhase).toBe(phase);
      expect(response.incomingContact).toMatchObject({ releaseTime: event.startTime, contactTime: response.startTime, phase });
      if (phase === 'descent') expect(response.incomingContact!.apexTime).toBeLessThan(response.startTime);
      if (phase === 'rise') expect(response.incomingContact!.apexTime).toBeGreaterThan(response.startTime);
    }
    for (let i = 1; i < session.repetitions.length; i++) {
      const a = session.repetitions[i - 1]!, b = session.repetitions[i]!;
      expect(minimumMotionGap(a, b)).toBeLessThanOrEqual(b.startTime - a.startTime + 1e-6);
      expect(motionEvent(b).start).toBeGreaterThanOrEqual(motionEvent(a).end - 1e-6);
    }
    for (const flight of session.scheduledFlights!) expect(sessionFlights(session, flight.startTime + .01)).toHaveLength(1);
    expect(sessionCues(session).filter(c => c.kind === 'contact')).toHaveLength(session.scheduledFlights!.length);
  });
  it.each(PLAYER_DRILLS.map(drill => [drill.id, drill] as const))('compiles the complete shipped player drill %s', (_id, drill) => {
    const session = compileSession(drill, { ...settings, repetitions: drill.events.length });
    expect(session.planningIssues).toEqual([]);
    expect(session.playerEvents).toHaveLength(drill.events.length);
    expect(session.repetitions.every(rep => groundedOpponentShot(rep.shot))).toBe(true);
    const last = session.playerEvents!.at(-1)!, winner = session.scheduledFlights!.at(-1)!;
    expect(last.responseIndex).toBeUndefined();
    expect(winner).toMatchObject({ phase: 'player', eventIndex: last.index, startTime: last.startTime });
    expect(winner.trajectory.samples).toEqual(last.trajectory.samples);
    expect(session.duration).toBeGreaterThanOrEqual(winner.endTime);
    expect(session.repetitions.every(rep => rep.startTime < last.startTime)).toBe(true);
    expect(sessionCues(session).filter(cue => cue.kind === 'contact' && cue.time > last.startTime)).toEqual([]);
  });
  it.each(PLAYER_DRILLS.map(drill => [drill.id, drill] as const))('runs two sets with the application seed for %s', (_id, drill) => {
    const session = compileSession(drill, { ...settings, seed: '18427', repetitions: drill.defaultRepetitions,
      workBlockSize: drill.events.length, restSeconds: 20 });
    expect(session.planningIssues).toEqual([]);
    expect(session.playerEvents).toHaveLength(drill.defaultRepetitions);
    expect(session.restPeriods).toHaveLength(1);
    expect(session.playerEvents!.map(event => event.setIndex)).toEqual(Array.from({ length: drill.defaultRepetitions }, (_, index) => Math.floor(index / drill.events.length)));
    for (let i = 1; i < session.cameraTimeline.transitions.length; i++) expect(session.cameraTimeline.transitions[i]!.start)
      .toBeGreaterThanOrEqual(session.cameraTimeline.transitions[i - 1]!.end - 1e-7);
    expect(session.scheduledFlights!.filter(f => f.phase === 'opening').length).toBeGreaterThanOrEqual(2);
    for (const event of session.playerEvents!.filter(event => event.responseIndex === undefined)) {
      const winner = session.scheduledFlights!.find(flight => flight.phase === 'player' && flight.eventIndex === event.index)!;
      expect(winner.trajectory.samples).toEqual(event.trajectory.samples);
      expect(session.repetitions.filter(rep => rep.startTime >= winner.startTime && rep.startTime < winner.endTime)).toEqual([]);
      const next = session.scheduledFlights!.find(flight => flight.startTime >= winner.endTime);
      if (next) {
        expect(next.phase).toBe('opening');
        const rep = session.repetitions.find(rep => rep.startTime === next.startTime)!;
        expect(motionEvent(rep).start).toBeGreaterThan(winner.endTime);
      }
    }
    for (let i = 1; i < session.scheduledFlights!.length; i++) expect(session.scheduledFlights![i]!.startTime)
      .toBeGreaterThanOrEqual(session.scheduledFlights![i - 1]!.endTime - 1e-7);
  }, 15000);
  it('is deterministic and preserves authored camera views with smooth movement', () => {
    const session = compileSession(PLAYER_DRILLS[0]!, settings);
    expect(compileSession(PLAYER_DRILLS[0]!, settings)).toEqual(session);
    for (const stage of session.cameraTimeline.transitions) {
      expect(sampleCameraTimeline(session.cameraTimeline, stage.start).lateral).toBeCloseTo(stage.from.lateral, 7);
      expect(sampleCameraTimeline(session.cameraTimeline, stage.end).lateral).toBeCloseTo(stage.to.lateral, 7);
    }
    expect(cameraEase(.1)).toBeLessThan(.1);
    for (const event of session.playerEvents!) {
      const pose = sampleCameraTimeline(session.cameraTimeline, event.startTime);
      expect(pose).toEqual(event.contactCamera);
      expect(pose).toMatchObject({ yaw: event.event.camera.yaw, pitch: event.event.camera.pitch, eyeHeight: event.event.camera.eyeHeight });
      const anchor = playerContactAnchor({ ...event.event, camera: pose });
      expect(anchor.x).toBeCloseTo(event.trajectory.intent.source.x, 8);
      expect(anchor.z).toBeCloseTo(event.trajectory.intent.source.z, 8);
    }
  });
  it('reports a camera/contact mismatch instead of creating a ball at an unrelated position', () => {
    const drill = PLAYER_DRILLS[0]!, event = drill.events[0]!;
    const session = compileSession({ ...drill, events: [{ ...event, camera: { ...event.camera, lateral: 7 } }] }, { ...settings, repetitions: 1 });
    expect(session.planningIssues?.[0]).toMatchObject({ phase: 'opening', index: 0 });
    expect(session.playerEvents).toHaveLength(0);
    expect(session.scheduledFlights).toHaveLength(1);
  });
  it('reduces camera movement without changing physical contacts, flights or timing', () => {
    const full = compileSession(PLAYER_DRILLS[0]!, { ...settings, repetitions: 2 });
    const reduced = compileSession(PLAYER_DRILLS[0]!, { ...settings, repetitions: 2, cameraMotionScale: 0 });
    expect(reduced.scheduledFlights).toEqual(full.scheduledFlights);
    expect(reduced.playerEvents).toEqual(full.playerEvents);
    for (let time = 0; time <= reduced.duration; time += .05)
      expect(sampleCameraTimeline(reduced.cameraTimeline, time, { x: 3, y: 0, z: 12 })).toEqual(reduced.cameraTimeline.initial);
  });
});
