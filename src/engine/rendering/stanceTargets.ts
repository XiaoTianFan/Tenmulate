import type { Vec3 } from '../../domain/vector';

export type StanceSupport = Readonly<{ left: Vec3; right: Vec3 }>;

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (value: number) => { const t = clamp(value); return t * t * (3 - 2 * t); };

/** Canonical right-handed foot line: open = 0, forehand closes toward −π/2. */
export function stanceAngle(support: StanceSupport): number {
  return Math.atan2(support.right.z - support.left.z, support.left.x - support.right.x);
}

/** Rotate the support base and allow space in front of both knees. */
export function rotateStanceSupport(support: StanceSupport, angle: number, setback = 0): StanceSupport {
  const width = Math.hypot(support.right.x - support.left.x, support.right.z - support.left.z);
  const x = (support.left.x + support.right.x) / 2, z = (support.left.z + support.right.z) / 2 - setback;
  const dx = -Math.cos(angle) * width / 2, dz = Math.sin(angle) * width / 2;
  return {
    left: { x: x - dx, y: support.left.y, z: z - dz },
    right: { x: x + dx, y: support.right.y, z: z + dz },
  };
}

/** Load the outside shoe before stepping in with the opposite foot. A
 * short lift on either end keeps the sole still while it is on the court. */
export function stanceFootStep(weight: number, outside: boolean) {
  const phase = clamp((weight - (outside ? 0 : .4)) / .6);
  return {
    progress: ease((phase - .09) / .82),
    lift: .068 * Math.sin(Math.PI * phase) ** 2,
  };
}
