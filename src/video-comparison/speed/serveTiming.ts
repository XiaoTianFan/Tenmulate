import type { Observation } from './serveMotion';

/** Ignore repeated pictures when fitting motion, never renumber the file.
 * With a regular pulldown, distribute exposures over each measured cycle.
 * A variable-rate recording otherwise keeps its exact presentation times. */
export function exposureTimes(input: Observation[]) {
  const count = input.length;
  if (count < 8) return input;
  const changes = input.map((f) => f.change).sort((a, b) => a - b);
  const typical = changes[Math.floor(count * 0.7)];
  const quiet = input.map((f) => f.change <= Math.min(0.0018, typical * 0.15));
  const period = (input[count - 1].time - input[0].time) / (count - 1);
  const regular = input.every((f, i) => !i || Math.abs(f.time - input[i - 1].time - period) < period * 0.08);
  if (regular && typical > 0.0006) {
    for (let step = 2; step <= 10; step++) {
      const occurrences = Array(step).fill(0);
      for (let i = 0; i < count; i++) if (quiet[i]) occurrences[i % step]++;
      const best = Math.max(...occurrences),
        phase = occurrences.indexOf(best);
      if (best < 4 || best < (0.8 * count) / step || best < 0.8 * occurrences.reduce((x, y) => x + y, 0))
        continue;
      const output: Observation[] = [];
      for (let i = 0; i < count; i++) {
        const order = (i + step - phase) % step;
        if (!order && input[i].change < typical * 0.6) continue;
        // Start at the midpoint of the nominal presentation-time errors.
        const delta = order ? (order - 1 - (step - 2) / 2) / (step - 1) : 0;
        output.push({ ...input[i], time: input[i].time + period * delta });
      }
      return output;
    }
  }
  return input.filter((_, i) => !quiet[i] || typical < 0.0006);
}

/** Split before a global cut or a timestamp gap. Player and ball motion
 * normally changes a much smaller part of a fixed baseline picture. */
export function continuousShots(input: Observation[]) {
  const shots: Observation[][] = [];
  let shot: Observation[] = [];
  for (const f of input) {
    const prev = shot.at(-1);
    if (prev && (f.change > 0.13 || f.time - prev.time > 0.115)) {
      shots.push(shot);
      shot = [];
    }
    shot.push(f);
  }
  if (shot.length) shots.push(shot);
  return shots.filter((part) => part.length >= 9).map(exposureTimes);
}
