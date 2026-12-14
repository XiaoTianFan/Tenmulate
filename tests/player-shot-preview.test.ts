import { describe, expect, it } from 'vitest';
import { PLAYER_DRILLS } from '../src/content/playerDrills';
import { defaultDrillSettings } from '../src/app/defaults';
import { compilePlayerDrill } from '../src/engine/session/compilePlayerDrill';
import { reachableDistance } from '../src/engine/session/courtTravel';
import { horizontalDistance, RECEIVE_REACTION_SECONDS } from '../src/engine/session/opponentRecovery';
import { motionEvent, sampleOpponentTimeline } from '../src/engine/session/opponentTimeline';
import { landsInZone, playerContactAnchor } from '../src/engine/session/courtFlight';
import { playerDrillForHand } from '../src/content/playerHandedness';
import type { DrillDefinitionV2 } from '../src/content/types';
import { sessionBounceMarker } from '../src/engine/session/sessionFlights';
import { sessionCues } from '../src/engine/audio/sessionCues';

const original = PLAYER_DRILLS.find(drill => drill.id === 'tactical-pattern')!;
function preview(drill = original, index = 0, surface: 'hard' | 'clay' = 'hard', opening = false) {
  return compilePlayerDrill(drill, { ...defaultDrillSettings(drill), surface, repetitions: drill.events.length, restSeconds: 0 },
    { eventId: drill.events[index]!.id, opening });
}
it('reveals each mark at the first bounce, fades it on the simulation clock and rewinds cleanly', () => {
  const session = preview();
  expect(session.scheduledFlights!.map(f => f.owner)).toEqual(['player', 'opponent']);
  for (const flight of session.scheduledFlights!) {
    const bounce = flight.trajectory.events.find(event => event.type === 'bounce')!;
    const at = (time: number) => sessionBounceMarker(session, time, undefined, flight.owner);
    const impact = flight.startTime + bounce.time;
    expect(at(flight.startTime)).toBeNull();
    expect(at(impact - .001)).toBeNull();
    expect(at(impact)).toMatchObject({ point: bounce.position, opacity: 1 });
    expect(at(impact + .5)?.opacity).toBeCloseTo(.5);
    expect(at(impact + .6)).toBeNull();
    expect(at(impact - .1)).toBeNull();
    const cut = (endTime: number) => sessionBounceMarker({ ...session, scheduledFlights: [{ ...flight, endTime }] },
      impact + .1, undefined, flight.owner);
    expect(cut(impact - .01)).toBeNull();
    expect(cut(impact + .01)?.point).toEqual(bounce.position);
  }
});

const edit = () => structuredClone(original) as { -readonly [K in keyof DrillDefinitionV2]: DrillDefinitionV2[K] } & { events: Array<DrillDefinitionV2['events'][number]> };

describe('selected shot physics independent of sequence validation', () => {
  it('updates the current response zone, actual bounce and flight together even if the next camera is unreachable', () => {
    const before = preview(), drill = edit(), event = drill.events[0]!;
    drill.events[0] = { ...event, opponentReturn: { ...event.opponentReturn, landingZone: { minX: 1.5, maxX: 3.5, minZ: -10.5, maxZ: -8.5 } } };
    const after = preview(drill), paths = after.shotPreview!;
    expect(after.planningIssues).toEqual([]);
    expect(paths.opponent!.intent.landingZone).toEqual(drill.events[0]!.opponentReturn.landingZone);
    expect(paths.opponent!.intent.target).not.toEqual(before.shotPreview!.opponent!.intent.target);
    expect(landsInZone(paths.opponent!)).toBe(true);
    expect(paths.player).toEqual(before.shotPreview!.player);
    const full = compilePlayerDrill(drill, { ...defaultDrillSettings(drill), repetitions: drill.events.length });
    expect(full.planningIssues!.length).toBeGreaterThan(0);
    expect(full.shotPreview).toBeUndefined();
  });

  it('shows the same short adjustment used to select a reply from an off-centre feed', () => {
    const drill = PLAYER_DRILLS.find(d => d.id === 'serve-volley')!;
    const event = motionEvent(preview(drill).repetitions[0]!);
    const from = sampleOpponentTimeline([event], event.incomingContact!.releaseTime)!.root;
    expect(from.x).toBeCloseTo(drill.launch.position.x, 8);
    expect(from.z).toBeCloseTo(drill.launch.position.z, 8);
    expect(horizontalDistance(from, event.root)).toBeLessThan(.25);
    expect(event.home).toBeUndefined();
  });

  it('moves an unreachable editor start just far enough along the line to the chosen stance', () => {
    const drill = PLAYER_DRILLS.find(d => d.id === 'serve-volley')!;
    const event = motionEvent(preview(drill, 1).repetitions[0]!);
    const from = sampleOpponentTimeline([event], 0)!.root;
    const home = { ...drill.launch.position, y: 0 };
    const distance = horizontalDistance(home, event.root);
    const available = event.start - event.incomingContact!.releaseTime - RECEIVE_REACTION_SECONDS;
    const reach = reachableDistance(available, event.movementRate!);
    expect(distance).toBeGreaterThan(reach);
    expect(horizontalDistance(from, event.root)).toBeCloseTo(reach, 7);
    expect(horizontalDistance(home, from)).toBeCloseTo(distance - reach, 7);
    expect(sampleOpponentTimeline([event], event.contactTime)!.root).toEqual(event.root);
  });

  it('recomputes the opponent contact from the edited player flight and preserves the handoff', () => {
    const before = preview(), drill = edit(), event = drill.events[0]!;
    drill.events[0] = { ...event, landingZone: { minX: -1, maxX: 1, minZ: 7, maxZ: 9 } };
    const after = preview(drill), paths = after.shotPreview!;
    expect(after.planningIssues).toEqual([]);
    expect(landsInZone(paths.player!)).toBe(true);
    expect(landsInZone(paths.opponent!)).toBe(true);
    expect(paths.opponent!.intent.source).not.toEqual(before.shotPreview!.opponent!.intent.source);
    const [player, response] = after.scheduledFlights!;
    expect(player!.trajectory.samples.at(-1)!.position).toEqual(response!.trajectory.intent.source);
    expect(player!.endTime).toBe(response!.startTime);
  });

  it('responds to both ball settings, camera position and surface without resampling the target', () => {
    const before = preview(), drill = edit(), event = drill.events[0]!;
    drill.events[0] = { ...event, ball: { ...event.ball, spin: 'flat', spinRateRpm: 400, paceKmh: 80 },
      opponentReturn: { ...event.opponentReturn, ball: { ...event.opponentReturn.ball, spin: 'topspin', spinRateRpm: 1800, paceKmh: 85 } },
      camera: { ...event.camera, lateral: event.camera.lateral + .4 } };
    const after = preview(drill), paths = after.shotPreview!;
    expect(after.planningIssues).toEqual([]);
    expect(paths.player!.intent.source).toEqual(playerContactAnchor(drill.events[0]!));
    expect(paths.player!.intent.target).toEqual(before.shotPreview!.player!.intent.target);
    expect(paths.player!.intent.spin).toBe('flat');
    expect(paths.opponent!.intent.spin).toBe('topspin');
    expect(paths.opponent!.samples).not.toEqual(before.shotPreview!.opponent!.samples);
    const clay = preview(drill, 0, 'clay').shotPreview!;
    expect(clay.player!.intent.surface).toBe('clay');
    expect(clay.player!.samples).not.toEqual(paths.player!.samples);
  });

  it('previews a final winner despite an unreachable opening and unusable return settings', () => {
    const drill = edit();
    drill.launch = { ...drill.launch, landingZone: { minX: 1, maxX: 3, minZ: -3, maxZ: -1 } };
    const last = drill.events.at(-1)!;
    drill.events[drill.events.length - 1] = { ...last, opponentReturn: { ...last.opponentReturn,
      ball: { ...last.opponentReturn.ball, family: 'overhead', trajectoryMode: 'exact', paceKmh: 20 } } };
    const result = preview(drill, drill.events.length - 1);
    expect(result.planningIssues).toEqual([]);
    expect(result.shotPreview!.player).toBeDefined();
    expect(result.shotPreview!.opponent).toBeUndefined();
    expect(result.scheduledFlights!.map(flight => flight.phase)).toEqual(['player']);
    expect(result.repetitions).toEqual([]);
    expect(sessionCues(result).filter(cue => cue.kind === 'contact')).toEqual([{ time: 3, kind: 'contact' }]);
  });

  it.each(PLAYER_DRILLS.map(drill => [drill.id, drill] as const))('lets the isolated final ball finish without a return in %s', (_id, drill) => {
    const result = preview(drill, drill.events.length - 1), player = result.shotPreview!.player!;
    expect(result.planningIssues).toEqual([]);
    expect(landsInZone(player)).toBe(true);
    expect(result.repetitions).toEqual([]);
    expect(result.shotPreview!.opponent).toBeUndefined();
    expect(result.opponentIdle).toBeDefined();
    expect(result.scheduledFlights).toHaveLength(1);
    expect(result.scheduledFlights![0]!.trajectory.samples).toEqual(player.samples);
    expect(result.duration).toBe(3 + player.samples.at(-1)!.time);
  });

  it('ends a one-shot drill, a work block and the shot before a new opening', () => {
    const drill = edit();
    expect(preview({ ...drill, events: [drill.events[0]!] }).repetitions).toEqual([]);
    const block = compilePlayerDrill(drill, { ...defaultDrillSettings(drill), workBlockSize: 1 },
      { eventId: drill.events[0]!.id, opening: false });
    expect(block.repetitions).toEqual([]);
    drill.events[1] = { ...drill.events[1]!, openingFeed: { ...drill.launch, position: { x: 2, z: 12 },
      ball: { ...drill.launch.ball, hand: 'left' } } };
    expect(preview(drill).repetitions).toEqual([]);
    expect(preview(drill, drill.events.length - 1).opponentIdle).toEqual({ x: 2, z: 12, hand: 'left' });
  });

  it('refreshes an opening independently and mirrors target quantiles deterministically', () => {
    const drill = edit();
    drill.launch = { ...drill.launch, landingZone: { minX: 1, maxX: 3, minZ: -9, maxZ: -7 } };
    const opening = preview(drill, 0, 'hard', true);
    expect(opening.shotPreview!.opponent!.intent.landingZone).toEqual(drill.launch.landingZone);
    expect(landsInZone(opening.shotPreview!.opponent!)).toBe(true);
    const right = preview().shotPreview!, left = preview(playerDrillForHand(original, 'left')).shotPreview!;
    expect(left.player!.intent.target.x).toBeCloseTo(-right.player!.intent.target.x, 8);
    expect(left.opponent!.intent.target.x).toBeCloseTo(-right.opponent!.intent.target.x, 8);
    expect(left.opponent!.intent.opponentHand).toBe(right.opponent!.intent.opponentHand);
    expect(preview().shotPreview).toEqual(right);
  });

  it('automatically connects the formerly unreturnable slice using a real bounce contact', () => {
    const drill = edit(), event = drill.events[0]!;
    drill.events[0] = { ...event, ball: { ...event.ball, spin: 'slice', spinRateRpm: 1800, paceKmh: 95 } };
    const result = preview(drill);
    expect(result.planningIssues).toEqual([]);
    expect(result.shotPreview!.player!.intent.spin).toBe('slice');
    expect(landsInZone(result.shotPreview!.opponent!)).toBe(true);
    expect(result.scheduledFlights![0]!.trajectory.samples.at(-1)!.position).toEqual(result.shotPreview!.opponent!.intent.source);
    expect(result.scheduledFlights!.map(flight => flight.owner)).toEqual(['player', 'opponent']);
  });
});
