import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FINGER_CODE_TABLE,
  HandBehaviorAnalyzer,
  NormalizedLandmark,
  encodeSingleHand,
  laneIndexToX,
  resolveFingerCode,
  xToLaneIndex,
} from './handAnalyzer';

function makeHand(opts: {
  xOffset?: number;
  yOffset?: number;
  thumbExt?: boolean;
  indexExt?: boolean;
  middleExt?: boolean;
  ringExt?: boolean;
  pinkyExt?: boolean;
  pinch?: boolean;
}): NormalizedLandmark[] {
  const ox = opts.xOffset ?? 0.5;
  const oy = opts.yOffset ?? 0.65;
  const lms: NormalizedLandmark[] = new Array(21).fill(null).map(() => ({ x: ox, y: oy, z: 0 }));

  // Wrist & MCP arch (palm scale ~ 0.16)
  lms[0] = { x: ox, y: oy, z: 0 };
  lms[1] = { x: ox - 0.04, y: oy - 0.04, z: 0 };
  lms[2] = { x: ox - 0.07, y: oy - 0.08, z: 0 };
  lms[5] = { x: ox - 0.05, y: oy - 0.15, z: 0 };
  lms[9] = { x: ox, y: oy - 0.16, z: 0 };
  lms[13] = { x: ox + 0.05, y: oy - 0.15, z: 0 };
  lms[17] = { x: ox + 0.09, y: oy - 0.13, z: 0 };

  if (opts.pinch) {
    lms[3] = { x: ox - 0.08, y: oy - 0.14, z: 0 };
    lms[4] = { x: ox - 0.06, y: oy - 0.22, z: 0 };
  } else if (opts.thumbExt) {
    lms[3] = { x: ox - 0.11, y: oy - 0.11, z: 0 };
    lms[4] = { x: ox - 0.16, y: oy - 0.14, z: 0 };
  } else {
    lms[3] = { x: ox - 0.04, y: oy - 0.11, z: 0 };
    lms[4] = { x: ox + 0.0, y: oy - 0.11, z: 0 };
  }

  const placeFinger = (mcp: number, pip: number, dip: number, tip: number, dx: number, ext: boolean) => {
    const base = lms[mcp];
    if (ext) {
      lms[pip] = { x: base.x + dx * 0.2, y: base.y - 0.07, z: 0 };
      lms[dip] = { x: base.x + dx * 0.4, y: base.y - 0.13, z: 0 };
      lms[tip] = { x: base.x + dx * 0.6, y: base.y - 0.19, z: 0 };
    } else {
      lms[pip] = { x: base.x, y: base.y - 0.03, z: 0 };
      lms[dip] = { x: base.x, y: base.y + 0.02, z: 0 };
      lms[tip] = { x: base.x, y: base.y + 0.05, z: 0 };
    }
  };

  placeFinger(5, 6, 7, 8, -0.02, !!opts.indexExt);
  placeFinger(9, 10, 11, 12, 0, !!opts.middleExt);
  placeFinger(13, 14, 15, 16, 0.02, !!opts.ringExt);
  placeFinger(17, 18, 19, 20, 0.04, !!opts.pinkyExt);

  if (opts.pinch) {
    lms[6] = { x: ox - 0.055, y: oy - 0.19, z: 0 };
    lms[7] = { x: ox - 0.055, y: oy - 0.21, z: 0 };
    lms[8] = { x: ox - 0.055, y: oy - 0.225, z: 0 };
  }

  return lms;
}

const WIRES_27 = Array.from({ length: 27 }, (_, i) => i);

test('lane mapping round-trips smoothly within frame margins', () => {
  for (let i = 0; i < 12; i++) {
    const x = laneIndexToX(i, 12);
    assert.equal(xToLaneIndex(x, 12), i);
  }
});

test('open-hand horizontal sweep triggers velocity-scaled string plucks', () => {
  const analyzer = new HandBehaviorAnalyzer();
  const cfg = { mode: 'pluck' as const, mirrored: false, sensitivity: 1, orderedWireIndices: WIRES_27 };

  const f1 = analyzer.analyze(
    [makeHand({ xOffset: 0.25, thumbExt: true, indexExt: true, middleExt: true, ringExt: true, pinkyExt: true })],
    1000,
    cfg
  );
  assert.equal(f1.primaryBehavior, 'open-strum');
  assert.equal(f1.pluckEvents.length, 0);

  const f2 = analyzer.analyze(
    [makeHand({ xOffset: 0.45, thumbExt: true, indexExt: true, middleExt: true, ringExt: true, pinkyExt: true })],
    1050,
    cfg
  );
  assert.ok(f2.pluckEvents.length > 0, 'sweeping across lanes should emit pluck events');
  assert.ok(f2.pluckEvents[0].velocity >= 0.3 && f2.pluckEvents[0].velocity <= 1.0);
});

test('pinch gesture drives continuous hub-press force', () => {
  const analyzer = new HandBehaviorAnalyzer();
  const cfg = { mode: 'pluck' as const, mirrored: false, sensitivity: 1, orderedWireIndices: WIRES_27 };

  const f1 = analyzer.analyze(
    [makeHand({ pinch: true, middleExt: true, ringExt: true, yOffset: 0.72 })],
    1000,
    cfg
  );
  assert.equal(f1.primaryBehavior, 'pinch-morph');
  assert.equal(f1.isDrivingForce, true);
  assert.ok(f1.hubForceN > 0 && f1.hubForceN <= 30);
});

test('peace sign toggles sustain once per hold and fist mutes once per hold', () => {
  const analyzer = new HandBehaviorAnalyzer();
  const cfg = { mode: 'pluck' as const, mirrored: false, sensitivity: 1, orderedWireIndices: WIRES_27 };

  const p0 = analyzer.analyze([makeHand({ indexExt: true, middleExt: true })], 1000, cfg);
  assert.equal(p0.primaryBehavior, 'peace-sustain');
  assert.equal(p0.toggleSustain, false);

  const p1 = analyzer.analyze([makeHand({ indexExt: true, middleExt: true })], 1360, cfg);
  assert.equal(p1.toggleSustain, true);

  const p2 = analyzer.analyze([makeHand({ indexExt: true, middleExt: true })], 1500, cfg);
  assert.equal(p2.toggleSustain, false, 'holding peace sign should not re-trigger');

  const m0 = analyzer.analyze([makeHand({})], 1600, cfg);
  assert.equal(m0.primaryBehavior, 'fist-mute');
  assert.equal(m0.triggerMute, false);

  const m1 = analyzer.analyze([makeHand({})], 1920, cfg);
  assert.equal(m1.triggerMute, true);

  const m2 = analyzer.analyze([makeHand({})], 2100, cfg);
  assert.equal(m2.triggerMute, false, 'holding fist should not re-trigger');
});

test('pointing index isolates solo finger selection', () => {
  const analyzer = new HandBehaviorAnalyzer();
  const cfg = { mode: 'pluck' as const, mirrored: false, sensitivity: 1, orderedWireIndices: WIRES_27 };

  const f = analyzer.analyze([makeHand({ indexExt: true })], 1000, cfg);
  assert.equal(f.primaryBehavior, 'point-solo');
  const activeNames = f.fingertips.filter((t) => t.active).map((t) => t.name);
  assert.deepEqual(activeNames, ['index']);
});

test('micro-jitter around a lane boundary does not trigger phantom plucks', () => {
  const analyzer = new HandBehaviorAnalyzer();
  const cfg = { mode: 'pluck' as const, mirrored: false, sensitivity: 1, orderedWireIndices: WIRES_27 };

  analyzer.analyze([makeHand({ xOffset: 0.5, indexExt: true })], 1000, cfg);
  const f2 = analyzer.analyze([makeHand({ xOffset: 0.502, indexExt: true })], 1030, cfg);
  const f3 = analyzer.analyze([makeHand({ xOffset: 0.499, indexExt: true })], 1060, cfg);
  assert.equal(f2.pluckEvents.length, 0);
  assert.equal(f3.pluckEvents.length, 0);
});

test('encodeSingleHand matches all 10 single-hand patterns exactly', () => {
  assert.equal(encodeSingleHand(false, true, false, false, false), 1);
  assert.equal(encodeSingleHand(false, true, true, false, false), 2);
  assert.equal(encodeSingleHand(false, true, true, true, false), 3);
  assert.equal(encodeSingleHand(false, true, true, true, true), 4);
  assert.equal(encodeSingleHand(true, true, true, true, true), 5);
  assert.equal(encodeSingleHand(true, false, false, false, false), 6);
  assert.equal(encodeSingleHand(true, true, false, false, false), 7);
  assert.equal(encodeSingleHand(true, true, true, false, false), 8);
  assert.equal(encodeSingleHand(true, true, true, true, false), 9);
  assert.equal(encodeSingleHand(false, false, false, false, false), 10);
});

test('resolveFingerCode maps all 27 table entries accurately', () => {
  assert.equal(FINGER_CODE_TABLE.length, 27);
  for (const row of FINGER_CODE_TABLE) {
    assert.equal(resolveFingerCode(row.leftCode, row.rightCode), row.number);
  }
  // Beyond 27 (e.g., Fist + 8) is inactive
  assert.equal(resolveFingerCode(10, 8), null);
  assert.equal(resolveFingerCode(null, null), null);
});

test('finger-code mode triggers strings 1, 16, and 27 with hold stability', () => {
  const analyzer = new HandBehaviorAnalyzer();
  const baseCfg = { mode: 'finger-code' as const, mirrored: false, sensitivity: 1, orderedWireIndices: WIRES_27 };

  // String #1: Left Index open, Right inactive
  const cfgL = { ...baseCfg, handednessLabels: ['Left'] };
  const s1a = analyzer.analyze([makeHand({ indexExt: true })], 1000, cfgL);
  assert.equal(s1a.activeFingerCodeNumber, 1);
  assert.equal(s1a.pluckEvents.length, 0);
  const s1b = analyzer.analyze([makeHand({ indexExt: true })], 1120, cfgL);
  assert.deepEqual(s1b.pluckEvents.map((e) => e.wireIndex), [0]);
  const s1c = analyzer.analyze([makeHand({ indexExt: true })], 1250, cfgL);
  assert.equal(s1c.pluckEvents.length, 0, 'holding same shape should not re-trigger');

  // String #16: Left inactive, Right Thumb only (10 + 6 = 16 -> wireIndex 15)
  const cfgR = { ...baseCfg, handednessLabels: ['Right'] };
  analyzer.analyze([makeHand({ thumbExt: true })], 1400, cfgR);
  const s16 = analyzer.analyze([makeHand({ thumbExt: true })], 1510, cfgR);
  assert.equal(s16.activeFingerCodeNumber, 16);
  assert.deepEqual(s16.pluckEvents.map((e) => e.wireIndex), [15]);

  // String #27: Left Fist (10) + Right Thumb + Index (7) => 20 + 7 = 27 -> wireIndex 26
  const cfgBoth = { ...baseCfg, handednessLabels: ['Left', 'Right'] };
  analyzer.analyze([makeHand({}), makeHand({ thumbExt: true, indexExt: true })], 1700, cfgBoth);
  const s27 = analyzer.analyze([makeHand({}), makeHand({ thumbExt: true, indexExt: true })], 1820, cfgBoth);
  assert.equal(s27.activeFingerCodeNumber, 27);
  assert.equal(s27.activeFingerFormula, '20 + 7');
  assert.deepEqual(s27.pluckEvents.map((e) => e.wireIndex), [26]);
});

test('strings 20–27 recognize relaxed fists, swapped MediaPipe labels, and 16:9 aspect ratio', () => {
  const analyzer = new HandBehaviorAnalyzer();
  const baseCfg = {
    mode: 'finger-code' as const,
    mirrored: false,
    aspectRatio: 16 / 9,
    sensitivity: 1,
    orderedWireIndices: WIRES_27,
  };

  // Relaxed fist where thumb rests close to index MCP (used to falsely trigger #6 instead of #10!)
  const makeRelaxedFist = (ox: number) => {
    const h = makeHand({ xOffset: ox });
    h[3] = { x: ox - 0.055, y: 0.65 - 0.12, z: 0 };
    h[4] = { x: ox - 0.08, y: 0.65 - 0.16, z: 0 }; // near index MCP (ox - 0.05, 0.50)
    return h;
  };

  // String #20: Right hand relaxed closed fist alone
  const cfgR = { ...baseCfg, handednessLabels: ['Right'] };
  analyzer.analyze([makeRelaxedFist(0.62)], 1000, cfgR);
  const s20 = analyzer.analyze([makeRelaxedFist(0.62)], 1070, cfgR);
  assert.equal(s20.activeFingerCodeNumber, 20);
  assert.deepEqual(s20.pluckEvents.map((e) => e.wireIndex), [19]);

  // String #21–27: Even when MediaPipe mislabels both hands as 'Right', leftmost wrist = Left Fist (10)
  const cfgWrongLabels = { ...baseCfg, handednessLabels: ['Right', 'Right'] };
  // String #21: Left relaxed fist (x=0.30) + Right index (x=0.70)
  analyzer.analyze([makeRelaxedFist(0.30), makeHand({ xOffset: 0.70, indexExt: true })], 1200, cfgWrongLabels);
  const s21 = analyzer.analyze([makeRelaxedFist(0.30), makeHand({ xOffset: 0.70, indexExt: true })], 1270, cfgWrongLabels);
  assert.equal(s21.activeFingerCodeNumber, 21);
  assert.deepEqual(s21.pluckEvents.map((e) => e.wireIndex), [20]);

  // String #25: Left relaxed fist (x=0.30) + Right all 5 open (x=0.70)
  analyzer.analyze(
    [makeRelaxedFist(0.30), makeHand({ xOffset: 0.70, thumbExt: true, indexExt: true, middleExt: true, ringExt: true, pinkyExt: true })],
    1400,
    cfgWrongLabels
  );
  const s25 = analyzer.analyze(
    [makeRelaxedFist(0.30), makeHand({ xOffset: 0.70, thumbExt: true, indexExt: true, middleExt: true, ringExt: true, pinkyExt: true })],
    1470,
    cfgWrongLabels
  );
  assert.equal(s25.activeFingerCodeNumber, 25);
  assert.deepEqual(s25.pluckEvents.map((e) => e.wireIndex), [24]);
});
