/**
 * Pure real-time hand & finger kinematics analyzer for playing the Mattakokilā live via webcam.
 *
 * Supports two performance modes:
 *   1. 'pluck' / 'conductor' (Grab & Sweep): sweep fingers across virtual string lanes, point for
 *      solo notes, pinch to bend hub tension, peace sign to toggle sustain, fist to mute.
 *   2. 'finger-code' (27-String Left + Right Hand Method): exact 1–27 string encoding using
 *      Left Hand (1–10), Right Hand (11–20), and Left Fist + Right Hand (21–27).
 */

export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
}

export type HandBehavior =
  | 'none'
  | 'open-strum'
  | 'pinch-morph'
  | 'point-solo'
  | 'peace-sustain'
  | 'fist-mute'
  | 'finger-code';

export type CameraPlayMode = 'pluck' | 'finger-code';

export type FingerName = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky';

export type HandSide = 'left' | 'right';

export interface FingerCodeEntry {
  number: number; // 1..27
  leftLabel: string;
  rightLabel: string;
  formula: string;
  leftCode: number | null; // 1..10 or null if down/inactive
  rightCode: number | null; // 1..10 or null if down/inactive
}

/**
 * Exact 27-string Left + Right Hand lookup table for the Finger Code method.
 */
export const FINGER_CODE_TABLE: ReadonlyArray<FingerCodeEntry> = [
  { number: 1, leftLabel: 'Index open', rightLabel: 'Down / Inactive', formula: '0 + 1', leftCode: 1, rightCode: null },
  { number: 2, leftLabel: 'Index + Middle', rightLabel: 'Down / Inactive', formula: '0 + 2', leftCode: 2, rightCode: null },
  { number: 3, leftLabel: 'Index + Mid + Ring', rightLabel: 'Down / Inactive', formula: '0 + 3', leftCode: 3, rightCode: null },
  { number: 4, leftLabel: '4 Fingers (no Thumb)', rightLabel: 'Down / Inactive', formula: '0 + 4', leftCode: 4, rightCode: null },
  { number: 5, leftLabel: 'All 5 digits open', rightLabel: 'Down / Inactive', formula: '0 + 5', leftCode: 5, rightCode: null },
  { number: 6, leftLabel: 'Only Thumb open', rightLabel: 'Down / Inactive', formula: '0 + 6', leftCode: 6, rightCode: null },
  { number: 7, leftLabel: 'Thumb + Index', rightLabel: 'Down / Inactive', formula: '0 + 7', leftCode: 7, rightCode: null },
  { number: 8, leftLabel: 'Thumb + Index + Mid', rightLabel: 'Down / Inactive', formula: '0 + 8', leftCode: 8, rightCode: null },
  { number: 9, leftLabel: 'Thumb + 3 Fingers', rightLabel: 'Down / Inactive', formula: '0 + 9', leftCode: 9, rightCode: null },
  { number: 10, leftLabel: 'Closed Fist', rightLabel: 'Down / Inactive', formula: '0 + 10', leftCode: 10, rightCode: null },

  { number: 11, leftLabel: 'Down / Inactive', rightLabel: 'Index open', formula: '10 + 1', leftCode: null, rightCode: 1 },
  { number: 12, leftLabel: 'Down / Inactive', rightLabel: 'Index + Middle', formula: '10 + 2', leftCode: null, rightCode: 2 },
  { number: 13, leftLabel: 'Down / Inactive', rightLabel: 'Index + Mid + Ring', formula: '10 + 3', leftCode: null, rightCode: 3 },
  { number: 14, leftLabel: 'Down / Inactive', rightLabel: '4 Fingers (no Thumb)', formula: '10 + 4', leftCode: null, rightCode: 4 },
  { number: 15, leftLabel: 'Down / Inactive', rightLabel: 'All 5 digits open', formula: '10 + 5', leftCode: null, rightCode: 5 },
  { number: 16, leftLabel: 'Down / Inactive', rightLabel: 'Only Thumb open', formula: '10 + 6', leftCode: null, rightCode: 6 },
  { number: 17, leftLabel: 'Down / Inactive', rightLabel: 'Thumb + Index', formula: '10 + 7', leftCode: null, rightCode: 7 },
  { number: 18, leftLabel: 'Down / Inactive', rightLabel: 'Thumb + Index + Mid', formula: '10 + 8', leftCode: null, rightCode: 8 },
  { number: 19, leftLabel: 'Down / Inactive', rightLabel: 'Thumb + 3 Fingers', formula: '10 + 9', leftCode: null, rightCode: 9 },
  { number: 20, leftLabel: 'Down / Inactive', rightLabel: 'Closed Fist', formula: '10 + 10', leftCode: null, rightCode: 10 },

  { number: 21, leftLabel: 'Closed Fist', rightLabel: 'Index open', formula: '20 + 1', leftCode: 10, rightCode: 1 },
  { number: 22, leftLabel: 'Closed Fist', rightLabel: 'Index + Middle', formula: '20 + 2', leftCode: 10, rightCode: 2 },
  { number: 23, leftLabel: 'Closed Fist', rightLabel: 'Index + Mid + Ring', formula: '20 + 3', leftCode: 10, rightCode: 3 },
  { number: 24, leftLabel: 'Closed Fist', rightLabel: '4 Fingers (no Thumb)', formula: '20 + 4', leftCode: 10, rightCode: 4 },
  { number: 25, leftLabel: 'Closed Fist', rightLabel: 'All 5 digits open', formula: '20 + 5', leftCode: 10, rightCode: 5 },
  { number: 26, leftLabel: 'Closed Fist', rightLabel: 'Only Thumb open', formula: '20 + 6', leftCode: 10, rightCode: 6 },
  { number: 27, leftLabel: 'Closed Fist', rightLabel: 'Thumb + Index', formula: '20 + 7', leftCode: 10, rightCode: 7 },
];

export const SINGLE_HAND_CODE_LABELS: Record<number, string> = {
  1: 'Index',
  2: 'Idx + Mid',
  3: 'Idx + Mid + Ring',
  4: '4 Fingers',
  5: 'All 5',
  6: 'Thumb',
  7: 'Thm + Idx',
  8: 'Thm + Idx + Mid',
  9: 'Thm + 3',
  10: 'Fist',
};

/**
 * Encodes a single hand's 5 digit extension booleans into 1..10 per the exact spec,
 * or null if the hand pose doesn't match one of the 10 defined shapes.
 */
export function encodeSingleHand(
  thumb: boolean,
  index: boolean,
  middle: boolean,
  ring: boolean,
  pinky: boolean
): number | null {
  if (!thumb) {
    if (index && !middle && !ring && !pinky) return 1;
    if (index && middle && !ring && !pinky) return 2;
    if (index && middle && ring && !pinky) return 3;
    if (index && middle && ring && pinky) return 4;
    if (!index && !middle && !ring && !pinky) return 10;
    return null;
  }
  // Thumb open
  if (!index && !middle && !ring && !pinky) return 6;
  if (index && !middle && !ring && !pinky) return 7;
  if (index && middle && !ring && !pinky) return 8;
  if (index && middle && ring && !pinky) return 9;
  if (index && middle && ring && pinky) return 5;
  return null;
}

/**
 * Resolves the Left Hand (1..10 or null) and Right Hand (1..10 or null) pair
 * into the exact 1..27 string number using the user's formula.
 */
export function resolveFingerCode(
  leftCode: number | null,
  rightCode: number | null
): number | null {
  if (leftCode !== null && rightCode === null) {
    return leftCode >= 1 && leftCode <= 10 ? leftCode : null; // 0 + L (1..10)
  }
  if (leftCode === null && rightCode !== null) {
    return rightCode >= 1 && rightCode <= 10 ? 10 + rightCode : null; // 10 + R (11..20)
  }
  if (leftCode === 10 && rightCode !== null && rightCode >= 1 && rightCode <= 7) {
    return 20 + rightCode; // 20 + R (21..27)
  }
  return null;
}

export interface HandPoseSummary {
  handIndex: number;
  side: HandSide;
  code: number | null;
  codeLabel: string;
  wristX: number;
  wristY: number;
}

export interface FingertipTelemetry {
  handIndex: number;
  fingerId: number;
  name: FingerName;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  wireIndex: number;
  laneIndex: number;
  extended: boolean;
  active: boolean;
}

export interface PluckEvent {
  wireIndex: number;
  velocity: number;
  handIndex: number;
  fingerId: number;
}

export interface HandAnalysisFrame {
  handsDetected: number;
  primaryBehavior: HandBehavior;
  behaviorLabel: string;
  fingerCountExtended: number;
  pinchRatio: number;
  palmY: number;
  handSpread: number;
  hubForceN: number;
  isDrivingForce: boolean;
  toggleSustain: boolean;
  triggerMute: boolean;
  fingertips: FingertipTelemetry[];
  pluckEvents: PluckEvent[];
  triggeredLanes: number[];
  pinchBridge: { x1: number; y1: number; x2: number; y2: number; ratio: number } | null;
  /** Live Left / Right hand codes for Finger Code mode (1–27). */
  handSummaries: HandPoseSummary[];
  leftCode: number | null;
  rightCode: number | null;
  /** Currently held 1..27 finger code string number (null when none/unrecognized). */
  activeFingerCodeNumber: number | null;
  /** Formula string e.g. "20 + 3" when a valid 1–27 code is held. */
  activeFingerFormula: string | null;
}

export interface AnalyzerConfig {
  mode: CameraPlayMode;
  mirrored: boolean;
  swapHands?: boolean;
  sensitivity: number;
  /** Ordered list of physical wire indices mapped left-to-right across the camera frame. */
  orderedWireIndices: number[];
  /** Optional anatomical handedness labels ("Left" | "Right") per hand from MediaPipe. */
  handednessLabels?: ReadonlyArray<string | undefined>;
  /** Canvas/viewport width ÷ height so distance checks are isotropic (not squished by 16:9). */
  aspectRatio?: number;
  /** True when landmark X coordinates are NOT selfie-mirrored (raw camera orientation). */
  unmirroredView?: boolean;
}

export const BEHAVIOR_LABELS: Record<HandBehavior, string> = {
  none: 'Waiting for hand',
  'open-strum': 'Grab & Sweep',
  'pinch-morph': 'Pinch Morph',
  'point-solo': 'Index Solo',
  'peace-sustain': 'Sustain Toggle',
  'fist-mute': 'Fist Mute',
  'finger-code': 'Finger Code',
};

const FINGER_TIPS: ReadonlyArray<{ id: number; pip: number; mcp: number; name: FingerName }> = [
  { id: 4, pip: 3, mcp: 2, name: 'thumb' },
  { id: 8, pip: 6, mcp: 5, name: 'index' },
  { id: 12, pip: 10, mcp: 9, name: 'middle' },
  { id: 16, pip: 14, mcp: 13, name: 'ring' },
  { id: 20, pip: 18, mcp: 17, name: 'pinky' },
];

const LANE_MARGIN_X = 0.05;
const WIRE_COOLDOWN_MS = 75;
const FLICK_COOLDOWN_MS = 145;
const PEACE_HOLD_MS = 280;
const FIST_HOLD_MS = 240;
const FINGER_CODE_HOLD_MS = 50;
const FINGER_CODE_DROP_GRACE_MS = 95;
const MAX_PLUCKS_PER_SWEEP = 5;
const MICRO_JITTER_DEADZONE = 0.004;
const LANE_HYSTERESIS_RATIO = 0.14;

interface FingerState {
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  prevLane: number;
  lastFlickMs: number;
  lastSeenMs: number;
}

interface HandState {
  pinching: boolean;
  lastBehavior: HandBehavior;
  peaceStartMs: number | null;
  peaceFired: boolean;
  fistStartMs: number | null;
  fistFired: boolean;
  smoothForce: number;
  lastSeenMs: number;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function dist2D(a: NormalizedLandmark, b: NormalizedLandmark, aspect = 1): number {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

export function xToLaneIndex(x: number, laneCount: number): number {
  if (laneCount <= 1) return 0;
  const span = 1 - LANE_MARGIN_X * 2;
  const norm = clamp((x - LANE_MARGIN_X) / span, 0, 0.9999);
  return Math.floor(norm * laneCount);
}

export function laneIndexToX(laneIndex: number, laneCount: number): number {
  if (laneCount <= 1) return 0.5;
  const span = 1 - LANE_MARGIN_X * 2;
  return LANE_MARGIN_X + ((laneIndex + 0.5) / laneCount) * span;
}

export function isFingerExtended(
  lms: NormalizedLandmark[],
  tipId: number,
  pipId: number,
  palmScale: number,
  aspect = 1,
  mcpId?: number
): boolean {
  const wrist = lms[0];
  const tip = lms[tipId];
  const pip = lms[pipId];

  if (tipId === 4) {
    // Robust isotropic thumb test: prevents relaxed closed fists (10 / 20 / 21–27)
    // from falsely reporting thumb-open (6) while keeping real thumbs-up & L-shapes accurate.
    const pinkyMcp = lms[17];
    const indexMcp = lms[5];
    const middleMcp = lms[9];
    const ringMcp = lms[13];
    const indexPip = lms[6];
    const tipToPinky = dist2D(tip, pinkyMcp, aspect);
    const ipToPinky = dist2D(pip, pinkyMcp, aspect);
    const tipToRing = dist2D(tip, ringMcp, aspect);
    const ipToRing = dist2D(pip, ringMcp, aspect);
    const tipToIndexMcp = dist2D(tip, indexMcp, aspect);
    const tipToMiddleMcp = dist2D(tip, middleMcp, aspect);
    const tipToIndexPip = dist2D(tip, indexPip, aspect);
    return (
      tipToPinky > ipToPinky * 1.12 &&
      tipToRing > ipToRing * 1.07 &&
      tipToIndexMcp > palmScale * 0.58 &&
      tipToMiddleMcp > palmScale * 0.62 &&
      tipToIndexPip > palmScale * 0.42
    );
  }

  const tipDist = dist2D(tip, wrist, aspect);
  const pipDist = dist2D(pip, wrist, aspect);
  if (mcpId !== undefined) {
    const mcp = lms[mcpId];
    const tipToMcp = dist2D(tip, mcp, aspect);
    const pipToMcp = dist2D(pip, mcp, aspect);
    return tipDist > pipDist * 1.1 && tipDist > palmScale * 0.88 && tipToMcp > pipToMcp * 1.15;
  }
  return tipDist > pipDist * 1.12 && tipDist > palmScale * 0.85;
}

function classifySingleHand(
  lms: NormalizedLandmark[],
  palmScale: number,
  wasPinching: boolean,
  aspect = 1
): {
  behavior: HandBehavior;
  extended: boolean[];
  extendedNonThumb: number;
  pinchRatio: number;
  spread: number;
  handCode: number | null;
} {
  const extended = FINGER_TIPS.map((f) =>
    isFingerExtended(lms, f.id, f.pip, palmScale, aspect, f.mcp)
  );
  let thumbExt = extended[0];
  const [, indexExt, middleExt, ringExt, pinkyExt] = extended;
  const extendedNonThumb =
    (indexExt ? 1 : 0) + (middleExt ? 1 : 0) + (ringExt ? 1 : 0) + (pinkyExt ? 1 : 0);

  // Extra fist stability guard: if all 4 fingers are curled and the thumb isn't decisively clear
  // of the index knuckle, treat it as a clean Closed Fist (#10) so 20 & 21–27 lock reliably.
  if (extendedNonThumb === 0 && thumbExt) {
    const thumbToIndexMcp = dist2D(lms[4], lms[5], aspect);
    const thumbToMiddleMcp = dist2D(lms[4], lms[9], aspect);
    const thumbToPinky = dist2D(lms[4], lms[17], aspect);
    const ipToPinky = dist2D(lms[3], lms[17], aspect);
    if (
      thumbToIndexMcp < palmScale * 0.62 ||
      thumbToMiddleMcp < palmScale * 0.72 ||
      thumbToPinky < ipToPinky * 1.14
    ) {
      thumbExt = false;
      extended[0] = false;
    }
  }

  const handCode = encodeSingleHand(thumbExt, indexExt, middleExt, ringExt, pinkyExt);

  const pinchDist = dist2D(lms[4], lms[8], aspect);
  const pinchRatio = pinchDist / Math.max(0.05, palmScale);

  const pinchEnter = 0.34;
  const pinchExit = 0.45;
  const isPinching = pinchRatio < (wasPinching ? pinchExit : pinchEnter);

  const spread = dist2D(lms[8], lms[20], aspect) / Math.max(0.05, palmScale);

  if (extendedNonThumb === 0 && !thumbExt) {
    return { behavior: 'fist-mute', extended, extendedNonThumb, pinchRatio, spread, handCode };
  }
  if (extendedNonThumb === 0 && dist2D(lms[8], lms[0], aspect) < palmScale * 1.08 && !thumbExt) {
    return { behavior: 'fist-mute', extended, extendedNonThumb, pinchRatio, spread, handCode };
  }
  if (isPinching && (middleExt || ringExt || !indexExt || pinchRatio < 0.3)) {
    return { behavior: 'pinch-morph', extended, extendedNonThumb, pinchRatio, spread, handCode };
  }
  if (indexExt && middleExt && !ringExt && !pinkyExt) {
    return { behavior: 'peace-sustain', extended, extendedNonThumb, pinchRatio, spread, handCode };
  }
  if (indexExt && !middleExt && !ringExt && !pinkyExt) {
    return { behavior: 'point-solo', extended, extendedNonThumb, pinchRatio, spread, handCode };
  }
  return { behavior: 'open-strum', extended, extendedNonThumb, pinchRatio, spread, handCode };
}

function resolveHandSide(
  rawLabel: string | undefined,
  wristX: number,
  mirrored: boolean,
  swapHands: boolean
): HandSide {
  let side: HandSide;
  if (rawLabel === 'Left' || rawLabel === 'Right') {
    // MediaPipe front-camera labels are anatomically mirrored relative to the raw frame;
    // when previewing mirrored selfie video, invert so the user's real left hand = 'left'.
    const mpIsLeft = rawLabel === 'Left';
    side = (mirrored ? !mpIsLeft : mpIsLeft) ? 'left' : 'right';
  } else {
    // Fallback by screen half when handedness metadata is unavailable
    side = wristX < 0.5 ? 'left' : 'right';
  }
  if (swapHands) {
    return side === 'left' ? 'right' : 'left';
  }
  return side;
}

export class HandBehaviorAnalyzer {
  private fingers: Map<string, FingerState> = new Map();
  private hands: Map<number, HandState> = new Map();
  private lastWirePluckMs: Map<number, number> = new Map();
  private lastTimestampMs = 0;

  // Stability tracking for Finger Code mode (prevents mid-transition misfires & single-frame drops)
  private pendingCode: number | null = null;
  private pendingCodeStartMs = 0;
  private firedCode: number | null = null;
  private lastValidCodeMs = -1e9;

  public reset(): void {
    this.fingers.clear();
    this.hands.clear();
    this.lastWirePluckMs.clear();
    this.lastTimestampMs = 0;
    this.pendingCode = null;
    this.pendingCodeStartMs = 0;
    this.firedCode = null;
    this.lastValidCodeMs = -1e9;
  }

  public analyze(
    multiHandLandmarks: NormalizedLandmark[][],
    timestampMs: number,
    config: AnalyzerConfig
  ): HandAnalysisFrame {
    const dtSec =
      this.lastTimestampMs > 0
        ? clamp((timestampMs - this.lastTimestampMs) / 1000, 0.008, 0.12)
        : 1 / 30;
    this.lastTimestampMs = timestampMs;

    const lanes = config.orderedWireIndices;
    const laneCount = lanes.length;

    if (!multiHandLandmarks.length || laneCount === 0) {
      this.hands.forEach((h, key) => {
        if (timestampMs - h.lastSeenMs > 280) this.hands.delete(key);
      });
      this.fingers.forEach((f, key) => {
        if (timestampMs - f.lastSeenMs > 220) this.fingers.delete(key);
      });
      this.pendingCode = null;
      this.firedCode = null;
      return {
        handsDetected: 0,
        primaryBehavior: 'none',
        behaviorLabel: BEHAVIOR_LABELS.none,
        fingerCountExtended: 0,
        pinchRatio: 1,
        palmY: 0.5,
        handSpread: 0,
        hubForceN: 0,
        isDrivingForce: false,
        toggleSustain: false,
        triggerMute: false,
        fingertips: [],
        pluckEvents: [],
        triggeredLanes: [],
        pinchBridge: null,
        handSummaries: [],
        leftCode: null,
        rightCode: null,
        activeFingerCodeNumber: null,
        activeFingerFormula: null,
      };
    }

    const fingertips: FingertipTelemetry[] = [];
    const pluckEvents: PluckEvent[] = [];
    const triggeredLanes: number[] = [];
    const handSummaries: HandPoseSummary[] = [];

    let primaryBehavior: HandBehavior = 'none';
    let bestPinchRatio = 1.5;
    let totalExtended = 0;
    let maxSpread = 0;
    let primaryPalmY = 0.5;
    let drivingForce = false;
    let targetHubForceN = 0;
    let toggleSustain = false;
    let triggerMute = false;
    let pinchBridge: HandAnalysisFrame['pinchBridge'] = null;

    let leftCode: number | null = null;
    let rightCode: number | null = null;
    let activeFingerCodeNumber: number | null = null;
    let activeFingerFormula: string | null = null;

    const sens = clamp(config.sensitivity, 0.5, 1.8);
    const flickSpeedThreshold = 0.98 / sens;
    const flickVyThreshold = 0.62 / sens;
    const sweepSpeedMin = 0.13 / sens;
    const seenHandKeys = new Set<number>();

    const swapHands = Boolean(config.swapHands);
    const aspect = config.aspectRatio && config.aspectRatio > 0.2 ? config.aspectRatio : 1;

    // When two hands are visible simultaneously (e.g. strings 21–27), compute each wrist's X
    // so the leftmost hand on screen is reliably 'left' and rightmost is 'right',
    // immune to MediaPipe flipping handedness on a closed fist.
    const twoHandSides = new Map<number, HandSide>();
    if (multiHandLandmarks.length === 2 && multiHandLandmarks[0]?.length >= 21 && multiHandLandmarks[1]?.length >= 21) {
      const wx0 = config.mirrored ? 1 - multiHandLandmarks[0][0].x : multiHandLandmarks[0][0].x;
      const wx1 = config.mirrored ? 1 - multiHandLandmarks[1][0].x : multiHandLandmarks[1][0].x;
      if (Math.abs(wx0 - wx1) > 0.04) {
        const flipOrder = Boolean(config.unmirroredView) !== swapHands;
        const zeroIsLeft = wx0 < wx1 ? !flipOrder : flipOrder;
        twoHandSides.set(0, zeroIsLeft ? 'left' : 'right');
        twoHandSides.set(1, zeroIsLeft ? 'right' : 'left');
      }
    }

    for (let handIndex = 0; handIndex < multiHandLandmarks.length; handIndex++) {
      const lms = multiHandLandmarks[handIndex];
      if (!lms || lms.length < 21) continue;
      seenHandKeys.add(handIndex);

      let hs = this.hands.get(handIndex);
      if (!hs) {
        hs = {
          pinching: false,
          lastBehavior: 'none',
          peaceStartMs: null,
          peaceFired: false,
          fistStartMs: null,
          fistFired: false,
          smoothForce: 0,
          lastSeenMs: timestampMs,
        };
        this.hands.set(handIndex, hs);
      }
      hs.lastSeenMs = timestampMs;

      const palmScale = Math.max(0.06, dist2D(lms[0], lms[9], aspect));
      const palmY = (lms[0].y + lms[9].y) * 0.5;
      if (handIndex === 0) primaryPalmY = palmY;

      const { behavior, extended, extendedNonThumb, pinchRatio, spread, handCode } =
        classifySingleHand(lms, palmScale, hs.pinching, aspect);
      hs.pinching = behavior === 'pinch-morph';
      hs.lastBehavior = behavior;

      const wristX = config.mirrored ? 1 - lms[0].x : lms[0].x;
      const wristY = lms[0].y;
      const rawSide = config.handednessLabels?.[handIndex];
      const side =
        twoHandSides.get(handIndex) ?? resolveHandSide(rawSide, wristX, config.mirrored, swapHands);

      if (side === 'left' && leftCode === null) {
        leftCode = handCode;
      } else if (side === 'right' && rightCode === null) {
        rightCode = handCode;
      } else if (leftCode === null) {
        leftCode = handCode;
      } else if (rightCode === null) {
        rightCode = handCode;
      }

      handSummaries.push({
        handIndex,
        side,
        code: handCode,
        codeLabel: handCode !== null ? SINGLE_HAND_CODE_LABELS[handCode] : '—',
        wristX,
        wristY,
      });

      if (pinchRatio < bestPinchRatio) bestPinchRatio = pinchRatio;
      if (spread > maxSpread) maxSpread = spread;
      totalExtended += extendedNonThumb + (extended[0] ? 1 : 0);

      // Build fingertip telemetry for both modes
      const laneWidth = (1 - LANE_MARGIN_X * 2) / Math.max(1, laneCount);
      for (let fIdx = 0; fIdx < FINGER_TIPS.length; fIdx++) {
        const meta = FINGER_TIPS[fIdx];
        const lm = lms[meta.id];
        const mx = config.mirrored ? 1 - lm.x : lm.x;
        const my = lm.y;

        const key = `${handIndex}:${meta.id}`;
        const prev = this.fingers.get(key);
        let laneIndex = xToLaneIndex(mx, laneCount);
        if (prev && prev.prevLane !== laneIndex) {
          const prevCenter = laneIndexToX(prev.prevLane, laneCount);
          if (Math.abs(mx - prevCenter) < laneWidth * (0.5 + LANE_HYSTERESIS_RATIO)) {
            laneIndex = prev.prevLane;
          }
        }
        const wireIndex = lanes[laneIndex];

        let vx = 0;
        let vy = 0;
        if (prev) {
          const dx = mx - prev.prevX;
          const dy = my - prev.prevY;
          const rawVx = Math.abs(dx) < MICRO_JITTER_DEADZONE ? 0 : dx / dtSec;
          const rawVy = Math.abs(dy) < MICRO_JITTER_DEADZONE ? 0 : dy / dtSec;
          vx = prev.vx * 0.2 + rawVx * 0.8;
          vy = prev.vy * 0.2 + rawVy * 0.8;
        }
        const speed = Math.hypot(vx, vy);
        const isExt = extended[fIdx];

        let canPluck = false;
        if (config.mode === 'pluck') {
          if (behavior === 'point-solo') {
            canPluck = meta.name === 'index';
          } else if (behavior === 'open-strum') {
            canPluck = isExt && meta.name !== 'thumb';
          }

          if (canPluck && prev && prev.prevLane !== laneIndex && speed >= sweepSpeedMin) {
            const step = laneIndex > prev.prevLane ? 1 : -1;
            let count = 0;
            for (
              let l = prev.prevLane + step;
              step > 0 ? l <= laneIndex : l >= laneIndex;
              l += step
            ) {
              if (count >= MAX_PLUCKS_PER_SWEEP) break;
              if (l < 0 || l >= laneCount) continue;
              const wIdx = lanes[l];
              const lastMs = this.lastWirePluckMs.get(wIdx) ?? -1e9;
              if (timestampMs - lastMs >= WIRE_COOLDOWN_MS) {
                this.lastWirePluckMs.set(wIdx, timestampMs);
                const vel = clamp(0.35 + speed * sens * 0.26, 0.35, 0.95);
                pluckEvents.push({ wireIndex: wIdx, velocity: vel, handIndex, fingerId: meta.id });
                triggeredLanes.push(l);
                count++;
              }
            }
          } else if (
            canPluck &&
            prev &&
            speed >= flickSpeedThreshold &&
            Math.abs(vy) >= flickVyThreshold &&
            timestampMs - prev.lastFlickMs >= FLICK_COOLDOWN_MS
          ) {
            const lastMs = this.lastWirePluckMs.get(wireIndex) ?? -1e9;
            if (timestampMs - lastMs >= WIRE_COOLDOWN_MS) {
              this.lastWirePluckMs.set(wireIndex, timestampMs);
              prev.lastFlickMs = timestampMs;
              const vel = clamp(0.45 + speed * sens * 0.24, 0.45, 0.96);
              pluckEvents.push({ wireIndex, velocity: vel, handIndex, fingerId: meta.id });
              triggeredLanes.push(laneIndex);
            }
          }
        } else {
          // Finger Code mode highlights extended digits brightly
          canPluck = isExt;
        }

        this.fingers.set(key, {
          prevX: mx,
          prevY: my,
          vx,
          vy,
          prevLane: laneIndex,
          lastFlickMs: prev ? prev.lastFlickMs : -1e9,
          lastSeenMs: timestampMs,
        });

        fingertips.push({
          handIndex,
          fingerId: meta.id,
          name: meta.name,
          x: mx,
          y: my,
          vx,
          vy,
          speed,
          wireIndex,
          laneIndex,
          extended: isExt,
          active: canPluck,
        });
      }

      if (config.mode === 'pluck') {
        if (behavior === 'peace-sustain') {
          if (hs.peaceStartMs === null) {
            hs.peaceStartMs = timestampMs;
          } else if (!hs.peaceFired && timestampMs - hs.peaceStartMs >= PEACE_HOLD_MS) {
            toggleSustain = true;
            hs.peaceFired = true;
          }
        } else {
          hs.peaceStartMs = null;
          hs.peaceFired = false;
        }

        if (behavior === 'fist-mute') {
          if (hs.fistStartMs === null) {
            hs.fistStartMs = timestampMs;
          } else if (!hs.fistFired && timestampMs - hs.fistStartMs >= FIST_HOLD_MS) {
            triggerMute = true;
            hs.fistFired = true;
          }
        } else {
          hs.fistStartMs = null;
          hs.fistFired = false;
        }

        if (behavior === 'pinch-morph') {
          const tightness = clamp((0.46 - pinchRatio) / 0.34, 0, 1);
          const verticalPull = clamp((palmY - 0.18) / 0.65, 0, 1);
          const rawForce = (tightness * 0.68 + verticalPull * 0.32) * 30;
          hs.smoothForce = hs.smoothForce * 0.45 + rawForce * 0.55;
          if (hs.smoothForce > targetHubForceN) targetHubForceN = hs.smoothForce;
          drivingForce = true;

          const mx1 = config.mirrored ? 1 - lms[4].x : lms[4].x;
          const mx2 = config.mirrored ? 1 - lms[8].x : lms[8].x;
          pinchBridge = { x1: mx1, y1: lms[4].y, x2: mx2, y2: lms[8].y, ratio: pinchRatio };
        } else {
          hs.smoothForce *= 0.68;
        }

        if (
          primaryBehavior === 'none' ||
          behavior === 'pinch-morph' ||
          behavior === 'fist-mute' ||
          behavior === 'peace-sustain' ||
          (primaryBehavior === 'open-strum' && behavior === 'point-solo')
        ) {
          primaryBehavior = behavior;
        }
      }
    }

    // Mode 2: Exact Left + Right Hand 27-String Finger Code Resolution
    if (config.mode === 'finger-code') {
      primaryBehavior = 'finger-code';
      const resolvedNum = resolveFingerCode(leftCode, rightCode);
      activeFingerCodeNumber = resolvedNum;

      if (resolvedNum !== null) {
        this.lastValidCodeMs = timestampMs;
        const entry = FINGER_CODE_TABLE[resolvedNum - 1];
        activeFingerFormula = entry ? entry.formula : null;

        if (this.pendingCode !== resolvedNum) {
          this.pendingCode = resolvedNum;
          this.pendingCodeStartMs = timestampMs;
        } else if (
          this.firedCode !== resolvedNum &&
          timestampMs - this.pendingCodeStartMs >= FINGER_CODE_HOLD_MS
        ) {
          this.firedCode = resolvedNum;
          const laneIdx = clamp(resolvedNum - 1, 0, laneCount - 1);
          const wireIdx = lanes[laneIdx];
          pluckEvents.push({ wireIndex: wireIdx, velocity: 0.84, handIndex: 0, fingerId: 8 });
          triggeredLanes.push(laneIdx);
        }
      } else if (timestampMs - this.lastValidCodeMs > FINGER_CODE_DROP_GRACE_MS) {
        this.pendingCode = null;
        this.firedCode = null;
      }
    }

    this.hands.forEach((_, key) => {
      if (!seenHandKeys.has(key)) this.hands.delete(key);
    });
    this.fingers.forEach((f, key) => {
      if (timestampMs - f.lastSeenMs > 220) this.fingers.delete(key);
    });

    const behaviorLabel =
      config.mode === 'finger-code'
        ? activeFingerCodeNumber !== null
          ? `String #${activeFingerCodeNumber}`
          : 'Show hand shape'
        : BEHAVIOR_LABELS[primaryBehavior];

    return {
      handsDetected: multiHandLandmarks.length,
      primaryBehavior,
      behaviorLabel,
      fingerCountExtended: totalExtended,
      pinchRatio: clamp(bestPinchRatio, 0, 2),
      palmY: primaryPalmY,
      handSpread: maxSpread,
      hubForceN: Math.round(clamp(targetHubForceN, 0, 30) * 2) / 2,
      isDrivingForce: drivingForce,
      toggleSustain,
      triggerMute,
      fingertips,
      pluckEvents,
      triggeredLanes,
      pinchBridge,
      handSummaries,
      leftCode,
      rightCode,
      activeFingerCodeNumber,
      activeFingerFormula,
    };
  }
}
