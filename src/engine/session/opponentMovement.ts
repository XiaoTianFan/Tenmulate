import library from '../../content/opponent-motion.json';
import type { Vec3 } from '../../domain/vector';
import type { MotionEvent, MotionId, MotionSample } from './opponentTimeline';
import { ease, mix, point, yawMix, footwork, readyAnchor, readySupport, travelCurve } from './opponentFootwork';
export { travelCurve } from './opponentFootwork';
import { contactOffset, sampleShotStance } from './opponentStance';
import { MAX_OPPONENT_SPEED, MAX_TRAVEL_ACCELERATION } from './courtTravel';
import { horizontalDistance, SPLIT_SECONDS, type TravelLeg, type MovementStage, type RecoveryPlan } from './opponentRecovery';
export { MAX_OPPONENT_SPEED, MAX_TRAVEL_ACCELERATION } from './courtTravel';
export * from './opponentRecovery';

const clamp = (x:number) => Math.max(0,Math.min(1,x));
const entrySpec = (event?: MotionEvent) => event?.entryTime ? (library.clips[event.clip] as {preparedEntry?:{time:number;blendSeconds:number}}).preparedEntry : undefined;
export function travelDuration(from:Vec3,to:Vec3,pace=MAX_OPPONENT_SPEED,acceleration=MAX_TRAVEL_ACCELERATION):number {
  const d=horizontalDistance(from,to);
  return d<.015?0:Math.max(.3,d/(.7*pace),Math.sqrt(Math.PI*d/(1.4*.26*acceleration)));
}
function rest(root:Vec3,yaw:number,hand:'left'|'right',stage:MovementStage,time=0,split=false):MotionSample {
  const airborne = clamp((time / SPLIT_SECONDS - .22) / .52);
  const lift = .064 * Math.sin(Math.PI * airborne);
  return {root,yaw,hand,event:null,verticalCorrection:0,toss:null,movement:{stage,speed:0,distance:0,phase:0,heading:yaw},
    steps: split ? readySupport(root, yaw, hand, lift) : undefined,
    layers:[{clip:split?'split-step':'ready',time:split?clamp(time/SPLIT_SECONDS)*library.clips['split-step'].duration:0,weight:1}]};
}

function arrivalRest(leg:TravelLeg,hand:'left'|'right'):MotionSample {
  const event=leg.arrival?.incomingContact ? undefined : leg.arrival;
  return event?{...rest(leg.to,leg.toYaw,hand,'approach'),verticalCorrection:contactOffset(event, event.entryTime!),
    layers:[{clip:event.clip,time:event.entryTime!,weight:1}],stance:sampleShotStance(event,event.entryTime!)}:rest(leg.to,leg.toYaw,hand,'ready');
}

/** A pure distance clock makes cadence follow travel speed and survives seeks.
 * Plant positions are derived from route distance, never previous frame state. */
export function sampleTravel(leg:TravelLeg,time:number,hand:'left'|'right'):MotionSample {
  const d=horizontalDistance(leg.from,leg.to),duration=leg.end-leg.start;
  if(duration<=0)return arrivalRest(leg,hand);
  if(d<.015 && !leg.departure && !leg.arrival?.incomingContact){
    const progress=ease((time-leg.start)/duration),sample=rest(point(leg.from,leg.to,progress),yawMix(leg.fromYaw,leg.toYaw,progress),hand,leg.stage);
    // A route can become a turn in place after scheduling. Still finish its
    // reserved preparation instead of snapping from ready at the boundary.
    const event=leg.arrival?.incomingContact ? undefined : leg.arrival;
    const localTime=event?Math.max(0,event.entryTime!-(leg.end-time)*event.rate):0;
    return event?{...sample,verticalCorrection:contactOffset(event,localTime)*progress,stance:sampleShotStance(event,localTime,progress),layers:[
      {clip:'ready',time:0,weight:1-progress},{clip:event.clip,time:localTime,weight:progress}]}:sample;
  }
  const base = leg.clip ? authoredMotion(leg, leg.clip, time, hand) : footwork(leg, time, hand);
  const arrival = leg.arrival;
  const sample: MotionSample = { ...base, hand, event: null, verticalCorrection: 0, toss: null };
  if (!arrival || arrival.incomingContact) return sample;
  // Standalone feeds use the authored entry clock. Linked returns instead
  // prepare from the live net crossing, even during the wait before a leg.
  const remaining = Math.max(0, leg.end - time);
  const weight = ease(1 - remaining * arrival.rate / (entrySpec(arrival)?.blendSeconds ?? .48));
  const localTime = Math.max(0, arrival.entryTime! - remaining * arrival.rate);
  return {
    ...sample, verticalCorrection: contactOffset(arrival, localTime) * weight,
    stance: sampleShotStance(arrival, localTime, weight),
    layers: [...base.layers.map(l => ({ ...l, weight: l.weight * (1 - weight) })),
      { clip: arrival.clip, time: localTime, weight }],
    travelLean: (sample.travelLean ?? 0) * (1 - weight), lookYaw: (sample.lookYaw ?? 0) * (1 - weight),
    footTargetWeight: 1 - weight,
  };
}

/** The movement library can also be played explicitly, independently of
 * the tennis planner. Mirror the limb names, never the selected route. */
function authoredMotion(leg: TravelLeg, clip: MotionId, time: number, hand: 'left' | 'right') {
  const d = horizontalDistance(leg.from, leg.to), duration = leg.end - leg.start;
  const curve = travelCurve((time - leg.start) / duration);
  const root = point(leg.from, leg.to, curve.progress), yaw = yawMix(leg.fromYaw, leg.toYaw, curve.progress);
  const blend = ease((time - leg.start) / .22) * ease((leg.end - time) / .22);
  const crossing = clip.startsWith('cross-');
  const leading = (leg.to.x - leg.from.x) * (hand === 'left' ? -1 : 1) > 0 ? 'right' : 'left';
  const behind = clip.includes('-back-');
  const action = crossing ? ('cross-' + (behind ? 'back-' : 'front-') + leading) as MotionId : clip;
  const spec = library.clips[action] as { duration: number; locomotion?: { cycleDistance?: number } };
  const phase = d * curve.progress / (spec.locomotion?.cycleDistance ?? .72);
  const local = crossing || action.startsWith('slide-') ? curve.progress : phase % 1;
  const heading = Math.atan2(leg.to.x - leg.from.x, leg.to.z - leg.from.z);
  const foot = (side: 'left' | 'right') => {
    const swing = side === leading ? clamp((curve.progress - .48) / .52) : clamp(curve.progress / .48);
    const start = readyAnchor(leg.from, yaw, hand, side), end = readyAnchor(leg.to, yaw, hand, side);
    const lift = Math.sin(Math.PI * swing);
    return { x: mix(start.x, end.x, ease(swing)), y: start.y + .08 * lift, z: start.z + (behind ? .24 : -.24) * lift };
  };
  return {
    root, yaw,
    layers: [{clip: 'ready' as const, time: 0, weight: 1 - blend}, {clip: action, time: local * spec.duration, weight: blend}],
    movement: {stage: leg.stage, speed: curve.velocity * d / duration, distance: d * curve.progress, phase, heading, gait: 'authored' as const},
    ...(crossing ? { footTargets: { left: foot('left'), right: foot('right') } } : {}),
  };
}

/** A player already charging the net or making an urgent retreat can
 * unweight on the receiver's strike without giving up forward momentum. */
function runningSplit(sample: MotionSample, phase: number): MotionSample {
  if (!sample.steps || !sample.movement) return sample;
  const weight = .55 * Math.sin(Math.PI * phase) ** 2;
  const hop = .043 * Math.sin(Math.PI * clamp((phase - .21) / .55)) ** 2;
  const raised = (side: 'left' | 'right') => {
    const foot = sample.steps![side];
    return { ...foot, point: { ...foot.point, y: foot.point.y + hop } };
  };
  const left = raised('left'), right = raised('right');
  return {
    ...sample, movement: { ...sample.movement, stage: 'split' },
    steps: { ...sample.steps, left, right },
    footTargets: { left: left.point, right: right.point },
    layers: [...sample.layers.map(l => ({ ...l, weight: l.weight * (1 - weight) })),
      { clip: 'split-step', time: phase * library.clips['split-step'].duration, weight }],
  };
}

export function sampleRecovery(plan:RecoveryPlan,time:number,hand:'left'|'right'):MotionSample {
  if(time<plan.recover.start)return rest(plan.recover.from,plan.recover.fromYaw,hand,'ready');
  if (time < plan.recover.end) {
    const travel = sampleTravel(plan.recover, time, hand);
    const span = plan.splitEnd - plan.splitStart;
    return plan.reception === 'continue' && span > .16 && time > plan.splitStart && time < plan.splitEnd
      ? runningSplit(travel, (time - plan.splitStart) / span) : travel;
  }
  if(plan.kind==='direct')return arrivalRest(plan.recover,hand);
  if(time<plan.splitStart)return rest(plan.center,plan.recover.toYaw,hand,'ready');
  if(time<plan.splitEnd)return rest(plan.center,plan.recover.toYaw,hand,'split',(time-plan.splitStart)*SPLIT_SECONDS/(plan.splitEnd-plan.splitStart),true);
  if(plan.approach&&time<plan.approach.start)return rest(plan.center,plan.approach.fromYaw,hand,'ready');
  if(plan.approach&&time<plan.approach.end)return sampleTravel(plan.approach,time,hand);
  return plan.approach?arrivalRest(plan.approach,hand):rest(plan.center,Math.PI,hand,'ready');
}

export const MOVEMENT_DRILLS = [
  ['Slow walk','walk-forward',2,1.0],['Walk','walk-forward',3,1.6],['Brisk walk','walk-forward',4,2.2],['Run','run-forward',7,4.8],
  ['Front cross left','cross-front-left',-.85,1.6],['Front cross right','cross-front-right',.85,1.6],
  ['Back cross left','cross-back-left',-.85,1.6],['Back cross right','cross-back-right',.85,1.6],
  ['Nudge left','move-left',-.5,1],['Nudge right','move-right',.5,1],['Nudge forward','move-forward',.5,1],['Nudge backward','move-backward',-.5,1],
  ['Jump','jump',0,1],['Split-step','split-step',0,1],
  ['Slide left','slide-left',-1.6,2],['Slide right','slide-right',1.6,2],['Slide forward','slide-forward',1.6,2],
  ['Slide forward left','slide-forward',1.6,2],['Slide forward right','slide-forward',1.6,2],
] as const;

export function sampleMovementDrill(index:number,time:number,hand:'left'|'right'='right'):MotionSample {
  const [label,name,travel,pace]=MOVEMENT_DRILLS[index]??MOVEMENT_DRILLS[0];
  const clip=name as MotionId,spec=library.clips[clip],base={x:0,y:0,z:13};
  if(travel===0)return {...rest(base,Math.PI,hand,'drill'),layers:[{clip,time:Math.min(spec.duration,Math.max(0,time-.3)),weight:1}]};
  const lateral=name.includes('left')||name.includes('right');
  const diagonal=label==='Slide forward left'?-Math.PI/4:label==='Slide forward right'?Math.PI/4:0;
  const to={x:lateral?travel:Math.sin(diagonal)*travel,y:0,z:13-(lateral?0:Math.cos(diagonal)*travel)};
  const duration=Math.max(spec.duration,travelDuration(base,to,pace));
  return sampleTravel({from:base,to,start:.3,end:.3+duration,fromYaw:Math.PI-diagonal,toYaw:Math.PI-diagonal,stage:'drill',clip},time,hand);
}

