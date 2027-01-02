import { pointId } from './search';
import { adjacent } from './betweenPoints';
import { unorderedPrefix, frameRate, studyOrigin, type Catalog, type Chart } from './catalog';
import { targetWing, aceCredit, speedSource, evidence, netPlayer, points, strokes, player, opportunity, setsAt, sideScore, recordUrl, chartUrl, videoUrl, gameNumber, gameInferred } from './chart';
import { suggestedCourt } from './flight';
import { shotBasis, videoCoverage, landingDifference, observed, elapsed, fromFilm, annotation } from './measure';

// A tour record can contain measured events but has no local recording
// identity or player skeletons. Never promote interpolated paths to observations.
export function studyFile(c: Catalog, chart: Chart) {
  const { m } = chart;
  const name = (id:number) => c.players[id];
  const rally=Array.from(points(chart));
  const rows = rally.map((p,i) => {
    const g = p.game, r = p.row;
    const award=m.awards?.[p.n];
    const trace = r[9], chance = opportunity(p);
    const hits = strokes(p).map(s => ({
      ...(m.contactTolerance?.[p.n] && {toleranceFrames:m.contactTolerance[p.n][s.i]}),
      ...(m.audioOnlyShots?.[p.n]?.includes(s.i+1) && {audioOnly:true}),
      basis:shotBasis(p,s.i), marks:observed(p,s.i), timing:elapsed(p,s.i) ?? null,
      filmEstimate:fromFilm(p,s.i),
      ...(landingDifference(r,s.i)!=null?{landingDifferenceM:+landingDifference(r,s.i)!.toFixed(3)}:{}),
      annotation:annotation(p,s.i),
      index:s.i+1, player:name(s.actor), code:s.raw, kind:s.kind, target:s.target || null,
      targetWing:targetWing(c,m,s.actor,s.target), depth:s.depth || null, approach:s.approach, error:s.miss || null,
      netPosition:s.raw.includes('-') ? true : s.raw.includes('=') ? false : null,
    }));
    const display=m.radarDisplay?.[p.n];
    const reading=(kph:number,time:number)=>({kph,displaySeconds:time/100,url:videoUrl(m,[time,time+1,'score'])});
    return {
      ...(display && {broadcastRadar:{
        firstFault:display.firstFault?reading(...display.firstFault):null,
        finalAttempt:display.finalAt!=null?reading(r[5]!,display.finalAt):null,
      }}),
      ...(m.partial?.[p.n] && {partialFootage:{
        ...(m.retimed?.includes(p.n) && {editedClock:true}),
        fps:r[6]?.[3]?frameRate(m,r[6]):m.video?.fps??m.videoFps??null,
        observations:m.partial[p.n].map(([shot,frame])=>({shot,frame}))}}),
      ...(gameInferred(m,g) && {gameInferred:true}),
      point:p.n, ...((m.inserted || m.retired) && { shareId:pointId(p) }), evidence:evidence(p), previousPoint:i>0&&adjacent(rally[i-1],p)?p.n-1:null, set:g[0], game:gameNumber(g), tiebreak:!!g[3], sets:setsAt(chart,g), games:g.slice(1,3),
      scoreBefore:p.pressure==='unknown'?[null,null]:[sideScore(p,m.a),sideScore(p,m.b)], server:award?null:name(p.server), ...(award?{award,scheduledServer:name(p.server)}:{}), winner:p.winner===null?null:name(p.winner),
      setPointFor:chance ? name(chance.player) : null, matchPointFor:chance?.match ? name(chance.player) : null,
      serveSide:award || p.side==='unknown'?null:p.side, gameWinner:g[4] ? name(player(m,g[4]-1)) : null, situation:p.pressure,
      serveAttempt:r[3] || null, firstFault:r[7] || null, serveKph:r[5] || null,
      service:{type:r[11]?.[1]??null,rpm:r[11]?.[0]??null,
        speedSource:speedSource(p),eventAce:aceCredit(p)},
      tournamentRecord:r[8] ? {
        serveWidth:r[8][0], serveDepth:r[8][1], returnDepth:r[8][2],
        metresRun:r[8].slice(3,5), rallyCount:r[8][5], matchClockSeconds:r[8][6],
      } : null,
      netCredit:r[15]==null?null:{player:r[15]?name(netPlayer(p)!):null},
      finish:award?'award':p.end, strokeCount:p.length || null, sequence:r[4] || null, hits,
      clip:trace?{startFrame:trace[0],endExclusive:trace[1],fps:frameRate(m,r[6]),serverEnd:trace[4]?'far':'near'}:null,
      additionalSource:r[12]?{startSeconds:r[12][0]/100,endSeconds:r[12][1]/100,method:r[12][2],url:videoUrl(m,r[12])}:null,
      source:r[6] ? { startSeconds:r[6][0]/100, endSeconds:r[6][1]/100, method:r[6][2], url:videoUrl(m,r[6]) } : null,
    };
  });
  const openings=chart.games.flatMap(g=>{
    const group=unorderedPrefix(g);
    return group?[{set:g[0],game:gameNumber(g),firstInGame:group.start+1,count:group.count,
      server:name(player(m,group.server)),won:group.won}]:[];
  });
  const statistics = [m.a,m.b].map((id,side)=>{
    const player = name(id), tally = (rowsToCount: typeof rows, groups:typeof openings=[]) => ({
      won:rowsToCount.filter(p=>p.winner===player).length+groups.reduce((s,g)=>s+g.won[side],0),
      total:rowsToCount.length,
    });
    const served = rows.filter(p=>p.server===player), returned = rows.filter(p=>p.server && p.server!==player);
    return {
      player, points:tally(rows,openings), ...(m.awards?{awarded:tally(rows.filter(p=>p.award))}:{}), onServe:tally(served,openings.filter(g=>g.server===player)),
      returning:tally(returned,openings.filter(g=>g.server!==player)),
      firstServe:tally(served.filter(p=>p.serveAttempt===1)), secondServe:tally(served.filter(p=>p.serveAttempt===2)),
      netReported:rows.filter(p=>p.netCredit!=null).length,
      atNet:tally(rows.filter(p=>p.netCredit?.player===player)),
      againstNet:tally(rows.filter(p=>p.netCredit?.player && p.netCredit.player!==player)),
      shortPoints:tally(rows.filter(p=>p.strokeCount && p.strokeCount<=4)),
      breakPointsSaved:tally(served.filter(p=>p.situation==='break'||p.situation==='decider')),
      setPointsSaved:tally(rows.filter(p=>p.setPointFor && p.setPointFor!==player)),
      matchPointsSaved:tally(rows.filter(p=>p.matchPointFor && p.matchPointFor!==player)),
      setPointsConverted:tally(rows.filter(p=>p.setPointFor===player)),
      matchPointsConverted:tally(rows.filter(p=>p.matchPointFor===player)),
      breakPointsConverted:tally(returned.filter(p=>p.situation==='break'||p.situation==='decider')),
      finishes:Object.fromEntries(['ace','winner','forced','unforced','unreturned','double','error','challenge','unresolved'].map(k=>[k,
        rows.filter(p=>p.finish===k && p.hits.at(-1)?.player===player).length])),
    };
  });
  return {
    schema:'tenmulate-tour/1', replayPath:'/match-replay?study=1&match='+m.key, manualSource:m.annotation??null, edition:c.edition, chartKey:m.key, recordType:m.constructed??'chart', event:m.event, round:m.round, surface:m.surface,
    bestOf:m.bestOf??null, suggestedCourt:suggestedCourt(m), players:[name(m.a),name(m.b)], hands:[c.hands?.[m.a]??null,c.hands?.[m.b]??null], resultWinnerFirst:m.result, winner:name(player(m,m.winner)),
    coverage:{video:videoCoverage(chart),selections:!!m.excerpt,scoreComplete:!m.sparse && !openings.length && !m.scoreConflict,
      ...(m.eventTotal && {eventServicePoints:m.eventTotal,serviceTotalsAgree:m.sparse?null:!m.scoreConflict}),
      playable:m.ready,listed:m.points,...(m.awards?{awarded:Object.keys(m.awards).length}:{}),derivedFromCount:m.counted?.length??0},
    ...(openings.length?{unorderedOpenings:openings}:{}),
    points:rows, statistics, charter:m.by, sources:{...c.sources, crossCheck:m.crossCheck??null, chart:recordUrl(m), ...(m.chartSupplement && {shotChart:chartUrl(m.chartSupplement)}), video:m.video ? {...m.video,url:videoUrl(m)} : null,
      ...(m.otherVideos ? {otherVideos:m.otherVideos.map(video=>({...video,url:videoUrl({...m,video})}))} : {}),
      alternateVideo:m.alternateVideo ? {...m.alternateVideo,url:videoUrl({...m,video:m.alternateVideo})} : null,
      frameVideo:m.frameVideo?{...m.frameVideo,url:videoUrl(m,[0,1,'frames'])}:null,
      trackingId:m.tracking??null, courtName:m.venue??null, radarFile:m.slam ?? null, data:studyOrigin+'/v1-'+c.edition+'/index.json'},
    notes:[
      'Each hit has a basis. A tracked or marked contact alone does not establish a landing. A timed hit uses video timing and a modelled path. The displayed curve is interpolated.',
      ...(m.awards?['Awarded scores have no serve. The scheduledServer field preserves the turn. Rows marked game belong to one awarded game per set and game number. Awards count in the score and point totals only, outside serve and return statistics.']:[]),
      ...(openings.length?['unorderedOpenings groups count points from firstInGame (one-based) of each affected game. Only win totals in player order are known. Individual winners and scores are null. Totals count each group once, outside tactical filters.']:[]),
      ...(rows.some(p=>p.winner!==null && p.situation==='unknown')?['A missing point score is [null,null]. The server, game, winner and any visible serve side were checked separately. These selections are excluded from pressure and consecutive-point counts.']:[]),
      ...(m.partial?['partialFootage locates visible strokes in the source. Shot numbers start at 1. An editedClock can include every contact but cuts or slow motion distort intervals. Neither supplies a real-time clock.']:[]),
      ...(m.trackingTail?['Tracking ends before the last filmed miss at points '+m.trackingTail.join(', ')+'.']:[]),
      ...(m.unresolved?['Unresolved = point winner known, finish unclear. The chart stops at the last supported contact. No winner or miss assigned.']:[]),
      ...(m.netRecords?['netCredit is null for absent net records. A null player means neither player received net credit. It is a point-level event, independent of a volley or approach code.']:[]),
      ...(m.challenges?['Challenge = play stopped for an unsuccessful challenge. The last shot was ruled in. Later contacts are omitted. This is neither a winner nor an error.']:[]),
      ...(m.counted?['Counted sequences use the tournament rally count and result, plus one final attempt on an error. Only recorded stroke families are specified. Modelled paths and timings are illustrative.']:[]),
      ...(m.excerpt?['Selected rallies only. Shot totals and patterns are not representative of a match.',...(m.sparse?['Point numbers index the selections. Statistics cover only these examples.']:[])]:[]),
      ...(m.constructed==='broadcast'?['Charted from the linked broadcast. Contact frames and targets are estimates. A missing point may be present in the score but absent from the footage.']:[]),
      'Match and point scores use player order except resultWinnerFirst. Shot 1 is the final service attempt. A gap does not have an invented stroke.',
      'Hands follow player order. targetWing converts lanes 1 and 3 to the opponent’s forehand or backhand corner. It does not identify their reply stroke.',
      'Targets 4/5/6 are wide/body/T. 1/2/3 are right-handed forehand/middle/backhand. Depth 7/8/9 means short/mid/deep.',
      'Tournament distance uses player order. Width W/BW/B/BC/C means wide through body to center. CTL means close to line. D means deep. Tournament rally count and elapsed clock are separate from shot count and film time.',
      'Statistics count every known result. Finishes identify the last hitter. * winner, # forced miss, @ unforced miss, ? error not classified. q = unknown stroke. Target 0 = unknown serve direction.',
      'Timing uses absolute source frames and seconds relative to the first serve contact of the playable sequence. FPS = numerator/denominator. Bounce and reply intervals are relative to that shot. Score and clock windows are approximate.',
      ...(m.radarDisplay?['broadcastRadar times mark the speed display in the source. First faults are separate from serveKph, which records only the final attempt.']:[]),
      ...(m.aceLog?['service.eventAce reports the independent event log. Null means unverified. The stroke chart supplies finish and shot count even when the two sources disagree.']:[]),
      'Terminal miss codes n net, d long, w wide, x long and wide, g foot fault, ! shank, e location unknown or omitted. A modelled miss in playback is not a recorded location.',
      'Marks use metres from court centre, +Z from server to receiver, +X to server’s left. Margin estimates ball centre height above nominal tape. Marks contain no rendered or inferred coordinates.',
      'Film estimates are separate, rounded to 0.5 m, with the same axes. Stance is a player location, not a ball contact. Null depth means cropped feet or a serve. Bounce support counts agreeing image samples. No implied line calls.',
      'Annotation fields are manually charted on broadcast video, quarter-metre bins. Opponent and hitter location are player positions, distinct from ball contact. Intervals are approximate milliseconds between contacts. See manualNotes and manualRepairs for provenance.',
      'Modelled cameras and paths are illustrative. Missing measurements are null or absent. The library player looks up this match by key in the online edition.',
    ],
  };
}
export function download(name: string, data: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([data],{type}));
  const link = document.createElement('a');
  link.href=url; link.download=name; link.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),15000);
}
