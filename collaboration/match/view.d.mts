import type { Match, MatchPackage, Point } from './decode.mjs';

/** World metres in the selected player's view, +y up. */
export type Position = readonly [x: number, y: number, z: number];
export type ViewShot = Readonly<{
  shotId: string; tMs: number; actor: string;
  viewer: Position | null; opponent: Position | null;
  bounce: { readonly tMs: number; readonly floor: Position | null } | null;
  basis: 'measured' | 'estimated' | null;
  samples: readonly (readonly [ms: number, ...Position])[] | null;
}>;
export type SimulationAnchor = Readonly<{
  kind: 'simulation'; sha256: string; pointId: string; shotId: string;
  viewerId: string; tMs: number; basis: 'measured' | 'estimated'; contact: Position;
}>;
export function pointView(data: Match, point: Point, viewerId: string): readonly ViewShot[] | null;
export function simulationAnchor(bundle: MatchPackage, viewerId: string, pointId: string, shotId: string): SimulationAnchor;
