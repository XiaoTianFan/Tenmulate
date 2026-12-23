import paris from './paris.json';
import approach from './approach.json';
import example from '../../collaboration/match/example.json';
import type { MatchPackage } from '../../collaboration/match/decode.mjs';

// The flight study has fitted trajectories and a placeholder recording.
// Demo choice belongs to the route. Imports never infer a mode from IDs.
export const parisDemo: MatchPackage = {
  data: paris as unknown as MatchPackage['data'],
  sha256: '7a80f9ff610811b387d71f6d6b68545a4fdee453a29730341552154ffaa6439f',
};

// Pin the digest of the original file, including whitespace, just like a real handoff.
export const sampleMatch: MatchPackage = {
  data: example as unknown as MatchPackage['data'],
  sha256: '1027444363484145516ef6b1f7cae85418b4318828cc02320a778cb31f16af41',
};

// An original synthetic approach point. Both the JSON and its byte digest
// are checked with the same file reader as the four-point exchange sample.
export const volleySample: MatchPackage = {
  data: approach as unknown as MatchPackage['data'],
  sha256: 'fc5a99f18024ea1bea1c7b0ea726e6b0a25e7c2e1310978c93ecf0f8b1186fc6',
};

// A bare replay URL and existing #paris bookmarks both open the full pack.
// Only an explicit #volley selects the single synthetic practice point.
const parisVisit = { source: 'study', bundle: parisDemo } as const;
const volleyVisit = { source: 'sample', bundle: volleySample } as const;
export const demoFor = (hash: string) => hash === '#volley' ? volleyVisit : parisVisit;
