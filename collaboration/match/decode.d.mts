/** Validated v1-draft.1 values. Source positions are in metres, +z up. */
export type Floor = readonly [number, number];
export type Sample = readonly [ms: number, x: number, y: number, z: number];
export type Shot = Readonly<{
  shotId: string; tMs: number; playerId: string;
  stroke: 'serve' | 'forehand' | 'backhand' | 'overhead' | 'tweener' | 'unknown';
  form?: 'drive' | 'slice' | 'volley' | 'half-volley' | 'drop' | 'lob' | 'unknown';
  attempt: 1 | 2 | null;
  result: 'in' | 'winner' | 'out' | 'net' | 'ace' | 'fault' | 'let' | 'unknown';
  confidence: 'low' | 'medium' | 'high'; timingErrorMs?: number;
  feetM: Floor | null; opponentM: Floor | null;
  bounce: { readonly tMs: number; readonly xyM: Floor | null } | null;
  track: { readonly basis: 'estimated' | 'measured'; readonly samples: readonly Sample[] } | null;
}>;
export type Point = Readonly<{
  pointId: string; coverage: 'complete' | 'partial' | 'gap';
  startMs: number | null; endMs: number | null;
  nearId: string | null; serverId: string | null; winnerId: string | null;
  shots: readonly Shot[];
}>;
export type Match = Readonly<{
  schema: 'tennis-match-analysis/v1-draft.1'; analysisId: string;
  revision: number; previousSha256: string | null; matchRef: string | null;
  recording: Readonly<{ sha256: string; size: number; durationMs: number }>;
  surface: 'hard' | 'clay' | 'grass' | 'other' | 'unknown';
  players: readonly [string, string]; coverage: 'whole-match' | 'excerpt'; points: readonly Point[];
}>;
export type MatchPackage = Readonly<{ data: Match; sha256: string }>;
export const maxBytes: number;
export function decodeMatch(bytes: Uint8Array): Match;
