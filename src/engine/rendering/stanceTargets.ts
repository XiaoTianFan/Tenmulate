import type { Vec3 } from '../../domain/vector';

export type StanceSupport = Readonly<{ left: Vec3; right: Vec3 }>;

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t); };

/** Canonical right-handed foot line: open = 0, forehand closes toward −π/2. */
export function stanceAngle(support: StanceSupport): number {
  return Math.atan2(support.right.z - support.left.z, support.left.x - support.right.x);
}

/** Rotate the support base about its centre without changing its width/height. */
export function rotateStanceSupport(support: StanceSupport, angle: number): StanceSupport {
  const width = Math.hypot(support.right.x - support.left.x, support.right.z - support.left.z);
  const x = (support.left.x + support.right.x) / 2, z = (support.left.z + support.right.z) / 2;
  const dx = -Math.cos(angle) * width / 2, dz = Math.sin(angle) * width / 2;
  return {
    left: { x: x - dx, y: support.left.y, z: z - dz },
    right: { x: x + dx, y: support.right.y, z: z + dz },
  };
}

/** The feet place in sequence, lifting during placement and remaining still at 1. */
export function stanceFootStep(weight: number, leading: boolean): Readonly<{ progress: number; lift: number }> {
  const progress = ease((weight - (leading ? 0 : .38)) / .62);
  return { progress, lift: Math.sin(Math.PI * progress) * .065 };
}
