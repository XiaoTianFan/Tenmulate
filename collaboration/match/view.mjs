const ensure = (condition, message) => { if (!condition) throw new Error(message); };

// Three.js looks down world +Z from the near end. Its screen right is world -X.
export function pointView(data, point, viewerId) {
  ensure(data.players.includes(viewerId), 'Unknown viewpoint.');
  if (point.nearId === null || point.coverage === 'gap') return null;
  const sign = point.nearId === viewerId ? 1 : -1;
  const world = coords => coords && [-sign * coords[0], coords[2] ?? 0, sign * coords[1]];
  return point.shots.map(shot => ({
    shotId: shot.shotId, tMs: shot.tMs, actor: shot.playerId,
    viewer: world(viewerId === shot.playerId ? shot.feetM : shot.opponentM),
    opponent: world(viewerId === shot.playerId ? shot.opponentM : shot.feetM),
    bounce: shot.bounce && { tMs: shot.bounce.tMs, floor: world(shot.bounce.xyM) },
    basis: shot.track?.basis ?? null,
    samples: shot.track?.samples.map(([ms, ...xyz]) => [ms, ...world(xyz)]) ?? null,
  }));
}

export function simulationAnchor({ data, sha256 }, viewerId, pointId, shotId) {
  const point = data.points.find(p => p.pointId === pointId);
  const hit = point && pointView(data, point, viewerId)?.find(s => s.shotId === shotId);
  ensure(hit?.actor === viewerId && hit.viewer && hit.samples, 'Missing evidence for this viewpoint and shot.');
  return { kind: 'simulation', sha256, pointId, shotId, viewerId, tMs: hit.tMs, basis: hit.basis, contact: hit.samples[0].slice(1) };
}
