import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Camera,
  FlipHorizontal2,
  Hand,
  HelpCircle,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { WireMember } from '../engine/tensegrity';
import { MattakokilaSynth } from '../audio/synthEngine';
import {
  CameraPlayMode,
  FINGER_CODE_TABLE,
  HandAnalysisFrame,
  HandBehavior,
  HandBehaviorAnalyzer,
  SINGLE_HAND_CODE_LABELS,
  laneIndexToX,
} from '../vision/handAnalyzer';
import { DualHandThumbnail, SingleHandSvg } from './HandCodeVisualizer';

const WASM_CDN_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

const HAND_BONES: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],       // Index
  [5, 9], [9, 10], [10, 11], [11, 12],  // Middle
  [9, 13], [13, 14], [14, 15], [15, 16],// Ring
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20], // Pinky + palm
];

type VideoWithRVFC = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: () => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

// Module-level singleton cache so re-opening Live Camera skips WASM/model download & init
let cachedLandmarkerPromise: Promise<HandLandmarker> | null = null;
let globalLastDetectTs = 0;

function getOrCreateHandLandmarker(): Promise<HandLandmarker> {
  if (cachedLandmarkerPromise) return cachedLandmarkerPromise;
  cachedLandmarkerPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks(WASM_CDN_URL);
    try {
      return await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: HAND_MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.38,
        minHandPresenceConfidence: 0.38,
        minTrackingConfidence: 0.35,
      });
    } catch {
      return await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: HAND_MODEL_URL,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: 0.38,
        minHandPresenceConfidence: 0.38,
        minTrackingConfidence: 0.35,
      });
    }
  })().catch((err) => {
    cachedLandmarkerPromise = null;
    throw err;
  });
  return cachedLandmarkerPromise;
}

interface CameraPlayPanelProps {
  wires: WireMember[];
  synth: MattakokilaSynth;
  isDay: boolean;
  sustainOn: boolean;
  mode: CameraPlayMode;
  onModeChange: (mode: CameraPlayMode) => void;
  onClose: () => void;
  onPluckWire: (wireIndex: number, velocity: number) => void;
  onPressForceChange: (forceN: number) => void;
  onToggleSustain: () => void;
  onMuteAll: () => void;
  onStrumChord: () => void;
  /** Floating transparent 3D Mattakokilā object rendered directly over the live camera. */
  children?: ReactNode;
}

type TrackerStatus = 'initializing' | 'active' | 'error';

function getCoverTransform(
  videoW: number,
  videoH: number,
  canvasW: number,
  canvasH: number
): { scaleX: number; scaleY: number; offsetX: number; offsetY: number } {
  if (videoW <= 0 || videoH <= 0 || canvasW <= 0 || canvasH <= 0) {
    return { scaleX: canvasW, scaleY: canvasH, offsetX: 0, offsetY: 0 };
  }
  const vidAspect = videoW / videoH;
  const viewAspect = canvasW / canvasH;
  if (vidAspect > viewAspect) {
    const drawH = canvasH;
    const drawW = drawH * vidAspect;
    return { scaleX: drawW, scaleY: drawH, offsetX: (canvasW - drawW) * 0.5, offsetY: 0 };
  }
  const drawW = canvasW;
  const drawH = drawW / vidAspect;
  return { scaleX: drawW, scaleY: drawH, offsetX: 0, offsetY: (canvasH - drawH) * 0.5 };
}

export default function CameraPlayPanel({
  wires,
  synth,
  isDay,
  sustainOn,
  mode,
  onModeChange,
  onClose,
  onPluckWire,
  onPressForceChange,
  onToggleSustain,
  onMuteAll,
  onStrumChord,
  children,
}: CameraPlayPanelProps) {
  const videoRef = useRef<VideoWithRVFC | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const analyzerRef = useRef<HandBehaviorAnalyzer>(new HandBehaviorAnalyzer());
  const laneGlowRef = useRef<Float32Array>(new Float32Array(128));
  const lastDrivingForceRef = useRef<boolean>(false);
  const lastForceSentRef = useRef<number>(-1);
  const lastForceSentMsRef = useRef<number>(0);
  const lastNoteRef = useRef<{ note: string; velPct: number; stringNum: number } | null>(null);
  const lastAnalysisRef = useRef<HandAnalysisFrame | null>(null);
  const lastLandmarksRef = useRef<Array<Array<{ x: number; y: number; z: number }>>>([]);
  const flashTimerRef = useRef<number | null>(null);

  const [status, setStatus] = useState<TrackerStatus>('initializing');
  const [statusText, setStatusText] = useState('Opening camera…');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const [mirrored, setMirrored] = useState(true);
  const [swapHands, setSwapHands] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [sensitivity, setSensitivity] = useState(1.1);

  const [handsDetected, setHandsDetected] = useState(0);
  const [behavior, setBehavior] = useState<HandBehavior>('none');
  const [behaviorLabel, setBehaviorLabel] = useState('Waiting for hand');
  const [extendedCount, setExtendedCount] = useState(0);
  const [liveForceN, setLiveForceN] = useState(0);
  const [leftCode, setLeftCode] = useState<number | null>(null);
  const [rightCode, setRightCode] = useState<number | null>(null);
  const [activeCodeNum, setActiveCodeNum] = useState<number | null>(null);
  const [activeFormula, setActiveFormula] = useState<string | null>(null);
  const [lastTriggered, setLastTriggered] = useState<{
    note: string;
    velPct: number;
    stringNum: number;
  } | null>(null);
  const [actionFlash, setActionFlash] = useState<string | null>(null);
  const [hoveredGuideNum, setHoveredGuideNum] = useState<number | null>(null);

  // Pitch-ordered wires left-to-right across the entire screen
  const orderedWires = useMemo(
    () => [...wires].sort((a, b) => a.baseFreqHz - b.baseFreqHz || a.index - b.index),
    [wires]
  );

  const orderedWireIndices = useMemo(() => orderedWires.map((w) => w.index), [orderedWires]);

  const wirePosByIndex = useMemo(() => {
    const map = new Map<number, { wire: WireMember; stringNum: number }>();
    orderedWires.forEach((w, idx) => map.set(w.index, { wire: w, stringNum: idx + 1 }));
    return map;
  }, [orderedWires]);

  // Pre-warm Karplus-Strong synthesis buffers in idle slices so first plucks have 0ms stall
  useEffect(() => {
    return synth.prewarmWires(wires);
  }, [synth, wires]);

  // Escape exits guide first, or exits full-screen camera mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (showGuide) {
          setShowGuide(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, showGuide]);

  const latestRef = useRef({
    mode,
    mirrored,
    swapHands,
    sensitivity,
    isDay,
    sustainOn,
    orderedWires,
    orderedWireIndices,
    wirePosByIndex,
    onPluckWire,
    onPressForceChange,
    onToggleSustain,
    onMuteAll,
  });
  latestRef.current = {
    mode,
    mirrored,
    swapHands,
    sensitivity,
    isDay,
    sustainOn,
    orderedWires,
    orderedWireIndices,
    wirePosByIndex,
    onPluckWire,
    onPressForceChange,
    onToggleSustain,
    onMuteAll,
  };

  const triggerActionFlash = useCallback((text: string) => {
    setActionFlash(text);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      setActionFlash(null);
    }, 1150);
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  useEffect(() => {
    analyzerRef.current.reset();
    laneGlowRef.current.fill(0);
    lastAnalysisRef.current = null;
    lastLandmarksRef.current = [];
    setActiveCodeNum(null);
    setActiveFormula(null);
    setLeftCode(null);
    setRightCode(null);
  }, [orderedWireIndices.length, mode]);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    let landmarker: HandLandmarker | null = null;
    let rafId = 0;
    let rvfcId = 0;
    let lastVideoTime = -1;
    let lastDetectEndMs = 0;
    let lastDetectCostMs = 16;
    let lastHudUpdateMs = 0;
    let lastFrameMs = performance.now();
    let newVideoFrameReady = false;
    const activeLanes = new Set<number>();
    const prevHud = {
      handsDetected: -1,
      behavior: '' as string,
      behaviorLabel: '',
      extendedCount: -1,
      liveForceN: -1,
      leftCode: null as number | null,
      rightCode: null as number | null,
      activeCodeNum: null as number | null,
      activeFormula: null as string | null,
      lastStringNum: -1,
    };

    async function boot() {
      setStatus('initializing');
      setErrorMessage(null);
      setStatusText('Opening camera…');

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus('error');
        setErrorMessage('Camera access is not supported in this browser.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 480 },
            height: { ideal: 270 },
            frameRate: { ideal: 30, max: 60 },
            facingMode: 'user',
          },
          audio: false,
        });
      } catch (err) {
        if (cancelled) {
          stream?.getTracks().forEach((t) => t.stop());
          return;
        }
        const name = err instanceof Error ? err.name : '';
        setStatus('error');
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setErrorMessage('Camera permission was denied. Allow camera access and retry.');
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setErrorMessage('No webcam was detected on this device.');
        } else {
          setErrorMessage('Could not start the camera stream.');
        }
        return;
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // Ignore interrupted play on immediate unmount
        }
      }

      if (cancelled) return;
      setStatusText(cachedLandmarkerPromise ? 'Resuming hand tracker…' : 'Starting hand tracker…');

      try {
        landmarker = await getOrCreateHandLandmarker();
      } catch {
        if (!cancelled) {
          setStatus('error');
          setErrorMessage('Could not load the hand-tracking model. Check your connection and retry.');
        }
        return;
      }

      if (cancelled) return;

      setStatus('active');
      analyzerRef.current.reset();

      const hasRVFC = Boolean(video && typeof video.requestVideoFrameCallback === 'function');
      const scheduleVideoFrame = () => {
        if (cancelled || !video || !hasRVFC || !video.requestVideoFrameCallback) return;
        rvfcId = video.requestVideoFrameCallback(() => {
          newVideoFrameReady = true;
          scheduleVideoFrame();
        });
      };
      if (hasRVFC) scheduleVideoFrame();

      const runDetection = (vid: VideoWithRVFC, nowMs: number) => {
        if (!landmarker || vid.readyState < 2) return;
        // Adaptive pacing so heavy WASM/WebGL inference never stalls rendering or audio
        const minCooldownMs = Math.max(22, Math.min(75, lastDetectCostMs * 0.45));
        if (nowMs - lastDetectEndMs < minCooldownMs) return;

        const ts = nowMs > globalLastDetectTs ? nowMs : globalLastDetectTs + 1;
        globalLastDetectTs = ts;

        const t0 = performance.now();
        let results;
        try {
          results = landmarker.detectForVideo(vid, ts);
        } catch {
          lastDetectEndMs = performance.now();
          return;
        }
        const t1 = performance.now();
        lastDetectCostMs = lastDetectCostMs * 0.65 + (t1 - t0) * 0.35;
        lastDetectEndMs = t1;

        const rawLandmarks = results?.landmarks ?? [];
        const rawHandedness = results?.handedness?.map((h) => h[0]?.categoryName) ?? [];

        const {
          mode: curMode,
          mirrored: curMirrored,
          swapHands: curSwap,
          sensitivity: curSens,
          sustainOn: curSustain,
          orderedWireIndices: lanes,
          wirePosByIndex: wMap,
          onPluckWire: pluckCb,
          onPressForceChange: forceCb,
          onToggleSustain: sustainCb,
          onMuteAll: muteCb,
        } = latestRef.current;

        const canvas = canvasRef.current;
        const cover = canvas
          ? getCoverTransform(vid.videoWidth, vid.videoHeight, canvas.width, canvas.height)
          : { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };
        const cw = canvas && canvas.width > 0 ? canvas.width : 1;
        const ch = canvas && canvas.height > 0 ? canvas.height : 1;

        const screenLandmarks = rawLandmarks.map((hand) =>
          hand.map((lm) => {
            const mx = curMirrored ? 1 - lm.x : lm.x;
            return {
              x: (mx * cover.scaleX + cover.offsetX) / cw,
              y: (lm.y * cover.scaleY + cover.offsetY) / ch,
              z: lm.z,
            };
          })
        );
        lastLandmarksRef.current = screenLandmarks;

        // Flip MediaPipe's raw webcam handedness label when viewing mirrored selfie preview,
        // so 'Left' always means the user's real left hand and 'Right' means their right hand.
        // Pass exact viewport aspectRatio (cw / ch) so all distance math is isotropic (no 16:9 squish).
        const correctedHandedness = curMirrored
          ? rawHandedness.map((lbl) => (lbl === 'Left' ? 'Right' : lbl === 'Right' ? 'Left' : lbl))
          : rawHandedness;

        const analysis = analyzerRef.current.analyze(screenLandmarks, ts, {
          mode: curMode,
          mirrored: false,
          swapHands: curSwap,
          unmirroredView: !curMirrored,
          aspectRatio: cw / ch,
          sensitivity: curSens,
          orderedWireIndices: lanes,
          handednessLabels: correctedHandedness,
        });
        lastAnalysisRef.current = analysis;

        const glows = laneGlowRef.current;
        if (analysis.pluckEvents.length > 0) {
          for (let i = 0; i < analysis.pluckEvents.length; i++) {
            const ev = analysis.pluckEvents[i];
            pluckCb(ev.wireIndex, ev.velocity);
          }
          const lastEv = analysis.pluckEvents[analysis.pluckEvents.length - 1];
          const info = wMap.get(lastEv.wireIndex);
          if (info) {
            lastNoteRef.current = {
              note: info.wire.noteName,
              velPct: Math.round(lastEv.velocity * 100),
              stringNum: info.stringNum,
            };
          }
        }

        for (let i = 0; i < analysis.triggeredLanes.length; i++) {
          const lIdx = analysis.triggeredLanes[i];
          if (lIdx >= 0 && lIdx < glows.length) glows[lIdx] = 1;
        }

        // Throttled hub-press force updates from pinch morphing
        if (analysis.isDrivingForce) {
          lastDrivingForceRef.current = true;
          const rounded = Math.round(analysis.hubForceN * 2) / 2;
          if (
            Math.abs(rounded - lastForceSentRef.current) >= 0.5 &&
            nowMs - lastForceSentMsRef.current >= 55
          ) {
            lastForceSentRef.current = rounded;
            lastForceSentMsRef.current = nowMs;
            forceCb(rounded);
          }
        } else if (lastDrivingForceRef.current) {
          lastDrivingForceRef.current = false;
          lastForceSentRef.current = 0;
          forceCb(0);
        }

        if (analysis.toggleSustain) {
          sustainCb();
          triggerActionFlash(curSustain ? 'Sustain off' : 'Sustain on');
        }
        if (analysis.triggerMute) {
          muteCb();
          triggerActionFlash('Muted');
        }

        if (nowMs - lastHudUpdateMs >= 80) {
          lastHudUpdateMs = nowMs;
          if (prevHud.handsDetected !== analysis.handsDetected) {
            prevHud.handsDetected = analysis.handsDetected;
            setHandsDetected(analysis.handsDetected);
          }
          if (prevHud.behavior !== analysis.primaryBehavior) {
            prevHud.behavior = analysis.primaryBehavior;
            setBehavior(analysis.primaryBehavior);
          }
          if (prevHud.behaviorLabel !== analysis.behaviorLabel) {
            prevHud.behaviorLabel = analysis.behaviorLabel;
            setBehaviorLabel(analysis.behaviorLabel);
          }
          if (prevHud.extendedCount !== analysis.fingerCountExtended) {
            prevHud.extendedCount = analysis.fingerCountExtended;
            setExtendedCount(analysis.fingerCountExtended);
          }
          if (prevHud.liveForceN !== analysis.hubForceN) {
            prevHud.liveForceN = analysis.hubForceN;
            setLiveForceN(analysis.hubForceN);
          }
          if (prevHud.leftCode !== analysis.leftCode) {
            prevHud.leftCode = analysis.leftCode;
            setLeftCode(analysis.leftCode);
          }
          if (prevHud.rightCode !== analysis.rightCode) {
            prevHud.rightCode = analysis.rightCode;
            setRightCode(analysis.rightCode);
          }
          if (prevHud.activeCodeNum !== analysis.activeFingerCodeNumber) {
            prevHud.activeCodeNum = analysis.activeFingerCodeNumber;
            setActiveCodeNum(analysis.activeFingerCodeNumber);
          }
          if (prevHud.activeFormula !== analysis.activeFingerFormula) {
            prevHud.activeFormula = analysis.activeFingerFormula;
            setActiveFormula(analysis.activeFingerFormula);
          }
          if (lastNoteRef.current && prevHud.lastStringNum !== lastNoteRef.current.stringNum) {
            prevHud.lastStringNum = lastNoteRef.current.stringNum;
            setLastTriggered(lastNoteRef.current);
          }
        }
      };

      const renderLoop = () => {
        if (cancelled) return;
        const vid = videoRef.current;
        const canvas = canvasRef.current;
        const nowMs = performance.now();
        const dtSec = Math.min(0.08, Math.max(0.004, (nowMs - lastFrameMs) / 1000));
        lastFrameMs = nowMs;

        if (canvas) {
          const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
          const cssW = canvas.clientWidth;
          const cssH = canvas.clientHeight;
          if (cssW > 4 && cssH > 4) {
            const targetW = Math.round(cssW * dpr);
            const targetH = Math.round(cssH * dpr);
            if (canvas.width !== targetW || canvas.height !== targetH) {
              canvas.width = targetW;
              canvas.height = targetH;
            }
          }

          if (vid && vid.readyState >= 2) {
            const shouldDetect = hasRVFC
              ? newVideoFrameReady
              : vid.currentTime !== lastVideoTime;
            if (shouldDetect) {
              newVideoFrameReady = false;
              lastVideoTime = vid.currentTime;
              runDetection(vid, nowMs);
            }
          }

          const ctx = canvas.getContext('2d');
          if (ctx && canvas.width > 4 && canvas.height > 4) {
            const w = canvas.width;
            const h = canvas.height;
            const { orderedWires: ow, mode: curMode, isDay: curDay } = latestRef.current;
            const accentHex = curDay ? '#3b9eff' : '#eab85a';
            const glowRgb = curDay ? '59, 158, 255' : '234, 184, 90';
            const laneCount = ow.length;
            const glows = laneGlowRef.current;
            const decay = Math.exp(-dtSec * 6.5);

            for (let i = 0; i < laneCount; i++) {
              glows[i] *= decay;
            }

            ctx.clearRect(0, 0, w, h);

            const analysis = lastAnalysisRef.current;
            const tips = analysis?.fingertips ?? [];
            activeLanes.clear();
            if (curMode === 'pluck') {
              for (let i = 0; i < tips.length; i++) {
                if (tips[i].active) activeLanes.add(tips[i].laneIndex);
              }
            } else if (analysis?.activeFingerCodeNumber) {
              activeLanes.add(Math.min(laneCount - 1, analysis.activeFingerCodeNumber - 1));
            }

            // 1. Subtle lower-third numeric string indicators (leaves center clear for the floating 3D object!)
            const bottomY = h * 0.84;
            const tickTopY = curMode === 'finger-code' ? h * 0.77 : h * 0.14;
            ctx.lineCap = 'round';
            for (let i = 0; i < laneCount; i++) {
              const lx = laneIndexToX(i, laneCount) * w;
              const g = glows[i];
              const isSelected = activeLanes.has(i);

              if (g > 0.04) {
                ctx.beginPath();
                ctx.moveTo(lx, curMode === 'finger-code' ? h * 0.68 : tickTopY);
                ctx.lineTo(lx, bottomY);
                ctx.strokeStyle = `rgba(${glowRgb}, ${g * 0.34})`;
                ctx.lineWidth = (4 + g * 10) * dpr;
                ctx.stroke();

                ctx.beginPath();
                ctx.moveTo(lx, curMode === 'finger-code' ? h * 0.68 : tickTopY);
                ctx.lineTo(lx, bottomY);
                ctx.strokeStyle = `rgba(255, 248, 224, ${0.48 + g * 0.52})`;
                ctx.lineWidth = (1.3 + g * 2.2) * dpr;
                ctx.stroke();
              } else if (isSelected) {
                ctx.beginPath();
                ctx.moveTo(lx, tickTopY);
                ctx.lineTo(lx, bottomY);
                ctx.strokeStyle = `rgba(${glowRgb}, 0.65)`;
                ctx.lineWidth = 2.0 * dpr;
                ctx.stroke();
              } else if (curMode === 'pluck') {
                ctx.beginPath();
                ctx.moveTo(lx, tickTopY);
                ctx.lineTo(lx, bottomY);
                ctx.strokeStyle =
                  i % 3 === 0 ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.06)';
                ctx.lineWidth = (i % 3 === 0 ? 1 : 0.7) * dpr;
                ctx.stroke();
              } else {
                // Clean minimal tick bar for Finger Code mode so center 3D model is completely open
                ctx.beginPath();
                ctx.moveTo(lx, bottomY - 12 * dpr);
                ctx.lineTo(lx, bottomY);
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
                ctx.lineWidth = 1 * dpr;
                ctx.stroke();
              }
            }

            // 2. String numbers (Finger Code) or note names (Grab & Sweep) along the lower bridge
            const labelStep = laneCount <= 28 ? 1 : laneCount <= 52 ? 2 : 3;
            ctx.font = `500 ${Math.round(9.5 * dpr)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            for (let i = 0; i < laneCount; i++) {
              const g = glows[i];
              const isSelected = activeLanes.has(i);
              if (i % labelStep !== 0 && g < 0.12 && !isSelected) continue;
              const lx = laneIndexToX(i, laneCount) * w;
              ctx.fillStyle =
                g > 0.12 || isSelected ? accentHex : 'rgba(255, 255, 255, 0.56)';
              const label = curMode === 'finger-code' ? `${i + 1}` : ow[i].noteName;
              ctx.fillText(label, lx, bottomY + 5 * dpr);
            }

            // 3. Hand skeleton bones (screen-space cover-matched)
            const skels = lastLandmarksRef.current;
            if (skels.length > 0) {
              ctx.beginPath();
              for (let s = 0; s < skels.length; s++) {
                const lms = skels[s];
                for (let b = 0; b < HAND_BONES.length; b++) {
                  const [a, c] = HAND_BONES[b];
                  const pa = lms[a];
                  const pc = lms[c];
                  ctx.moveTo(pa.x * w, pa.y * h);
                  ctx.lineTo(pc.x * w, pc.y * h);
                }
              }
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
              ctx.lineWidth = 1.5 * dpr;
              ctx.stroke();
            }

            // 4. Wrist L / R code label inside Finger Code mode for instant feedback
            if (curMode === 'finger-code' && analysis?.handSummaries.length) {
              ctx.font = `600 ${Math.round(12 * dpr)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'bottom';
              for (const hs of analysis.handSummaries) {
                const label = `${hs.side === 'left' ? 'L' : 'R'}: ${hs.code ?? '—'}`;
                const tx = hs.wristX * w;
                const ty = Math.min(h - 32 * dpr, hs.wristY * h + 24 * dpr);
                ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
                ctx.fillRect(tx - 28 * dpr, ty - 16 * dpr, 56 * dpr, 19 * dpr);
                ctx.fillStyle = accentHex;
                ctx.fillText(label, tx, ty);
              }
            }

            // 5. Pinch tension bridge line
            if (analysis?.pinchBridge) {
              const { x1, y1, x2, y2 } = analysis.pinchBridge;
              ctx.beginPath();
              ctx.moveTo(x1 * w, y1 * h);
              ctx.lineTo(x2 * w, y2 * h);
              ctx.strokeStyle = `rgba(${glowRgb}, 0.42)`;
              ctx.lineWidth = 8 * dpr;
              ctx.stroke();
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 2.2 * dpr;
              ctx.stroke();
            }

            // 6. Crisp fingertip markers
            for (let i = 0; i < tips.length; i++) {
              const tip = tips[i];
              const px = tip.x * w;
              const py = tip.y * h;
              if (tip.active) {
                const r = (5.8 + Math.min(4.5, tip.speed * 1.9)) * dpr;
                ctx.beginPath();
                ctx.arc(px, py, r * 1.85, 0, Math.PI * 2);
                ctx.fillStyle = `rgba(${glowRgb}, 0.24)`;
                ctx.fill();

                ctx.beginPath();
                ctx.arc(px, py, r, 0, Math.PI * 2);
                ctx.fillStyle = accentHex;
                ctx.fill();
                ctx.lineWidth = 1.6 * dpr;
                ctx.strokeStyle = '#ffffff';
                ctx.stroke();
              } else {
                ctx.beginPath();
                ctx.arc(px, py, 3.4 * dpr, 0, Math.PI * 2);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
                ctx.fill();
              }
            }
          }
        }

        rafId = requestAnimationFrame(renderLoop);
      };

      rafId = requestAnimationFrame(renderLoop);
    }

    void boot();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      const vid = videoRef.current;
      if (vid && rvfcId && vid.cancelVideoFrameCallback) {
        vid.cancelVideoFrameCallback(rvfcId);
      }
      if (lastDrivingForceRef.current) {
        lastDrivingForceRef.current = false;
        latestRef.current.onPressForceChange(0);
      }
      // Keep cached HandLandmarker warm for instant re-entry; only stop camera stream tracks
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [retryToken, triggerActionFlash]);

  const leftSummary = leftCode !== null ? `${leftCode} (${SINGLE_HAND_CODE_LABELS[leftCode]})` : 'Down';
  const rightSummary = rightCode !== null ? `${rightCode} (${SINGLE_HAND_CODE_LABELS[rightCode]})` : 'Down';

  return (
    <section
      aria-label="Full-screen live camera instrument"
      data-testid="camera-play-panel"
      className="fixed inset-0 z-40 w-screen h-[100dvh] bg-[#060709] overflow-hidden select-none"
    >
      {/* Layer 0: Full-Screen Live Camera Video */}
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`absolute inset-0 z-0 w-full h-full object-cover ${
          mirrored ? '-scale-x-100' : ''
        }`}
      />

      {/* Layer 1: ONLY the floating 3D Mattakokilā object (transparent, no floor, no sheen, no chrome) */}
      <div className="pointer-events-none fixed inset-0 z-10 w-full h-full">
        {children}
      </div>

      {/* Layer 2: Fast Hand Skeleton, Wrist L/R Codes & String Overlay Canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 z-20 w-full h-full pointer-events-none"
      />

      {/* Layer 3: Ultra-Minimal Top Scrim Readout & Exit */}
      <div className="pointer-events-none fixed top-0 inset-x-0 z-30 h-20 bg-gradient-to-b from-black/60 via-black/20 to-transparent flex items-start justify-between px-4 sm:px-6 pt-3.5">
        <div className="flex items-center gap-2.5 text-white min-w-0">
          <Camera className="w-4 h-4 text-[#eab85a] shrink-0" />
          {status !== 'active' ? (
            <span className="text-xs sm:text-sm font-medium">Live Camera</span>
          ) : mode === 'finger-code' ? (
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-mono tabular-nums truncate">
              <span className="font-semibold text-[#eab85a]">
                {activeCodeNum !== null ? `#${activeCodeNum}` : '—'}
              </span>
              {activeFormula && (
                <span className="text-white/75 hidden sm:inline">({activeFormula})</span>
              )}
              <span aria-hidden="true" className="opacity-40">·</span>
              <span className="text-white/90 text-[11px] sm:text-xs">L: {leftSummary}</span>
              <span aria-hidden="true" className="opacity-40">·</span>
              <span className="text-white/90 text-[11px] sm:text-xs">R: {rightSummary}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs sm:text-sm font-medium truncate">
              <span>{handsDetected > 0 ? behaviorLabel : 'Raise a hand to play'}</span>
              {handsDetected > 0 && (
                <>
                  <span aria-hidden="true" className="opacity-45">·</span>
                  <span className="font-mono tabular-nums text-white/85">
                    {behavior === 'pinch-morph' ? `${liveForceN.toFixed(0)} N` : `${extendedCount} fingers`}
                  </span>
                </>
              )}
            </div>
          )}
          {actionFlash && (
            <span className="text-xs font-medium text-[#eab85a] ml-1 whitespace-nowrap">
              {actionFlash}
            </span>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5 shrink-0">
          {status === 'active' && lastTriggered && (
            <span className="hidden sm:inline text-xs font-mono tabular-nums text-white/90">
              #{lastTriggered.stringNum} {lastTriggered.note} · {lastTriggered.velPct}%
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit live camera"
            data-testid="camera-play-close"
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/75 hover:bg-black/90 border border-white/25 text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span>Exit</span>
          </button>
        </div>
      </div>

      {/* Initializing Overlay */}
      {status === 'initializing' && (
        <div className="absolute inset-0 z-40 bg-[#080a0d]/85 backdrop-blur-sm flex flex-col items-center justify-center gap-3 px-6 text-center">
          <img
            src="/assets/aistudio/image_c447e172.png"
            alt="Loading"
            className="w-16 h-16 object-contain animate-logo-spin select-none"
            draggable={false}
          />
          <p className="text-sm text-white/90">{statusText}</p>
        </div>
      )}

      {/* Error Overlay */}
      {status === 'error' && (
        <div className="absolute inset-0 z-40 bg-[#080a0d]/90 backdrop-blur-sm flex flex-col items-center justify-center gap-3.5 px-6 text-center">
          <Hand className="w-7 h-7 text-white/55" />
          <p className="text-sm text-white/90 max-w-sm leading-relaxed">{errorMessage}</p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setRetryToken((t) => t + 1)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#eab85a] text-[#090b0e] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-white/25 text-white text-xs font-medium hover:bg-white/10 transition-colors cursor-pointer"
            >
              Back to 3D
            </button>
          </div>
        </div>
      )}

      {/* Live Quick Guide Drawer (shows 1–27 table without stopping the camera!) */}
      {showGuide && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 w-[min(860px,95vw)] max-h-[60dvh] overflow-y-auto rounded-2xl bg-black/84 backdrop-blur-md border border-white/15 px-4 py-3 text-xs text-white/90">
          {mode === 'pluck' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-[11.5px]">
              <span>Sweep open hand → Strum</span>
              <span>Point index → Solo pick</span>
              <span>Pinch → Bend hub pitch</span>
              <span>Peace (V) → Sustain toggle</span>
              <span>Closed fist → Mute all</span>
              <span>Esc → Exit camera</span>
            </div>
          ) : (
            <div className="space-y-3" onMouseLeave={() => setHoveredGuideNum(null)}>
              {(() => {
                const previewNum = hoveredGuideNum ?? activeCodeNum ?? 1;
                const entry = FINGER_CODE_TABLE[previewNum - 1] ?? FINGER_CODE_TABLE[0];
                return (
                  <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white/[0.05] border border-white/10">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative w-[128px] h-[74px] shrink-0 overflow-visible">
                        <div className="flex items-center gap-1 scale-[0.56] origin-top-left">
                          <SingleHandSvg side="left" code={entry.leftCode} darkOnly fast />
                          <SingleHandSvg side="right" code={entry.rightCode} darkOnly fast />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-white">
                          {entry.leftCode && entry.rightCode
                            ? `Fist + ${entry.rightLabel}`
                            : entry.leftCode
                              ? `Left · ${entry.leftLabel}`
                              : `Right · ${entry.rightLabel}`}
                        </div>
                        <div className="text-[10px] font-mono text-white/60">
                          {hoveredGuideNum ? 'Hover preview' : activeCodeNum ? 'Detected live' : 'Hover any row to preview'} · {entry.formula}
                        </div>
                      </div>
                    </div>
                    <div className="text-2xl font-semibold font-mono tabular-nums text-[#eab85a] leading-none">
                      {entry.number}
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[10.5px]">
                {[
                  { label: '1–10 · Left Hand', rows: FINGER_CODE_TABLE.slice(0, 10), type: 'l' as const },
                  { label: '11–20 · Right Hand', rows: FINGER_CODE_TABLE.slice(10, 20), type: 'r' as const },
                  { label: '21–27 · Fist + Right', rows: FINGER_CODE_TABLE.slice(20, 27), type: 'c' as const },
                ].map((g) => (
                  <div key={g.label}>
                    <div className="font-semibold text-[#eab85a] mb-1.5">{g.label}</div>
                    <div className="space-y-1 font-mono tabular-nums">
                      {g.rows.map((row) => (
                        <div
                          key={row.number}
                          onMouseEnter={() => setHoveredGuideNum(row.number)}
                          className={`flex items-center justify-between gap-2 px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                            hoveredGuideNum === row.number
                              ? 'bg-[#eab85a]/30 text-white'
                              : activeCodeNum === row.number
                                ? 'bg-[#eab85a]/20 text-white'
                                : 'text-white/80 hover:bg-white/10'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-4 text-[#eab85a] font-semibold shrink-0">{row.number}</span>
                            <DualHandThumbnail number={row.number} darkOnly />
                            <span className="truncate font-sans text-[10.5px]">
                              {g.type === 'l'
                                ? row.leftLabel
                                : g.type === 'r'
                                  ? row.rightLabel
                                  : row.rightLabel}
                            </span>
                          </div>
                          <span className="opacity-55 shrink-0">{row.formula}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Control Strip */}
      <div className="pointer-events-none fixed bottom-0 inset-x-0 z-30 pb-3 pt-8 bg-gradient-to-t from-black/65 via-black/20 to-transparent flex justify-center px-3">
        <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/78 border border-white/15 overflow-x-auto max-w-full">
          {/* Option 1 / Option 2 Mode Switcher */}
          <div className="flex items-center gap-0.5 p-0.5 rounded-full bg-white/10 shrink-0" role="group" aria-label="Camera play mode">
            {(
              [
                { id: 'pluck', label: 'Grab & Sweep' },
                { id: 'finger-code', label: 'Finger Code (1–27)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onModeChange(opt.id)}
                aria-pressed={mode === opt.id}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-full transition-colors cursor-pointer whitespace-nowrap ${
                  mode === opt.id
                    ? 'bg-[#eab85a] text-[#090b0e]'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {mode === 'finger-code' && (
            <button
              type="button"
              onClick={() => setSwapHands((s) => !s)}
              aria-pressed={swapHands}
              title="Swap Left and Right hand labels"
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                swapHands
                  ? 'bg-white/22 text-[#eab85a]'
                  : 'bg-white/10 hover:bg-white/20 text-white'
              }`}
            >
              <ArrowLeftRight className="w-3 h-3" />
              <span>Swap L/R</span>
            </button>
          )}

          <button
            type="button"
            onClick={onStrumChord}
            className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3 h-3 text-[#eab85a]" />
            <span>Strum</span>
          </button>

          <button
            type="button"
            onClick={onToggleSustain}
            aria-pressed={sustainOn}
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              sustainOn
                ? 'bg-[#eab85a] text-[#090b0e]'
                : 'bg-white/10 hover:bg-white/20 text-white'
            }`}
          >
            Sustain
          </button>

          <button
            type="button"
            onClick={onMuteAll}
            title="Mute all strings"
            aria-label="Mute all strings"
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {mode === 'pluck' && (
            <label className="flex items-center gap-1.5 text-[10.5px] text-white/80 px-1 shrink-0">
              <span>Sens</span>
              <input
                type="range"
                min={0.6}
                max={1.8}
                step={0.1}
                value={sensitivity}
                onChange={(e) => setSensitivity(parseFloat(e.target.value))}
                aria-label="Finger motion sensitivity"
                className="studio-slider w-16"
              />
            </label>
          )}

          <button
            type="button"
            onClick={() => setMirrored((m) => !m)}
            aria-pressed={mirrored}
            title="Toggle mirror"
            aria-label="Toggle mirror"
            className={`p-1.5 rounded-full transition-colors cursor-pointer shrink-0 ${
              mirrored ? 'bg-white/22 text-[#eab85a]' : 'bg-white/10 text-white/75 hover:text-white'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowGuide((g) => !g)}
            aria-expanded={showGuide}
            title="Toggle live play guide"
            aria-label="Toggle live play guide"
            className={`p-1.5 rounded-full transition-colors cursor-pointer shrink-0 ${
              showGuide ? 'bg-white/22 text-[#eab85a]' : 'bg-white/10 text-white/75 hover:text-white'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
