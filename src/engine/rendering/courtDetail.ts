export function mobileAuto(width: number, touches: number, coarse: boolean) {
  return width < 650 || (touches > 0 && coarse);
}

export function courtRatio(width: number, height: number, preferred: number, compact: boolean) {
  return compact ? Math.min(preferred, Math.sqrt(1_250_000 / Math.max(1, width * height))) : preferred;
}

export { ContactShadows } from './contactShadows';
export { orientBall } from './tennisBall';

// Use sustained rendered frame rates. Exclude venue loads, background gaps
// and capture, whose smaller buffer cannot predict full-screen performance.
export class AdaptiveResolution {
  private slow = 0;
  private fast = 0;

  reset() { this.slow = this.fast = 0; }

  sample(fps: number, actual: number, ceiling: number, stable: boolean) {
    if (!stable) {
      this.reset();
      return null;
    }
    this.slow = fps < 52 ? this.slow + 1 : 0;
    this.fast = fps >= 59 ? this.fast + 1 : 0;
    if (this.slow >= 3) {
      this.reset();
      return { ratio: Math.min(actual, Math.max(.8, actual - .15)), compact: true };
    }
    if (this.fast >= 12 && actual < ceiling - .01) {
      this.reset();
      return { ratio: Math.min(ceiling, actual + .075), compact: false };
    }
    return null;
  }
}
