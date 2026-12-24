import type { Point } from './types';
/** Small, scaled least-squares systems; pivot rejection prevents singular annotation fits. */
export function solve(a: number[][], b: number[]): number[] {
  const n = b.length,
    m = a.map((row, i) => [...row, b[i]]);
  let scale = 0;
  for (const row of a) for (const v of row) scale = Math.max(scale, Math.abs(v));
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[pivot][c])) pivot = r;
    if (Math.abs(m[pivot][c]) < Math.max(1e-13, scale * 1e-11))
      throw new Error('Court marks are degenerate. Redraw the line endpoints and net tops.');
    [m[pivot], m[c]] = [m[c], m[pivot]];
    const d = m[c][c];
    for (let k = c; k <= n; k++) m[c][k] /= d;
    for (let r = 0; r < n; r++)
      if (r !== c) {
        const f = m[r][c];
        for (let k = c; k <= n; k++) m[r][k] -= f * m[c][k];
      }
  }
  return m.map((row) => row[n]);
}
/** The camera fitter solves thousands of 7- and 11-column systems while
 * perturbing both sets of marks. Accumulate the symmetric normal equations in
 * one pass, then scale rows/columns before the same pivoted solve. */
export function leastSquares(rows: number[][], values: number[], damping = 0) {
  const n = rows[0].length;
  const gram: number[][] = Array.from({ length: n }, () => new Array(n).fill(0));
  const rhs = new Array<number>(n).fill(0);
  for (let k = 0; k < rows.length; k++) {
    const r = rows[k];
    for (let i = 0; i < n; i++) {
      const a = gram[i],
        v = r[i];
      if (v === 0) continue;
      rhs[i] += v * values[k];
      for (let j = 0; j <= i; j++) a[j] += v * r[j];
    }
  }
  // Levenberg damping adds one squared column norm on the diagonal,
  // equivalent to appending scaled identity rows without allocating them.
  if (damping) for (let i = 0; i < n; i++) gram[i][i] += damping * (gram[i][i] || 1);
  const norms = gram.map((row, i) => Math.sqrt(row[i]) || 1);
  for (let i = 0; i < n; i++) {
    rhs[i] /= norms[i];
    for (let j = 0; j <= i; j++) gram[j][i] = gram[i][j] /= norms[i] * norms[j];
  }
  return solve(gram, rhs).map((v, i) => v / norms[i]);
}
export function project(p: number[][], xyz: number[]): Point {
  const x = dot(p[0], xyz),
    y = dot(p[1], xyz),
    depth = dot(p[2], xyz);
  if (!Number.isFinite(x + y + depth) || depth <= 1e-6)
    throw new Error('The reconstructed flight is behind the camera. Check court and net marks.');
  return { x: x / depth, y: y / depth };
}
function dot(row: number[], xyz: number[]) {
  return row[0] * xyz[0] + row[1] * xyz[1] + row[2] * xyz[2] + row[3];
}
export function atHeight(p: number[][], pixel: Point, z: number) {
  const rows = [p[0].map((v, i) => v - pixel.x * p[2][i]), p[1].map((v, i) => v - pixel.y * p[2][i])];
  const [x, y] = solve(
    rows.map((r) => r.slice(0, 2)),
    rows.map((r) => -r[3] - z * r[2])
  );
  project(p, [x, y, z]);
  return [x, y, z];
}
export function atDepth(p: number[][], pixel: Point, y: number) {
  const rows = [p[0].map((v, i) => v - pixel.x * p[2][i]), p[1].map((v, i) => v - pixel.y * p[2][i])];
  const [x, z] = solve(
    rows.map((r) => [r[0], r[2]]),
    rows.map((r) => -r[3] - y * r[1])
  );
  project(p, [x, y, z]);
  return [x, y, z];
}
