import type { StrokeId } from '../session/opponentTimeline';

/** Seconds relative to the strike, on the authored clock. A beat places a
 * source posture at a specified instant. The first and last rejoin the clip.
 * The racket-hand strike itself is always [0, 0]. */
export type Beat = readonly [at: number, from: number];
export type ArmPose = readonly [...Beat, {
  /** Chest-relative shoulder rotations, then elbow flexion and pronation (degrees). */
  lift?: number; sweep?: number; bank?: number; bend?: number; roll?: number;
}?];
type Phrase = {
  base?: readonly Beat[];
  body?: readonly Beat[];
  together?: readonly Beat[];
  grip?: GuideGrip;
  swing?: readonly ArmPose[];
  balance?: readonly ArmPose[];
  wrist?: readonly Beat[];
};

/** Optional two-hand section. Cue times are on the same contact-relative
 * clock as the other channels. A light cradle registers the index knuckle
 * on the shaft instead of borrowing the full two-handed grip. */
export type GuideGrip = {
  reference: number;
  take: readonly [number, number];
  release: readonly [number, number];
  knuckle?: readonly [number, number, number];
};

// Set the wrist before the ball arrives. Hold the racket and forearm
// together through the short block, then relax on the way back to ready.
const volleyWrist: readonly Beat[] = [
  [-.33, -.33], [-.214, -.191], [-.12, -.051], [-.052, -.009],
  [0, 0], [.062, .012], [.145, .048], [.254, .189], [.389, .389],
];

// Let the hands drop as a pair while the chest is still coiled. Keep the
// actual two-handed grip poses, including the supporting hand's bevel.
const twoHands: readonly Beat[] = [
  [-.74, -.74], [-.51, -.44], [-.37, -.22], [-.22, -.134], [-.136, -.092],
  [-.094, -.072], [-.054, -.048], [0, 0], [.031, .031], [.1, .092],
  [.22, .186], [.36, .36], [.5, .47], [.74, .74],
];

// The elbow leads out of the drop. Keep some forearm rotation in reserve
// until the last part of the extension, then pronate through the ball.
const serviceDrive: readonly ArmPose[] = [
  [-.157, -.205, { lift: 18, sweep: 8, bank: 11 }],
  [-.118, -.141, { lift: 20, sweep: 12, bank: 20, bend: 92, roll: 60 }],
  [-.079, -.096, { lift: 11, sweep: 13, bank: 13, bend: 71, roll: 51 }],
  [-.045, -.042, { lift: 2, sweep: 3, bank: 10, bend: 47, roll: 19 }],
  [0, 0], [.029, .031, { lift: 2, sweep: 11, bank: -8, bend: 10, roll: -70 }],
  [.111, .126, { lift: -9, sweep: -6, bank: 9 }], [.179, .172], [.31, .31],
];

// Release is left on its authored frame. Reach up through the load, fold
// inside the trunk turn and clear the racket's exit path before landing.
const tossArm: readonly ArmPose[] = [
  [-.48, -.48], [-.307, -.36], [-.215, -.275, { bend: 9 }],
  [-.142, -.174, { bend: 53 }], [-.071, -.093, { bend: 104 }],
  [0, -.018, { bend: 113, bank: -6 }], [.112, .091, { bend: 84 }],
  [.214, .194, { bend: 68 }], [.368, .368],
];

export const strokePhrases: Partial<Record<StrokeId, Phrase>> = {
  forehand: {
    body: [[-.67, -.67], [-.425, -.457], [-.283, -.328], [-.217, -.25],
      [-.143, -.19], [-.065, -.088], [0, 0], [.071, .078],
      [.18, .21], [.307, .338], [.465, .484], [.74, .74]],
    balance: [
      [-.655, -.655], [-.45, -.432, { bend: 39, lift: 8 }],
      [-.266, -.313, { bend: 17, lift: 12 }], [-.15, -.216, { lift: 16, sweep: 14, bend: 37 }],
      [-.071, -.146, { lift: 16, sweep: 24, bend: 63 }],
      [0, -.064, { lift: 23, sweep: 14, bend: 93 }],
      [.108, .08, { lift: 24, bend: 109 }], [.28, .28, { lift: 14 }], [.515, .515],
    ],
    swing: [
      [-59 / 60, -59 / 60], [-.827, -.894, { bend: 62, roll: 66 }],
      [-.675, -.759, { bend: 89, roll: 24 }], [-.561, -.623, { lift: 5, bend: 97, roll: 3 }],
      [-.463, -.515, { lift: 9 }],
      [-.352, -.43, { lift: 6, sweep: -1, bank: -1, bend: 67, roll: 32 }],
      [-.291, -.329, { lift: 4, sweep: 1, bank: 9, bend: 49, roll: 41 }],
      [-.132, -.191, { lift: -15, sweep: 12, bank: 4, bend: 33, roll: -1 }],
      [-.084, -.11, { lift: -7, sweep: -1, bend: 33, roll: 18 }],
      [-.026, -.048, { lift: -4, sweep: 2, bank: -4, bend: 42, roll: 62 }], [0, 0],
      [.062, .061, { lift: 14, sweep: 11, bank: 5, bend: 56, roll: 72 }],
      [.128, .182, { lift: 18, sweep: 7, bank: 6, bend: 72, roll: 22 }],
      [.215, .285, { lift: 22, sweep: 12 }], [.355, .38, { lift: 21, sweep: 19 }], [.51, .514, { lift: 15 }],
      [.72, .72],
    ],
  },
  backhand: {
    together: twoHands,
    grip: { reference: 0, take: [-.735, -.581], release: [.399, .597] },
    base: [[-.4, -.4], [-.248, -.231], [-.166, -.154], [0, 0],
      [.089, .094], [.19, .18], [.32, .314], [.45, .45]],
    body: [[-.69, -.69], [-.39, -.435], [-.243, -.179], [-.147, -.096],
      [-.068, -.067], [0, 0], [.072, .094], [.202, .182], [.33, .308],
      [.465, .497], [.694, .694]],
  },
  'forehand-slice': {
    swing: [
      [-1.05, -1.05], [-.928, -.923, { sweep: -9, bend: 63, roll: 55 }],
      [-.8, -.82, { sweep: -16, bend: 79, roll: 9 }],
      [-.644, -.632, { sweep: -9, bend: 84, roll: -11 }], [-.464, -.47, { sweep: -6, bend: 79 }],
      [-.308, -.341, { lift: -4, sweep: 1, bank: 3, bend: 66, roll: -23 }],
      [-.176, -.229, { lift: -3, bank: 2, bend: 45, roll: -56 }],
      [-.087, -.142, { lift: -5, sweep: 6, bank: -7, bend: 30, roll: -63 }], [0, 0],
      [.067, .14, { lift: -9, sweep: -1, bank: -4, bend: 11, roll: -80 }],
      [.167, .232, { lift: -11, sweep: 4, bank: -1, bend: 12, roll: -82 }], [.32, .35], [.49, .49],
    ],
    balance: [[-1.03, -1.03], [-.896, -.944, { bend: 71 }], [-.726, -.745, { bend: 103 }],
      [-.47, -.49, { bend: 95 }], [-.31, -.31, { bend: 92 }],
      [-.13, -.145, { bend: 95 }], [0, -.062, { bend: 78, lift: 12 }],
      [.116, .165, { bend: 83, lift: 7 }], [.31, .31]],
  },
  'backhand-slice': {
    grip: { reference: -29 / 30, take: [-1.09, -.965], release: [-.482, -.273], knuckle: [.018, .14, .027] },
    swing: [
      [-1.03, -1.03], [-.86, -.872, { bend: 84 }], [-.679, -.735, { lift: -6, bend: 90 }],
      [-.484, -.534, { lift: -18, sweep: -8, bank: 3, bend: 76, roll: -31 }],
      [-.308, -.391, { lift: -14, sweep: -4, bank: -18, bend: 59, roll: -74 }],
      [-.192, -.251, { sweep: 11, bank: -24, bend: 53, roll: -64 }],
      [-.106, -.18, { lift: 7, sweep: 6, bank: 4, bend: 40, roll: -34 }],
      [-.041, -.086, { lift: 6, sweep: 2, bank: 8, bend: 24, roll: -10 }], [0, 0],
      [.075, .167, { lift: -9, sweep: 2, bank: -8, bend: 11, roll: -8 }],
      [.158, .242, { lift: -11, sweep: -6, bank: 1, bend: 10, roll: -13 }], [.28, .32, { lift: 5 }],
      [.52, .52],
    ],
    balance: [
      [-1.02, -1.02], [-.843, -.86, { bend: 28 }], [-.69, -.65, { bend: 64 }],
      [-.542, -.543, { bend: 79 }], [-.392, -.425], [-.258, -.295, { bend: 62, bank: 7 }],
      [-.115, -.173, { bend: 37, sweep: 18, bank: 11 }],
      [0, -.082, { bend: 22, sweep: 36, bank: 18 }],
      [.144, .124, { bend: 13, sweep: 47, bank: 26 }],
      [.296, .291, { bend: 31, sweep: 33, bank: 21 }], [.53, .53],
    ],
  },
  'backhand-overhead': {
    swing: [
      [-.946, -.946], [-.72, -.772, { bend: 55 }],
      [-.522, -.63, { lift: -8, sweep: -10, bank: -2, bend: 49, roll: 29 }],
      [-.329, -.423, { lift: -18, sweep: -18, bank: 10, bend: 29, roll: 9 }],
      [-.193, -.264, { lift: -9, sweep: -30, bank: 6, bend: 26, roll: 1 }],
      [-.109, -.131, { lift: -4, sweep: -30, bend: 32, roll: 33 }],
      [-.043, -.058, { lift: 4, sweep: -25, bank: -6, bend: 21, roll: 62 }], [0, 0],
      [.05, .137, { lift: 4, sweep: -1, bank: 1, bend: 6, roll: 87 }],
      [.141, .241, { lift: 2, sweep: -10, bank: 2, bend: 20, roll: 88 }], [.26, .368, { bend: 24 }],
      [.403, .487, { bend: 46 }], [.603, .644, { bend: 60 }], [.835, .835],
    ],
    balance: [[-.88, -.88], [-.631, -.718, { bend: 92 }], [-.379, -.49, { bend: 83 }],
      [-.141, -.239, { sweep: 9, bend: 65 }], [0, .091, { sweep: 16, bend: 54 }],
      [.16, .257, { sweep: 13, bend: 64 }], [.311, .426, { bend: 70 }],
      [.502, .573, { bend: 55 }], [.66, .684, { bend: 29 }], [.845, .845]],
  },
  'forehand-volley': {
    wrist: volleyWrist,
    balance: [[-.47, -.47], [-.258, -.25, { lift: -5, bank: 21, bend: 82 }],
      [-.102, -.145, { bank: 24, bend: 88 }], [0, -.052, { bank: 25, bend: 99 }],
      [.162, .162, { bank: 12, bend: 104 }], [.285, .29, { bend: 86 }],
      [.377, .376, { bend: 57 }], [.49, .49]],
    swing: [[-.534, -.534], [-.355, -.36, { lift: 5, sweep: -3, bend: 42 }],
      [-.234, -.219, { lift: 2.5, sweep: -10, bank: 1, bend: 35, roll: 53 }],
      [-.148, -.149, { lift: 4, sweep: -11.5, bank: 1.5, bend: 27, roll: 59 }],
      [-.057, -.075, { lift: .5, sweep: -8.5, bank: 4, bend: 21, roll: 65 }],
      [0, 0], [.083, .054, { lift: 4, sweep: 7, bank: -7, bend: 12.5, roll: 86 }],
      [.157, .14, { lift: 8, sweep: 5, bank: -1, bend: 10, roll: 84 }],
      [.27, .255, { lift: 3, sweep: 4, bend: 19 }],
      [.438, .438]],
  },
  'backhand-volley': {
    wrist: volleyWrist,
    balance: [[-.355, -.355], [-.245, -.227], [-.148, -.111, { bend: 76 }],
      [-.066, -.05, { sweep: 12, bank: 10, bend: 60 }], [0, 0, { sweep: 22, bank: 16, bend: 43 }],
      [.088, .103, { sweep: 27, bank: 18, bend: 37 }], [.22, .24, { sweep: 15, bend: 59 }], [.357, .357]],
    swing: [[-.33, -.33], [-.198, -.201, { lift: -4.5, sweep: 4, bank: -1.5, bend: 98, roll: 23 }],
      [-.136, -.109, { lift: -5.5, sweep: 10.5, bank: -2.5, bend: 84, roll: 28 }],
      [-.065, -.048, { lift: -1.5, sweep: 4, bank: 4.5, bend: 64.5, roll: 20 }], [0, 0],
      [.071, .048, { lift: 2, sweep: -9, bank: 2.5, bend: 30.5, roll: 43 }],
      [.151, .137, { lift: 9.5, sweep: -11.5, bank: 2.5, bend: 15, roll: 34 }],
      [.27, .24, { lift: 7, sweep: -2, bend: 26 }], [.376, .363, { bend: 47 }], [.502, .502]],
  },
  serve: {
    balance: tossArm,
    body: [[-.67, -.67], [-.443, -.477], [-.324, -.341], [-.237, -.282],
      [-.164, -.15], [-.104, -.112], [-.05, -.059], [0, 0], [.058, .062], [.16, .16], [.26, .26]],
    swing: [[-1.26, -1.26], [-.97, -1.00], [-.76, -.69, { sweep: -12 }],
      [-.61, -.565, { sweep: -24 }], [-.464, -.435, { sweep: -11, bank: -10 }],
      [-.315, -.345, { bank: -14 }], [-.232, -.294, { bank: -12 }], ...serviceDrive],
  },
  'serve-compact': {
    balance: tossArm,
    body: [[-.494, -.494], [-.329, -.356], [-.236, -.253], [-.17, -.174],
      [-.095, -.107], [-.048, -.056], [0, 0], [.076, .072], [.146, .148], [.26, .26]],
    swing: [[-1.114, -1.114], [-.918, -1.036, { bend: 36 }], [-.72, -.785, { bend: 31, sweep: -8 }],
      [-.565, -.525, { sweep: -22, bend: 53 }], [-.426, -.406, { sweep: -14, bend: 83, bank: -10 }],
      [-.323, -.337, { bank: -15 }], [-.236, -.278, { bank: -9 }], ...serviceDrive],
  },
};
