import type { MatchPackage } from '../../collaboration/match/decode.mjs';
import paris from './paris.json';

// Only the analysis ships with the site. A stacked export verifies the
// selected local recording against the metadata in this same package.
export const parisDemo: MatchPackage = {
  data: paris as unknown as MatchPackage['data'],
  sha256: '25d35a9437a8f1e3eb01ad8b08ac2b062b89ff44a49ec536560cf55c3b8669dd',
};

export const parisVisit = { source: 'demo', bundle: parisDemo } as const;
