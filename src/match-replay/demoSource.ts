import type { Match } from '../../collaboration/match/decode.mjs';

// Keep this lightweight. Importing the sample to compare it would preload
// the very replay the empty entry screen is designed to keep out.
const exampleRecording = '65be17ba5ac2bbdc722d7d513d129626e71784289732d06cbdbb2285ee731d93';

/** Changing the filename or the analysis ID does not change the footage. */
export function demoSource(data: Pick<Match, 'analysisId' | 'recording'>) {
  return data.analysisId === 'paris-practice-demo' || data.recording.sha256 === exampleRecording;
}
