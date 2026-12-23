import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import example from '../../collaboration/match/example.json';
import approach from './approach.json';

// Import and motion regression fixtures stay out of the runtime bundle.
export const sampleMatch: MatchPackage = {
  data: example as unknown as MatchPackage['data'],
  sha256: '1027444363484145516ef6b1f7cae85418b4318828cc02320a778cb31f16af41',
};

export const volleySample: MatchPackage = {
  data: approach as unknown as MatchPackage['data'],
  sha256: 'fc5a99f18024ea1bea1c7b0ea726e6b0a25e7c2e1310978c93ecf0f8b1186fc6',
};
