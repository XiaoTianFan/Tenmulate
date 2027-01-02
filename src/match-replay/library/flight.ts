import { defaultEye, type EyeSettings } from '../camera';
import { studyCamera } from './studyCamera';
import { COURT } from '../../domain/court';
import type { CourtId } from '../../domain/venueSelection';
import { orbitCamera, type Orbit } from '../orbit';
import type { ReplayFrame } from '../timeline';
import { strokes, type Point, type Stroke } from './chart';
import type { Match } from './catalog';
import { annotation, elapsed, netProfile, observed, fromFilm } from './measure';

export function suggestedCourt(m: Match): CourtId {
  const year = Number(m.key.slice(0,4));
  if (['Tour Finals', 'Nitto ATP Finals', 'Masters Cup'].includes(m.event)) {
    if (year >= 2021) return 'indoor-finals';
    if (year >= 2009) return 'london-indoor';
    if (year >= 2005) return 'petal-stadium';
    if (year === 2003 || year === 2004) return 'houston-hard';
  }
  if (m.event === 'Laver Cup' && year >= 2017 && year <= 2021) return 'exhibition-black';
  if (/^St\.? Petersburg$/.test(m.event) && year >= 2016 && year <= 2018) return 'neva-indoor';
  if (/^Next ?Gen Finals$/.test(m.event) && year === 2021) return 'milan-indoor';
  // The chart archive sometimes omits the country names from play-off titles.
  // Keep the Geneva settings specific to the two home ties in this collection.
  if (/^Davis Cup (?:World Group|WG) PO/.test(m.event)) {
    const tie = m.event.replace(':', '').split(' PO ')[1];
    if (year === 2005 && (tie === 'SUI vs GBR' || !tie && m.key.startsWith('20050923'))) return 'lake-clay';
    if (year === 2006 && (tie === 'SUI vs SCG' || !tie && m.key.startsWith('20060922'))) return 'lake-indoor';
  }
  if (/^Davis Cup (?:World Group|WG) F(?: |$)/.test(m.event)) {
    if (year === 2004) return 'seville-04';
    if (year === 2011) return 'seville-11';
  }
  if (year === 2023 && /^Davis Cup QLS R1:? (?:GER vs SUI|SUI vs GER)$/.test(m.event)) return 'trier-indoor';
  // Match the actual tie. The provider sometimes orders the visiting nation first.
  const draw = /^Davis Cup (?:World Group|WG) (R1|QF|SF)(?::? ([A-Z]{3}) vs ([A-Z]{3}))?$/.exec(m.event);
  if (draw) {
    // Some chart titles omit both countries. Resolve only known pairings in
    // the stable tour player table. Team names always take precedence.
    const pair = [m.a,m.b].sort((a,b) => a-b).join('-');
    const teams = draw[2] ? [draw[2],draw[3]].sort().join('-')
      : pair === '1-2' ? 'ESP-SRB' : pair === '9-13' ? 'SUI-USA'
      : pair === '3-14' ? 'ARG-GBR' : pair === '2-6' ? 'ESP-GER'
      : pair === '6-8' ? 'AUS-GER' : '';
    const tie = year+' '+draw[1]+' '+teams;
    if (tie === '2008 SF ESP-USA') return 'madrid-ring';
    if (tie === '2009 R1 ESP-SRB') return 'benidorm-clay';
    if (tie === '2009 R1 SUI-USA') return 'birmingham-indoor';
    if (tie === '2011 SF ARG-SRB') return 'belgrade-indoor';
    if (tie === '2016 SF ARG-GBR') return 'glasgow-indoor';
    if (tie === '2017 R1 RUS-SRB') return 'nis-indoor';
    if (tie === '2018 R1 AUS-GER' && m.surface === 'Hard') return 'riverbank-arena';
    if (tie === '2018 QF ESP-GER') return 'valencia-ring';
  }
  if (m.event === 'Sydney' && year === 2002) return 'sydney-open';
  if (m.event === 'Los Angeles' && year === 2008) return 'los-angeles-hard';
  if (m.event === 'Estoril' && year === 2012) return 'estoril-clay';
  if (m.event === 'Buenos Aires' && year === 2016) return 'buenos-aires-clay';
  if (m.event === 'Eastbourne' && (year === 2017 || year === 2018)) return 'eastbourne-grass';
  if (m.event === 'Adelaide 1' && year === 2023) return 'adelaide-hard';
  if (/^ATP Cup$/i.test(m.event) && year === 2021) return 'hard-open-arena';
  if (m.event === 'Stuttgart' && year === 2007 && m.surface === 'Clay') return 'hill-clay';
  if (m.event === 'Nice' && m.surface === 'Clay') return 'riviera-clay';
  if (m.event === 'Antwerp' && year === 2019) return 'antwerp-indoor';
  if (m.event === 'Marseille' && (year === 2020 || year === 2021)) return 'marseille-indoor';
  if (m.event === 'Metz' && year === 2022) return 'metz-indoor';
  if (m.event === 'Sofia' && year === 2022) return 'sofia-indoor';
  if (m.event === 'Cologne 2' && year === 2020) return 'cologne-indoor';
  // Málaga hosted the knockout rounds. Group matches used four other cities.
  if (year === 2023 && /^Davis Cup Finals(?: |$)/.test(m.event) &&
      (['QF', 'SF', 'F'].includes(m.round) || /^Davis Cup Finals (QF|SF|F)\b/.test(m.event)))
    return 'malaga-indoor';
  if (m.event.startsWith('Indian Wells')) return 'desert-arena';
  if (m.event === 'Monte Carlo Masters') return 'coastal-clay';
  if (m.event === 'Rome Masters') return 'roman-clay';
  if (m.event === 'Madrid Masters') {
    if (year >= 2002 && year < 2009) return 'iberian-indoor';
    if (year === 2012) return 'blue-clay';
    if (m.surface === 'Clay') return 'metal-clay';
  }
  if (/^US Open$/i.test(m.event)) return year >= 2016 ? 'metropolitan-hard' : 'metropolitan-open';
  if (m.event === 'Brisbane' && year >= 2009) return 'riverbank-arena';
  // Only group F in the current 2020 ATP Cup sample played at Pat Rafter Arena.
  if (/^ATP Cup$/i.test(m.event) && year === 2020 && m.round === 'RR' &&
      [m.a, m.b].includes(12) && [m.a, m.b].some(p => p === 8 || p === 6)) return 'riverbank-arena';
  if (/^(?:Beijing |Rio |Tokyo |London |Paris )?Olympics$/i.test(m.event)) {
    if (year === 2008) return 'lotus-stadium';
    if (year === 2012) return 'grass-center-court';
    if (year === 2016) return 'lagoon-arena';
    if (year === 2021) return 'bay-blue';
    if (year === 2024) return 'clay-sunset-arena';
  }
  if (m.event === 'Tokyo' && [2011,2012].includes(year)) return 'bay-stadium';
  if (m.event === 'Stuttgart' && year >= 2016 && m.surface === 'Grass') return 'hill-grass';
  if (m.event === 'Astana') return 'steppe-indoor';
  if (m.event === 'Halle') return 'westphalia-grass';
  if (m.event === 'Stockholm') return year === 2021 ? 'nordic-charcoal' : 'nordic-indoor';
  if (m.event === 'San Jose') return 'valley-indoor';
  if (m.event === 'Memphis') return 'bluff-indoor';
  if (m.event === 'Bangkok') return 'pavilion-indoor';
  if (m.event === 'Munich' && year < 2025 && m.surface === 'Clay') return 'bavarian-clay';
  if (m.event === 'Umag' && m.surface === 'Clay') return 'adriatic-clay';
  if (/^Queen['’]?s Club$/i.test(m.event)) return 'club-grass';
  if (m.event === 'Washington') return 'capital-hard';
  if (m.event === 'Miami Masters') return year < 2019 ? 'island-arena' : 'canopy-arena';
  // Sydney's roof opened in 2020. Opening rounds were split across cities,
  // and the 2021 ATP Cup was staged in Melbourne.
  if ((/^ATP Cup$/i.test(m.event) && (year === 2022 || (year === 2020 && ['QF','SF','F'].includes(m.round)))) ||
      (m.event === 'United Cup' && year === 2024 && m.round === 'QF' &&
        [m.a, m.b].includes(6) && [m.a, m.b].includes(12))) return 'harbour-arena';
  if (m.event === 'Rotterdam') return 'rotterdam-indoor';
  if (m.event === 'Vienna' || m.event === 'Erste Bank Open') return 'vienna-indoor';
  if (m.event === 'Acapulco' && year >= 2022) return 'pacific-bowl';
  if (m.event === 'Acapulco' && year >= 2014 && year <= 2021) return 'pacific-arena';
  if (m.event === 'Barcelona' && m.surface === 'Clay') return 'garden-clay';
  if (['Hamburg Masters','Hamburg'].includes(m.event) && m.surface === 'Clay') return 'canopy-clay';
  if (m.event === 'Basel') return 'basel-indoor';
  if (m.event === 'Paris Masters' || m.event === 'Paris') return year < 2025 ? 'paris-indoor' : 'arch-indoor';
  if (m.event === 'Canada Masters') {
    // The two host cities swapped their alternating years after 2020.
    const toronto = year < 2020 ? year % 2 === 0 : year % 2 === 1;
    return toronto ? 'maple-arena' : 'park-arena';
  }
  if ((m.event === 'Beijing' || m.event === 'China Open') && year >= 2011) return 'diamond-stadium';
  if (m.event === 'Doha') return 'dune-arena';
  if (m.event === 'Dubai') return 'oasis-arena';
  if (m.event === 'Shanghai Masters' || m.event === 'Rolex Shanghai Masters') return 'petal-stadium';
  if (m.event === 'Cincinnati Masters') {
    if (year !== 2020) return 'river-arena';
    // The 2020 tournament moved to New York. This pairing played on Grandstand.
    if ([m.a,m.b].includes(3) && [m.a,m.b].includes(6)) return 'queens-grandstand';
  }
  if (m.event === 'Wimbledon') return 'grass-center-court';
  if (m.event === 'Roland Garros' && year < 2019) return 'classic-clay';
  if (m.event === 'Australian Open' && year <= 2007) return 'melbourne-green';
  if (m.event === 'Roland Garros' || m.event === 'Paris Olympics') return 'clay-sunset-arena';
  if (m.event === 'Australian Open') return 'hard-open-arena';
  if (m.surface === 'Grass') return 'grass-center-court';
  if (m.surface === 'Clay') return 'clay-sunset-arena';
  if (m.surface === 'Indoor hard' || m.surface === 'Carpet' ||
    ['Paris Masters','Paris','London','Stockholm','Metz','Marseille'].includes(m.event)) return 'london-indoor';
  return 'hard-open-arena';
}

type V = { x: number; y: number; z: number };
const floor = COURT.ballRadius, base = COURT.halfLength;
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (x: number, y: number, t: number) => x + (y - x) * t;
const mix = (a: V, b: V, t: number, hump = 0) => ({
  x: lerp(a.x,b.x,t), y: lerp(a.y,b.y,t) + hump * 4 * t * (1 - t), z: lerp(a.z,b.z,t),
});
const gap = (a: V, b: V) => Math.hypot(b.x - a.x,b.z - a.z);
const lob = (s?: Stroke) => !!s && 'lm'.includes(s.kind);
const drop = (s?: Stroke) => !!s && 'uy'.includes(s.kind);
const overhead = (s: Stroke) => 'op'.includes(s.kind);
// A '-' on an ordinary groundstroke means close to net, not necessarily
// before the bounce. Only infer a volley from the shot class.
const volley = (s?: Stroke) => s?.net && 'vzopjk'.includes(s.kind);
const half = (s?: Stroke) => !!s && 'hi'.includes(s.kind);
const slice = (s: Stroke) => 'rs'.includes(s.kind);
const height = (s?: Stroke) => !s ? 1 : overhead(s) ? 2.79 : half(s) ? .31 :
  s.i === 1 ? 1.28 : slice(s) || lob(s) ? .84 : s.net ? 1.08 : 1.05;
/** Rounded priors from court marks and broadcast contact intervals with
 * complete matches reserved for validation. These defaults only shape the
 * illustration. They never become marks, search fields or speed readings. */
const distanceToLanding = (s: Stroke) => {
  if (!s.i) return 5.14;
  if (drop(s)) return 3.17;
  if (s.depth === '7') return 5.34;
  if (s.depth === '8') return 8.07;
  if (s.depth === '9') return 10.47;
  if (lob(s)) return 10.65;
  return slice(s) ? 8.69 : s.net ? 7.4 : 8.2;
};
function receivingDepth(p: Point, s: Stroke, next: Stroke) {
  if (half(next)) return 5.88;
  if (next.net) return lob(s) ? 7.2 : 4.7;
  if (drop(s)) return 4.94;
  if (!s.i) {
    const clay = p.chart.m.surface==='Clay';
    return (clay ? 14.62 : 13.72) + (s.target==='6' ? .46 : s.target==='4' ? -.23 : 0);
  }
  if (s.i===1) {
    const depth = s.depth==='7' ? 10.94 : s.depth==='9' ? 12.98 : 12.19;
    return depth - (slice(s) ? 1.19 : 0);
  }
  if (slice(s)) return s.kind==='r' ? 10.85 : 11.71;
  if (s.net) return 10.94;
  if (drop(next)) return 11.54;
  if (lob(next)) return 14.89;
  return (s.kind==='f' ? 13.94 : 13.32) + (slice(next) ? .43 : s.target==='2' ? -.26 : 0);
}
function airbornePace(p:Point, s:Stroke) {
  if (!s.i) {
    const kph=p.row[5] || (p.row[3]===2 ? 149 : p.row[3]===1 ? 184 : 162);
    const retention = p.chart.m.surface==='Clay' ? .823 : p.chart.m.surface==='Grass' ? .87 : .852;
    return clamp(kph,75,250)/3.6*retention;
  }
  if (lob(s)) return 11.3;
  if (drop(s)) return 9.67;
  if (overhead(s)) return 20.8;
  if (slice(s)) return 15.95;
  if (s.net) return 14.82;
  if (s.i===1) return p.row[3]===2 ? 23.28 : 21.2;
  return s.approach ? 26 : s.kind==='f' ? 25.12 : s.kind==='b' ? 23.74 : 22.74;
}
function estimatedLift(s:Stroke, ballistic:number, timedBounce:boolean) {
  if (lob(s)) return timedBounce ? ballistic : Math.max(4.5,ballistic);
  if (drop(s)) return clamp(ballistic*.77,.84,1.84);
  if (slice(s)) return clamp(ballistic*.74,.82,s.i===1 ? 2.15 : 1.55);
  if (!s.i) return ballistic + .06;
  if (overhead(s)) return ballistic*.6;
  if (s.i===1 || s.net || s.approach) return ballistic;
  // Effective curvature includes topspin. Temper the correction for a
  // measured bounce or a very short flight to an incoming volley.
  const extra = s.kind==='f' ? .26 : s.kind==='b' ? .19 : .14;
  return ballistic + extra * clamp((ballistic-.35)*2) * (timedBounce ? .5 : 1);
}
const cross = (a: V,b: V) => clamp(a.z / (a.z - b.z || 1));
const tape = netProfile;
const side = (sign: number, s: Stroke, deuce: boolean) => {
  // Near end looks along +Z. Screen-right is -X. MCP 1 targets the
  // right-hander's forehand corner at the receiving end, including lefties.
  if (!s.i) return sign * (deuce ? 1 : -1) * (s.target === '4' ? 3.43 : s.target === '6' ? .61 : 1.77);
  const lane = drop(s) ? 2.96 : 2.62;
  return sign * (s.target === '1' ? lane : s.target === '3' ? -lane : 0);
};
export type Segment = {
  stroke: Stroke; start: number; duration: number; hit: V; dest: V; contact: V;
  modelledMiss: boolean; path: Float32Array; bounce: number | null; evaluate: (time: number) => V;
};

/** Connect the available spatial or timing observations first. Use chart
 * zones for missing values. Interpolation never feeds back into search. */
export function sequence(p: Point, near: number) {
  const list = strokes(p);
  const segments: Segment[] = [];
  const deuce = p.side !== 'ad', serving = near === p.server;
  const mirror = serving ? 1 : -1;
  const recorded = (i:number) => {
    const h=p.row[10]?.[i];
    if(h)return {x:mirror*h[0]/10,z:mirror*h[1]/10,y:h[2]/20};
    const a=annotation(p,i)?.contact;
    if(a)return {x:a.x*mirror,z:a.z*mirror,y:height(list[i])};
    // A stance can constrain an otherwise unknown lane. Only use it as
    // a weak prior, and never turn it into a measurement or search tag.
    const prev=list[i-1];
    const stance=annotation(p,i)?.stance ?? fromFilm(p,i)?.stance;
    if(stance && prev && (!prev.target || prev.target==='0') && list[i]) {
      const d=(i%2?1:-1)*mirror;
      const dist=stance.z==null ? list[i].net?3.8:12.95 : clamp(Math.abs(stance.z)-.56,1.1,17.2);
      return { x:mirror*stance.x,z:d*dist,y:height(list[i]) };
    }
    return undefined;
  };
  let hit = recorded(0) ?? { x: (serving === deuce ? -1 : 1) * (deuce ? .72 : 1.04), y: 2.85, z: (serving ? -1 : 1) * (base - .49) };
  let start = 0;
  for (const s of list) {
    const next = list[s.i + 1], sign = s.actor === near ? 1 : -1;
    const anchor=observed(p,s.i), timing=elapsed(p,s.i), manual=annotation(p,s.i);
    const point=anchor?.landing ?? fromFilm(p,s.i)?.bounce ?? manual?.bounce, opponent=recorded(s.i+1);
    const crossing=anchor?.crossing;
    // An unspecified miss still lost the point. In the absence of a mark
    // use a clearly labelled miss beyond the line, never a guessed search tag.
    // A foot fault can land in. A confirmed mark always takes precedence.
    const modelledMiss = !point && (s.miss==='e' || s.miss==='!');
    const net = !point && (s.miss==='n' || (modelledMiss && crossing && crossing.margin < -.06));
    const long = (modelledMiss && !net) || /[dx]/.test(s.miss);
    const wide = /[wx]/.test(s.miss);
    const delta=timing?.toReply ?? (manual?.toReplyMs ? manual.toReplyMs/1000 : undefined);
    // A smash may follow a bounce. At short intervals a lob is usually
    // intercepted in the air. At longer intervals allow for the wait after
    // the bounce. A tracked volley, real mark or timed bounce takes priority.
    // Directional charts can call a defensive lob a forehand or a
    // slice. An unusually late overhead supplies the same timing cue.
    const high = delta!=null && delta>=3.4 && (lob(s) || (!!s.i && next && overhead(next)));
    const afterBounce = !!next && overhead(next) && (point || timing?.toBounce!=null ||
      (high && !anchor && (!opponent || Math.abs(opponent.z)>1.5)));
    const blocked = !net && !point && timing?.toBounce==null && !afterBounce &&
      (volley(next) || (opponent && Math.abs(opponent.z)<6.1 && !drop(s) && !next?.kind.match(/^[hi]$/)));
    let x = side(sign,s,deuce);
    const tracked = p.row[8];
    if (!s.i && tracked?.[0]) {
      // Preserve explicit directions on disagreements. Refine the model within a known lane.
      const width = { W:3.76, BW:2.82, B:2.02, BC:1.24, C:.34 }[tracked[0]];
      const agrees = !s.target || (s.target==='4' && width>2.5) ||
        (s.target==='6' && width<1.5) || (s.target==='5' && width>=1 && width<=3);
      if (agrees) x = sign * (deuce ? width : -width);
    }
    if (s.i && !s.target && opponent && !point && !net) {
      const wanted=distanceToLanding(s);
      x=clamp(lerp(hit.x,opponent.x,clamp((sign*wanted-hit.z)/(opponent.z-hit.z||1))),-3.85,3.85);
    }
    if (wide) x = !s.i && s.target === '6' ? -.27 * Math.sign(x) : Math.sign(x || sign) * 4.59;
    const zone = afterBounce && next.net && !s.depth && (high || lob(s)) ? 4.5 :
      !s.i && tracked?.[1] ? tracked[1] === 'CTL' ? 6.2 : 5.48
      : s.i === 1 && !s.depth && tracked?.[2] ? tracked[2] === 'D' ? 10.65 : 7.18 : distanceToLanding(s);
    const predicted = opponent ? Math.min(zone,Math.max(.55, Math.abs(opponent.z)-1.25)) : zone;
    const z = point ? mirror*point.z : sign * (long ? (!s.i ? 6.98 : base + .85) : predicted);
    if (point) x=point.x*mirror;
    const landing = { x, y: floor, z };
    const meetZ = sign * (lob(s) ? 7.23 : 4.7);
    const dest = net ? {
      x:crossing ? crossing.x*mirror : mix(hit,landing,cross(hit,landing)).x,
      y:crossing?.height ?? .66, z: -.05 * sign,
    } : blocked ? opponent ?? { ...mix(hit,landing,clamp((meetZ-hit.z)/(z-hit.z))),y:height(next),z:meetZ } : landing;
    const distance = gap(hit,dest);
    const pace = airbornePace(p,s);
    const toNetPlayer = blocked && !lob(s) && !s.net;
    const nominal = clamp(distance / pace * (toNetPlayer ? 1.12 : 1), .18, 2.54);
    const flight = crossing && crossing.height>3.1 ? Math.max(nominal,Math.sqrt(8*Math.max(0,crossing.height-.65)/9.81)) : nominal;
    // A receiving location is an independent constraint. A short return
    // should bring the server forward, and a drop should draw them to net.
    const run = net ? -.82 : !next ? clamp(18.15-Math.abs(z),0,pace*.43) :
      clamp(receivingDepth(p,s,next)-Math.abs(z),half(next) ? .43 : 1.3,10.86);
    const chase = blocked ? 0 : net ? .47 : !next ? .62 :
      clamp((opponent ? gap(landing,opponent) : run)/(pace*.62),.08,1.3);
    // Contact clocks include the rebound. Use a rounded share of the
    // interval from timed high lobs only when its split is unknown.
    const air = blocked && delta ? delta : !net && timing?.toBounce ? timing.toBounce :
      high && !net ? delta * .70 : delta ? delta * flight / (flight+chase) : flight;
    const reach = delta ? Math.max(0,delta-air) : chase;
    const t = cross(hit,dest), linear = mix(hit,dest,t);
    const minLift = (tape(linear.x) + (s.i ? .32 : .13) - linear.y) / Math.max(.05,4*t*(1-t));
    const anchored = crossing && !net && t>0 && t<1;
    const norm=4*t*(1-t);
    // Long intervals include drag, spin and uncertainty in the bounce
    // time. A constant horizontal speed for the entire flight can send
    // every soft slice metres above the tape. Keep unmeasured spin and
    // delay from turning routine shots into lobs.
    const ballistic = 9.81*air*air/8;
    const curve = high && !blocked ? ballistic : estimatedLift(s,ballistic,timing?.toBounce!=null);
    const lift = anchored ? (crossing.height-linear.y)/norm : net ? .19 :
      Math.max(t>.03 && t<.97 ? minLift : 0, curve);
    const bend=anchored ? (mirror*crossing.x-linear.x)/norm : 0;
    // Deflections close to the tape and high defensive lobs can make a
    // parabola through three marks overshoot the court. Interpolate each
    // side independently in that case, keeping all three observations.
    const split = anchored && (Math.abs(bend)>1.5 || lift<-.18 || lift>11 || t<.08 || t>.92)
      ? {x:mirror*crossing.x,y:crossing.height,z:0} : null;
    const contact = opponent ?? (blocked ? dest : {
      x: net ? dest.x : clamp(dest.x + (dest.x-hit.x) * run / Math.max(4,Math.abs(z-hit.z)), -6.45, 6.45),
      y: net || !next ? floor : height(next), z: dest.z + sign * run,
    });
    const from = hit;
    const evaluate = (time: number): V => {
      if (time <= air || blocked || reach<=0) {
        const u = clamp(time/air);
        if (split) {
          const before = u < t;
          const a=before?from:split, b=before?split:dest, fraction=before?t:1-t;
          const arc = Math.min(1.1,1.22625*(air*fraction)**2);
          return mix(a,b,before ? u/fraction : (u-t)/fraction,arc);
        }
        const pos = mix(from,dest,u,lift);
        pos.x+=4*u*(1-u)*bend;
        pos.y=Math.max(floor,pos.y);
        return pos;
      }
      let v = clamp((time-air)/reach);
      if (net) {
        const pos = mix(dest,contact,v);
        pos.y = floor + (dest.y - floor) * Math.max(0, 1 - (v/.68)**2) + (v > .68 ? .065*Math.sin((v-.68)*Math.PI/.32) : 0);
        return pos;
      }
      const rebound=high ? 9.81*reach*reach/8 : Math.min(.81,1.23*reach*reach);
      return mix(dest,contact,v,!next ? .83 : rebound);
    };
    const duration = delta ?? air + reach, path = new Float32Array(65*3);
    for (let i=0; i<=64; i++) {
      const v = evaluate((i <= 44 ? i/44*air : air+(i-44)/20*reach));
      path.set([v.x,v.y,v.z], i*3);
    }
    segments.push({ modelledMiss, stroke:s, start, duration, hit, dest, contact, path, bounce: blocked || net ? null : air, evaluate });
    hit = contact;
    start = elapsed(p,s.i+1)?.offset ?? start+duration;
  }
  return { segments, duration: start + .25 };
}
export type Sequence = ReturnType<typeof sequence>;
export function indexAt(seq: Sequence, t: number) {
  const i = seq.segments.findIndex(s => s.start + s.duration > t);
  return i < 0 ? seq.segments.length - 1 : i;
}

export function model(p: Point, near: number, seq: Sequence, maskRadar=false, eye:EyeSettings=defaultEye, hiddenFrom?:number) {
  const { segments } = seq;
  const viewpoint=studyCamera(p,near,seq,eye,t=>indexAt(seq,t),hiddenFrom);
  const frameAt = (ms: number, aspect: number, guide: boolean, orbit?: Orbit, venue?: CourtId): ReplayFrame => {
    const t = ms / 1000;
    const i = indexAt(seq,t), s = segments[i], elapsed = t-s.start;
    const ball = s.evaluate(elapsed);
    const camera = orbit ? orbitCamera(orbit,aspect,venue) : viewpoint(ms,aspect,i);
    const impact = s.bounce === null ? -1 : elapsed-s.bounce;
    const mark = guide && s.bounce !== null ? { point:s.dest, opacity: impact<0 ? .57 : .92, pulse:clamp(impact*3) } : null;
    return { timeSeconds:t, motion:null, camera, path:guide ? s.path : null, mark, ball,
      radarKph:maskRadar?undefined:p.row[5] || undefined, sourceZ:s.hit.z, hasFlight:true };
  };
  return { frameAt };
}
