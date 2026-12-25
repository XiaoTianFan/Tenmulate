import type { FrameIndex } from '../timeline';
export type Point = { x: number; y: number };
export type Line = [Point, Point];
export type GroundLine = 'near' | 'nearService' | 'service' | 'far';
export type CourtLine = GroundLine | 'nearCenter' | 'netA' | 'netB' | 'netCenter';
export const COURT_LINES: Record<CourtLine, string> = {
  near: 'Near singles baseline',
  nearService: 'Near service line',
  far: 'Far singles baseline',
  nearCenter: 'Near centre service line',
  service: 'Far service line',
  netA: 'Net support A · top to ground',
  netB: 'Net support B · top to ground',
  netCenter: 'Net centre · top to ground'
};
export const COURT_KEYS = Object.keys(COURT_LINES) as CourtLine[];
export const GROUND_KEYS: GroundLine[] = ['near', 'nearService', 'service', 'far'];
export const supportsHalf = (kind: string) => GROUND_KEYS.includes(kind as GroundLine);
export const isNetLine = (kind: string) => kind === 'netA' || kind === 'netB' || kind === 'netCenter';
export type CourtMark = {
  points: Line;
  frame: number;
  pixelFloor: number;
  span?: 'full' | 'half';
};
export type CourtMapping = {
  halves: Partial<Record<GroundLine, 'left' | 'right'>>;
  supports: Partial<Record<'netA' | 'netB', 'left' | 'right'>>;
};
export type BallMark = Point & {
  frame: number; radius: number;
  /** Fitted source seconds from the nearest PTS. Absent on manual marks. */
  offsetSeconds?: number;
};
export type CourtLines = Partial<Record<CourtLine, CourtMark>>;
export type CourtAnchor = 'first' | 'second';
export type CourtMotion = {
  enabled: boolean;
  /** The first set remains in setup.lines so a fixed clip needs no migration. */
  lines: CourtLines;
  firstFrame?: number;
  secondFrame?: number;
};
export type ServeSetup = {
  /** Centred radial correction; marks remain in original source coordinates. */
  lens?: number;
  lines: CourtLines;
  motion?: CourtMotion;
  /** Last visible ball centre in the same exposure as contact. */
  streak?: BallMark;
  netSupports: 'doubles' | 'singles';
  contact?: BallMark;
  bounce?: BallMark;
  flight: BallMark[];
  servingEnd: 'near' | 'far';
  contactDepth: number;
  depthError: number;
  pixelError: number;
  frameError: number;
  slowdown: number;
  drag: number;
  dragError: number;
  liftError: number;
  showCourtOverlay: boolean;
  showBallOverlay: boolean;
};
export const newServeSetup = (): ServeSetup => ({
  lines: {},
  lens: 0,
  netSupports: 'doubles',
  flight: [],
  servingEnd: 'near',
  contactDepth: 0.5,
  depthError: 0.2,
  pixelError: 2,
  frameError: 0.5,
  slowdown: 1,
  drag: 0.02,
  dragError: 0.005,
  liftError: 0.006,
  showCourtOverlay: true,
  showBallOverlay: true
});
export type SpeedSelection = {
  detectServe?: boolean;
  /** A single unsaved reference from the panel. Never expose its neighbours to hit testing. */
  suggestion?: CourtMark;
  kind: CourtLine | 'contact' | 'bounce' | 'flight' | 'streak' | 'courtFrame';
  anchor?: CourtAnchor;
  frame: number;
};
export type SpeedInput = {
  setup: ServeSetup;
  width: number;
  height: number;
  index: FrameIndex;
  contact: number | null;
  start: number;
  end: number;
};
export type Camera = {
  /** Conditional sparse fit; not an unrestricted calibration of camera intrinsics. */
  reduced?: { principal: Point; principalErrorPixels: number; focalPixels: number; parameters: number[] };
  lens?: { strength: number; width: number; height: number };
  p: number[][];
  rms: number;
  checkError: number;
  residuals: { mark: CourtLine; pixels: number }[];
  worstMark: CourtLine;
  quality: 'good' | 'review';
  pixelError: number;
  mapping?: CourtMapping;
  coverage?: { groundLines: number; netLines: number; halfLines: number };
  controls?: { mark: CourtLine; endpoint: number; world: number[] }[];
};
export type MeasurementIssue = {
  message: string;
  mark?: CourtLine;
  pixels?: number;
};
export type CalibrationInput = Pick<SpeedInput, 'setup' | 'width' | 'height'>;
export type SpeedRequest =
  | { kind: 'detectCourt'; input: ImageData }
  | { kind: 'calibrate'; input: CalibrationInput }
  | { kind: 'estimate'; input: SpeedInput };
export type CameraMotion = {
  method: 'two-frame';
  firstFrame: number;
  secondFrame: number;
  firstFraction: number;
  secondFraction: number;
  second: Camera;
  /** RMS displacement from contact to bounce, including extrapolation. */
  driftPixels: number;
  /** RMS between the two actual reference pictures, before extrapolation. */
  referenceDriftPixels: number;
  withinMarkError: boolean;
  extrapolated: boolean;
};
export type StreakFit = {
  status: 'used' | 'too-short' | 'inconsistent';
  frame: number;
  frameSeconds: number;
  displacementPixels: number;
  residualPixels: number;
  travelSeconds: number | null;
  /** Positive means the ball left before the nominal centre of the frame. */
  advanceSeconds: number;
  nominalFlightSeconds: number;
};
export type SpeedResult = {
  motion?: CameraMotion;
  streakFit?: StreakFit;
  flightFit?: import('./flightFit').FlightFit;
  launchKph: number;
  rangeKph: [number, number];
  horizontalMeanKph: number;
  flightSeconds: number;
  fittedTiming?: {hitOffset: number; bounceOffset: number};
  distance: number;
  contact3D: number[];
  contactHeightRange: [number, number];
  bounce3D: number[];
  velocity: number[];
  /** Unit ground-plane tangent when intermediate marks support an arc. */
  launchDirection?:[number,number];
  camera: Camera;
  netClearance: number;
  flightRms: number | null;
  checkedPoints: number;
  variants: number;
  collisionVariants: number;
  path: {
    x: number;
    y: number;
    time: number;
    z: number;
    world: [number, number, number];
  }[];
};
