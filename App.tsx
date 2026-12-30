/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import {
  buildTensegrityAssembly,
  retuneAssembly,
  solvePressResponse,
  getDefaultPressedHubIndex,
  ModuleCount,
  ScaleId,
} from './engine/tensegrity';
import {
  buildKeyWireMap,
  KeyWireBinding,
  normalizeKeySymbol,
} from './engine/keymap';
import { MELODIES, resolveWireIndexByMidi, resolveWireIndexByRank } from './engine/melodies';
import { MattakokilaSynth, RecordingResult } from './audio/synthEngine';
import MattakokilaViewport, {
  CameraPresetId,
  InteractionMode,
} from './scene/MattakokilaViewport';
import ControlDock, { HubScheduleMode } from './components/ControlDock';
import CameraPlayPanel from './components/CameraPlayPanel';
import CameraGuideModal from './components/CameraGuideModal';
import { CameraPlayMode } from './vision/handAnalyzer';
import MinimalNav, { ColorMode, PageId } from './components/MinimalNav';
import LandingPage from './components/LandingPage';
import LogoSplash from './components/LogoSplash';
import MobileRotatePrompt from './components/MobileRotatePrompt';
import {
  CircuitsPage,
  CodePage,
  PhysicsPage,
  StoryPage,
} from './components/ResearchPages';

export default function App() {
  const synthRef = useRef<MattakokilaSynth | null>(null);
  if (!synthRef.current) {
    synthRef.current = new MattakokilaSynth();
  }
  const synth = synthRef.current;

  // Full dedicated page routing (each tab has its own page — zero hover modals)
  const [activePage, setActivePage] = useState<PageId>('home');
  const [colorMode, setColorMode] = useState<ColorMode>(() => {
    try {
      const saved = window.localStorage.getItem('mattakokila-color-mode');
      return saved === 'day' ? 'day' : 'night';
    } catch {
      return 'night';
    }
  });
  const isDay = colorMode === 'day';
  const [proMode, setProMode] = useState(true);
  const [viewLocked, setViewLocked] = useState(false);
  const [modules, setModules] = useState<ModuleCount>(4);
  const [scaleId, setScaleId] = useState<ScaleId>('d-minor-pent');
  const [assembly, setAssembly] = useState(() => buildTensegrityAssembly(4, 'd-minor-pent'));
  const [selectedHub, setSelectedHub] = useState<number>(() =>
    getDefaultPressedHubIndex(assembly)
  );
  const [pressForceN, setPressForceN] = useState<number>(0);
  const [hubSchedule, setHubSchedule] = useState<HubScheduleMode>('manual');

  const [sustainOn, setSustainOn] = useState(false);
  const [freezeOn, setFreezeOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [activeMelodyId, setActiveMelodyId] = useState<string | null>(null);
  const [mode, setMode] = useState<InteractionMode>('play');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('hero');
  const [cameraTrigger, setCameraTrigger] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraGuideOpen, setCameraGuideOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraPlayMode>('pluck');

  const [keyBank, setKeyBank] = useState(0);
  const [activeKeyFlash, setActiveKeyFlash] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingElapsedSec, setRecordingElapsedSec] = useState(0);
  const [lastRecording, setLastRecording] = useState<RecordingResult | null>(null);
  const [recordingError, setRecordingError] = useState<string | null>(null);

  const [activeVoices, setActiveVoices] = useState(0);
  const [lastWire, setLastWire] = useState<{
    id: string;
    note: string;
    freqHz: number;
    cents: number;
  } | null>(null);

  const pressState = useMemo(
    () => solvePressResponse(assembly, selectedHub, pressForceN),
    [assembly, selectedHub, pressForceN]
  );

  // Immutable 4-module showcase model for the Home hero — never changes with studio module count
  const homeAssembly = useMemo(() => buildTensegrityAssembly(4, 'd-minor-pent'), []);
  const homeDefaultHub = useMemo(
    () => getDefaultPressedHubIndex(homeAssembly),
    [homeAssembly]
  );
  const homePressState = useMemo(
    () => solvePressResponse(homeAssembly, homeDefaultHub, 0),
    [homeAssembly, homeDefaultHub]
  );

  // Build complete 41-key map covering every wire (all 27 on 4 modules simultaneously!)
  const { byKey, byWireIndex, maxBanks } = useMemo(
    () => buildKeyWireMap(assembly.wires, keyBank),
    [assembly.wires, keyBank]
  );

  // Sync live tension-morphed pitches into active Karplus-Strong & sustain voices continuously
  useEffect(() => {
    synth.updateWireFrequencies(pressState.wireFreqsHz);
  }, [pressState.wireFreqsHz, synth]);

  const movableHubs = useMemo(
    () => assembly.hubs.filter((h) => !h.isEndRing),
    [assembly.hubs]
  );

  // Gentle auto-breathing motion when user picks "Pulse" hub timing
  useEffect(() => {
    if (hubSchedule !== 'pulse' || activePage !== 'instrument') return;
    const t0 = performance.now();
    const id = window.setInterval(() => {
      const elapsed = (performance.now() - t0) / 1000;
      const force = 2.25 + 2.25 * Math.sin(elapsed * 1.1 - Math.PI / 2);
      setPressForceN(Math.round(force * 2) / 2);
    }, 85);
    return () => window.clearInterval(id);
  }, [hubSchedule, activePage]);

  // Ref used by "On Pluck" hub motion trigger so it relaxes smoothly
  const pluckRelaxTimerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (pluckRelaxTimerRef.current) window.clearTimeout(pluckRelaxTimerRef.current);
    };
  }, []);

  // Sync .dark class on <html> for Tailwind v4 dual-theme wiring
  useEffect(() => {
    document.documentElement.classList.toggle('dark', colorMode === 'night');
    try {
      window.localStorage.setItem('mattakokila-color-mode', colorMode);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  }, [colorMode]);

  // Expose high-level state attributes on <body>
  useEffect(() => {
    const state =
      activePage === 'home'
        ? 'landing'
        : isRecording
          ? 'recording'
          : freezeOn
            ? 'frozen'
            : sustainOn
              ? 'sustaining'
              : activeVoices > 0 || activeMelodyId
                ? 'playing'
                : 'idle';
    document.body.setAttribute('data-state', state);
    document.body.setAttribute('data-theme', proMode ? 'professional' : 'engineering');
    document.body.setAttribute('data-color-mode', colorMode);
    document.body.setAttribute('data-page', activePage);
  }, [activePage, isRecording, freezeOn, sustainOn, activeVoices, activeMelodyId, proMode, colorMode]);

  // Revoke object URL on unmount / replace
  useEffect(() => {
    return () => {
      if (lastRecording?.url) URL.revokeObjectURL(lastRecording.url);
    };
  }, [lastRecording]);

  useEffect(() => {
    return () => {
      synth.dispose();
    };
  }, [synth]);

  // Live recording timer
  useEffect(() => {
    if (!isRecording) return;
    const start = performance.now();
    setRecordingElapsedSec(0);
    const id = window.setInterval(() => {
      setRecordingElapsedSec((performance.now() - start) / 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const handlePluckWire = useCallback(
    (wireIndex: number, velocity = 0.85, suppressSympathetic = false) => {
      const wire = assembly.wires[wireIndex];
      if (!wire) return;
      const freq = pressState.wireFreqsHz[wireIndex] ?? wire.baseFreqHz;
      const cents = pressState.wireCentsDelta[wireIndex] ?? 0;

      synth.pluckWire(wireIndex, freq, {
        velocity,
        pan: wire.pan,
        isWound: wire.isWound,
        isRing: wire.kind === 'ring',
      });

      // Subtle sympathetic resonance on one neighboring wire during manual playing
      // (suppressed during curated melodies so chords remain crystal-clean and harmonious)
      if (!suppressSympathetic) {
        const neighborIdx = assembly.wires.findIndex(
          (w, i) =>
            i !== wireIndex &&
            (w.hubA === wire.hubA || w.hubB === wire.hubB || w.hubA === wire.hubB)
        );
        if (neighborIdx >= 0 && synth.wireEnergies[neighborIdx] < 0.16) {
          const nw = assembly.wires[neighborIdx];
          synth.pluckWire(neighborIdx, pressState.wireFreqsHz[neighborIdx] ?? nw.baseFreqHz, {
            velocity: velocity * 0.14,
            pan: nw.pan,
            isWound: nw.isWound,
            isRing: nw.kind === 'ring',
          });
        }
      }

      const keyChar = byWireIndex.get(wireIndex);
      if (keyChar) {
        setActiveKeyFlash(keyChar);
        window.setTimeout(() => {
          setActiveKeyFlash((prev) => (prev === keyChar ? null : prev));
        }, 200);
      }

      // Gentle "On Pluck" hub bend pulse whenever user picks when = On Pluck
      if (hubSchedule === 'on-pluck') {
        setPressForceN(Math.min(12, Math.max(3, Math.round(velocity * 8))));
        if (pluckRelaxTimerRef.current) window.clearTimeout(pluckRelaxTimerRef.current);
        pluckRelaxTimerRef.current = window.setTimeout(() => {
          setPressForceN(0);
        }, 780);
      }

      setLastWire({
        id: wire.id,
        note: wire.noteName,
        freqHz: freq,
        cents,
      });
    },
    [assembly.wires, byWireIndex, hubSchedule, pressState.wireCentsDelta, pressState.wireFreqsHz, synth]
  );

  const handlePluckHomeWire = useCallback(
    (wireIndex: number, velocity = 0.65) => {
      const wire = homeAssembly.wires[wireIndex];
      if (!wire) return;
      synth.pluckWire(wireIndex, wire.baseFreqHz, {
        velocity,
        pan: wire.pan,
        isWound: wire.isWound,
        isRing: wire.kind === 'ring',
      });
    },
    [homeAssembly.wires, synth]
  );

  const handleTriggerBinding = useCallback(
    (binding: KeyWireBinding) => {
      handlePluckWire(binding.wireIndex, 0.9);
    },
    [handlePluckWire]
  );

  const handleStrumChord = useCallback(() => {
    synth.unlock();
    const ordered = [...assembly.wires].sort((a, b) => a.pan - b.pan);
    const stepMs = Math.max(15, Math.min(44, 680 / ordered.length));
    ordered.forEach((w, idx) => {
      window.setTimeout(() => {
        handlePluckWire(w.index, 0.62 + Math.random() * 0.25);
      }, idx * stepMs);
    });
  }, [assembly.wires, handlePluckWire, synth]);

  const handleStopAll = useCallback(() => {
    setActiveMelodyId(null);
    setSustainOn(false);
    setFreezeOn(false);
    synth.setSustain(false);
    synth.setFreeze(false);
    synth.stopAll();
    setActiveVoices(0);
    setLastWire(null);
  }, [synth]);

  const handleModulesChange = useCallback(
    (n: ModuleCount) => {
      if (n === modules) return;
      synth.stopAll();
      setActiveMelodyId(null);
      setModules(n);
      setKeyBank(0);
      const nextAsm = buildTensegrityAssembly(n, scaleId);
      setAssembly(nextAsm);
      setSelectedHub(getDefaultPressedHubIndex(nextAsm));
      setPressForceN(0);
      setActiveVoices(0);
      setLastWire(null);
    },
    [modules, scaleId, synth]
  );

  const handleScaleChange = useCallback((nextScale: ScaleId) => {
    setScaleId(nextScale);
    setAssembly((prev) => retuneAssembly(prev, nextScale));
  }, []);

  const handleToggleSustain = useCallback(() => {
    synth.unlock();
    setSustainOn((prev) => {
      const next = !prev;
      synth.setSustain(next);
      return next;
    });
  }, [synth]);

  const handleToggleFreeze = useCallback(() => {
    synth.unlock();
    setFreezeOn((prev) => {
      const next = !prev;
      synth.setFreeze(next);
      return next;
    });
  }, [synth]);

  const handleToggleCamera = useCallback(() => {
    synth.unlock();
    if (cameraOpen) {
      setCameraOpen(false);
    } else {
      setCameraGuideOpen(true);
    }
  }, [cameraOpen, synth]);

  const handleStartCameraFromGuide = useCallback(() => {
    synth.unlock();
    setCameraGuideOpen(false);
    setCameraOpen(true);
  }, [synth]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      synth.setMuted(next);
      return next;
    });
  }, [synth]);

  const handleToggleRecord = useCallback(async () => {
    setRecordingError(null);
    if (!isRecording) {
      if (!synth.isRecordingSupported()) {
        setRecordingError('Audio recording is not supported in this browser.');
        return;
      }
      const ok = synth.startRecording();
      if (!ok) {
        setRecordingError('Could not start audio recorder.');
        return;
      }
      setIsRecording(true);
    } else {
      setIsRecording(false);
      const res = await synth.stopRecording();
      if (res) {
        setLastRecording(res);
      }
    }
  }, [isRecording, synth]);

  const handleToggleMelody = useCallback(
    (id: string) => {
      synth.unlock();
      setActiveMelodyId((prev) => {
        if (prev === id) return null;
        const melody = MELODIES.find((m) => m.id === id);
        if (melody) {
          setScaleId(melody.recommendedScale);
          setAssembly((curr) => retuneAssembly(curr, melody.recommendedScale));
        }
        return id;
      });
    },
    [synth]
  );

  const handleCameraPresetChange = useCallback((c: CameraPresetId) => {
    setCameraPreset(c);
    setCameraTrigger((t) => t + 1);
  }, []);

  // Curated melody sequencer loop with real hub-press chord morphing automation
  const latestRef = useRef({ assembly, handlePluckWire });
  latestRef.current = { assembly, handlePluckWire };

  useEffect(() => {
    if (!activeMelodyId) return;
    const melody = MELODIES.find((m) => m.id === activeMelodyId);
    if (!melody) return;

    let cancelled = false;
    let timer = 0;
    const pendingRollTimers: number[] = [];
    let stepIndex = 0;

    const runStep = () => {
      if (cancelled) return;
      const step = melody.steps[stepIndex % melody.steps.length];
      const { assembly: asm, handlePluckWire: pluck } = latestRef.current;

      if (step.sustain !== undefined) {
        setSustainOn(step.sustain);
        synth.setSustain(step.sustain);
      }
      if (step.pressForceN !== undefined) {
        setPressForceN(step.pressForceN);
      }

      const used = new Set<number>();
      const humanVel = Math.max(0.24, Math.min(0.75, step.velocity + (Math.random() * 0.04 - 0.02)));
      const mainIdx =
        step.midi !== undefined
          ? resolveWireIndexByMidi(asm.wires, step.midi, used)
          : resolveWireIndexByRank(asm.wires, step.pitchRank ?? 0.5);
      used.add(mainIdx);
      pluck(mainIdx, humanVel, true);

      if (step.chordMidis && step.chordMidis.length > 0) {
        const stagger = step.rollMs ?? 72;
        step.chordMidis.forEach((targetMidi, k) => {
          const cIdx = resolveWireIndexByMidi(asm.wires, targetMidi, used);
          used.add(cIdx);
          const tid = window.setTimeout(() => {
            if (!cancelled) {
              const chordVel = Math.max(0.22, humanVel * (0.86 - k * 0.04));
              pluck(cIdx, chordVel, true);
            }
          }, (k + 1) * stagger);
          pendingRollTimers.push(tid);
        });
      }

      stepIndex++;
      // Subtle expressive micro-rubato timing (±2.5%) so phrases feel human, never robotic
      const jitter = 1 + (Math.random() * 0.05 - 0.025);
      timer = window.setTimeout(runStep, Math.round(step.durationMs * jitter));
    };

    runStep();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      for (const tid of pendingRollTimers) window.clearTimeout(tid);
      setSustainOn(false);
      synth.setSustain(false);
    };
  }, [activeMelodyId, synth]);

  // Global keyboard handler mapping 1234567890, QWERTYUIOP, ASDFGHJKL;', ZXCVBNM,./ to EVERY wire!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.repeat) return;

      if (activePage !== 'instrument') return;

      if (e.code === 'Space') {
        e.preventDefault();
        handleStrumChord();
        return;
      }

      if (e.key === '[') {
        setKeyBank((b) => Math.max(0, b - 1));
        return;
      }
      if (e.key === ']') {
        setKeyBank((b) => Math.min(maxBanks - 1, b + 1));
        return;
      }

      const sym = normalizeKeySymbol(e.key);
      const binding = byKey.get(sym);
      if (binding) {
        e.preventDefault();
        handlePluckWire(binding.wireIndex, 0.72);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePage, byKey, handlePluckWire, handleStrumChord, maxBanks]);

  const handleNavigate = useCallback(
    (page: PageId) => {
      if (page === 'instrument') {
        synth.unlock();
        setCameraPreset('iso');
        setCameraTrigger((t) => t + 1);
      } else if (page === 'home') {
        setCameraOpen(false);
        setCameraGuideOpen(false);
        setCameraPreset('hero');
        setCameraTrigger((t) => t + 1);
      } else {
        setCameraOpen(false);
        setCameraGuideOpen(false);
      }
      setActivePage(page);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [synth]
  );

  const handleResetAllHubs = useCallback(() => {
    setHubSchedule('manual');
    setPressForceN(0);
  }, []);

  const isInstrument = activePage === 'instrument';

  const proToggleButton = isInstrument ? (
    <button
      type="button"
      onClick={() => setProMode((p) => !p)}
      aria-pressed={proMode}
      className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-normal tracking-[0.04em] border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        proMode
          ? 'border-[#0071e3]/50 dark:border-[#eab85a]/60 text-[#0071e3] dark:text-[#eab85a] bg-[#0071e3]/[0.06] dark:bg-[#eab85a]/[0.08]'
          : 'border-black/25 dark:border-white/25 text-[#424245] dark:text-[#a1a1a6] bg-transparent'
      }`}
    >
      <Sparkles className="w-3 h-3" />
      <span className="hidden md:inline">{proMode ? 'Pro On' : 'Pro Off'}</span>
    </button>
  ) : null;

  return (
    <main
      className={
        isInstrument
          ? 'relative w-screen h-[100dvh] overflow-hidden bg-white dark:bg-[#080a0c]'
          : 'relative w-full min-h-screen bg-white dark:bg-[#080a0c]'
      }
    >
      {/* Initial loading splash with rotating Mattakokila logo */}
      <LogoSplash />

      {/* Non-blocking dismissible tip shown only on portrait phones inside Instrument */}
      <MobileRotatePrompt enabled={isInstrument} />

      {/* Shared Apple-Clean Top Navigation Bar with Day/Night Toggle (hidden in full-screen Live Camera) */}
      {!(isInstrument && cameraOpen) && (
        <MinimalNav
          activePage={activePage}
          onNavigate={handleNavigate}
          colorMode={colorMode}
          onToggleColorMode={() => setColorMode((m) => (m === 'day' ? 'night' : 'day'))}
          rightSlot={proToggleButton}
        />
      )}

      {/* Dedicated Page: HOME (scrollable flagship showcase with live embedded 3D instrument) */}
      {activePage === 'home' && (
        <LandingPage
          onEnterStudio={() => handleNavigate('instrument')}
          onNavigate={handleNavigate}
          heroViewport={
            <MattakokilaViewport
              assembly={homeAssembly}
              pressState={homePressState}
              synth={synth}
              sustainOn={false}
              freezeOn={false}
              proMode={true}
              isDay={isDay}
              isLanding={true}
              transparentBg={true}
              viewLocked={true}
              mode="play"
              selectedHub={homeDefaultHub}
              cameraPreset="hero"
              cameraTrigger={0}
              onPluckWire={(idx, vel) => handlePluckHomeWire(idx, vel ?? 0.65)}
              onSelectHub={() => {}}
              onPressForceChange={() => {}}
              onActiveVoicesChange={setActiveVoices}
            />
          }
        />
      )}

      {/* Dedicated Page: INSTRUMENT (paused while full-screen Live Camera runs so GPU is 100% free) */}
      {isInstrument && !cameraOpen && (
        <div className="fixed inset-0 w-screen h-[100dvh]">
          <MattakokilaViewport
            assembly={assembly}
            pressState={pressState}
            synth={synth}
            sustainOn={sustainOn}
            freezeOn={freezeOn}
            proMode={proMode}
            isDay={isDay}
            isLanding={false}
            viewLocked={viewLocked}
            mode={mode}
            selectedHub={selectedHub}
            cameraPreset={cameraPreset}
            cameraTrigger={cameraTrigger}
            onPluckWire={(idx, vel) => handlePluckWire(idx, vel ?? 0.65)}
            onSelectHub={setSelectedHub}
            onPressForceChange={(f) => {
              setHubSchedule('manual');
              setPressForceN(f);
            }}
            onActiveVoicesChange={setActiveVoices}
          />
        </div>
      )}

      {isInstrument && cameraGuideOpen && (
        <CameraGuideModal
          selectedMode={cameraMode}
          onSelectMode={setCameraMode}
          onStartCamera={handleStartCameraFromGuide}
          onClose={() => setCameraGuideOpen(false)}
          wireCount={assembly.wires.length}
        />
      )}

      {isInstrument && cameraOpen && (
        <CameraPlayPanel
          wires={assembly.wires}
          synth={synth}
          isDay={isDay}
          sustainOn={sustainOn}
          mode={cameraMode}
          onModeChange={setCameraMode}
          onClose={() => setCameraOpen(false)}
          onPluckWire={(idx, vel) => handlePluckWire(idx, vel, true)}
          onPressForceChange={(f) => {
            setHubSchedule('manual');
            setPressForceN(f);
          }}
          onToggleSustain={handleToggleSustain}
          onMuteAll={handleStopAll}
          onStrumChord={handleStrumChord}
        >
          <MattakokilaViewport
            key="camera-ar-viewport"
            assembly={assembly}
            pressState={pressState}
            synth={synth}
            sustainOn={sustainOn}
            freezeOn={freezeOn}
            proMode={true}
            isDay={false}
            isLanding={false}
            arOverlay={true}
            transparentBg={true}
            viewLocked={true}
            mode="play"
            selectedHub={selectedHub}
            cameraPreset="iso"
            cameraTrigger={0}
            onPluckWire={() => {}}
            onSelectHub={() => {}}
            onPressForceChange={() => {}}
          />
        </CameraPlayPanel>
      )}

      {isInstrument && !cameraOpen && (
        <ControlDock
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
          proMode={proMode}
          isDay={isDay}
          synth={synth}
          mode={mode}
          onModeChange={setMode}
          modules={modules}
          onModulesChange={handleModulesChange}
          scaleId={scaleId}
          onScaleChange={handleScaleChange}
          sustainOn={sustainOn}
          onToggleSustain={handleToggleSustain}
          freezeOn={freezeOn}
          onToggleFreeze={handleToggleFreeze}
          activeMelodyId={activeMelodyId}
          onToggleMelody={handleToggleMelody}
          isRecording={isRecording}
          recordingElapsedSec={recordingElapsedSec}
          lastRecording={lastRecording}
          recordingError={recordingError}
          onToggleRecord={handleToggleRecord}
          pressState={pressState}
          movableHubs={movableHubs}
          selectedHub={selectedHub}
          onSelectHub={setSelectedHub}
          hubSchedule={hubSchedule}
          onHubScheduleChange={(next) => {
            setHubSchedule(next);
            if (next === 'on-pluck') setPressForceN(0);
          }}
          onPressForceChange={(f) => {
            setHubSchedule('manual');
            setPressForceN(f);
          }}
          onResetAllHubs={handleResetAllHubs}
          viewLocked={viewLocked}
          onToggleViewLock={() => setViewLocked((l) => !l)}
          cameraPreset={cameraPreset}
          onCameraPresetChange={handleCameraPresetChange}
          muted={muted}
          onToggleMute={handleToggleMute}
          activeVoices={activeVoices}
          wireCount={assembly.wires.length}
          lastWire={lastWire}
          onStrumChord={handleStrumChord}
          onStopAll={handleStopAll}
          keyMapByKey={byKey}
          keyBank={keyBank}
          maxKeyBanks={maxBanks}
          onKeyBankChange={setKeyBank}
          activeKeyFlash={activeKeyFlash}
          onTriggerBinding={handleTriggerBinding}
          cameraOpen={cameraOpen}
          onToggleCamera={handleToggleCamera}
          hintText={
            activeVoices === 0 && !activeMelodyId && pressForceN === 0
              ? '1–0 · Q–P · A–\' · Z–/ to play · Live Camera for fingers · Space to strum · — Ritwik Kumar'
              : null
          }
        />
      )}

      {/* Dedicated Page: STORY & THESIS */}
      {activePage === 'story' && (
        <div key="story" className="animate-page-enter">
          <StoryPage assembly={assembly} />
        </div>
      )}

      {/* Dedicated Page: LIVE PHYSICS */}
      {activePage === 'physics' && (
        <div key="physics" className="animate-page-enter">
          <PhysicsPage
            assembly={assembly}
            pressState={pressState}
            movableHubs={movableHubs}
            selectedHub={selectedHub}
            onSelectHub={setSelectedHub}
            onPressForceChange={(f) => {
              setHubSchedule('manual');
              setPressForceN(f);
            }}
            onPluckWire={(idx) => handlePluckWire(idx, 0.52)}
          />
        </div>
      )}

      {/* Dedicated Page: CIRCUITS & CAD */}
      {activePage === 'circuits' && (
        <div key="circuits" className="animate-page-enter">
          <CircuitsPage />
        </div>
      )}

      {/* Dedicated Page: CODE & SOUND ENGINE */}
      {activePage === 'code' && (
        <div key="code" className="animate-page-enter">
          <CodePage />
        </div>
      )}
    </main>
  );
}

