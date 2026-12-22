import example from '../../collaboration/match/example.json';
import type { MatchPackage } from '../../collaboration/match/decode.mjs';

// Pin the digest of the original file, including whitespace, just like a real handoff.
export const sampleMatch: MatchPackage = {
  data: example as unknown as MatchPackage['data'],
  sha256: '1027444363484145516ef6b1f7cae85418b4318828cc02320a778cb31f16af41',
};
