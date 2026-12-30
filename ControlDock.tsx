import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Circle,
  Download,
  Hand,
  Keyboard,
  Lock,
  Move3d,
  Music,
  Play,
  RotateCcw,
  Snowflake,
  Sparkles,
  Square,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ModuleCount,
  ScaleId,
  SCALE_LIST,
  PressResponseState,
  HubNode,
} from '../engine/tensegrity';
import { KEY_ROWS, KeyWireBinding } from '../engine/keymap';
import { MELODIES } from '../engine/melodies';
import { MattakokilaSynth, RecordingResult } from '../audio/synthEngine';
import { CameraPresetId, InteractionMode } from '../scene/MattakokilaViewport';

export type HubScheduleMode = 'manual' | 'on-pluck' | 'pulse';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  proMode: boolean;
  isDay?: boolean;
  synth: MattakokilaSynth;
  mode: InteractionMode;
  onModeChange: (m: InteractionMode) => void;
  modules: ModuleCount;
  onModulesChange: (n: ModuleCount) => void;
  scaleId: ScaleId;
  onScaleChange: (s: ScaleId) => void;
  sustainOn: boolean;
  onToggleSustain: () => void;
  freezeOn: boolean;
  onToggleFreeze: () => void;
  activeMelodyId: string | null;
  onToggleMelody: (id: string) => void;
  isRecording: boolean;
  recordingElapsedSec: number;
  lastRecording: RecordingResult | null;
  recordingError: string | null;
  onToggleRecord: () => void;
  pressState: PressResponseState;
  movableHubs: HubNode[];
  selectedHub: number;
  onSelectHub: (idx: number) => void;
  hubSchedule: HubScheduleMode;
  onHubScheduleChange: (m: HubScheduleMode) => void;
  onPressForceChange: (forceN: number) => void;
  onResetAllHubs: () => void;
  viewLocked: boolean;
  onToggleViewLock: () => void;
  cameraPreset: CameraPresetId;
  onCameraPresetChange: (c: CameraPresetId) => void;
  muted: boolean;
  onToggleMute: () => void;
  activeVoices: number;
  wireCount: number;
  lastWire: { id: string; note: string; freqHz: number; cents: number } | null;
  onStrumChord: () => void;
  onStopAll: () => void;
  keyMapByKey: Map<string, KeyWireBinding>;
  keyBank: number;
  maxKeyBanks: number;
  onKeyBankChange: (bank: number) => void;
  activeKeyFlash: string | null;
  onTriggerBinding: (binding: KeyWireBinding) => void;
  cameraOpen: boolean;
  onToggleCamera: () => void;
  hintText?: string | null;
}

function formatTimer(sec: number): string {
  const mins = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const tenths = Math.floor((sec * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}`;
}

export default function ControlDock({
  collapsed,
  onToggleCollapse,
  proMode,
  isDay = false,
  synth,
  mode,
  onModeChange,
  modules,
  onModulesChange,
  scaleId,
  onScaleChange,
  sustainOn,
  onToggleSustain,
  freezeOn,
  onToggleFreeze,
  activeMelodyId,
  onToggleMelody,
  isRecording,
  recordingElapsedSec,
  lastRecording,
  recordingError,
  onToggleRecord,
  pressState,
  movableHubs,
  selectedHub,
  onSelectHub,
  hubSchedule,
  onHubScheduleChange,
  onPressForceChange,
  onResetAllHubs,
  viewLocked,
  onToggleViewLock,
  cameraPreset,
  onCameraPresetChange,
  muted,
  onToggleMute,
  activeVoices,
  wireCount,
  lastWire,
  onStrumChord,
  onStopAll,
  keyMapByKey,
  keyBank,
  maxKeyBanks,
  onKeyBankChange,
  activeKeyFlash,
  onTriggerBinding,
  cameraOpen,
  onToggleCamera,
  hintText,
}: ControlDockProps) {
  const [keysOpen, setKeysOpen] = useState(false);
  const [wavePath, setWavePath] = useState('M 0 22 L 180 22');
  const [clipPlaying, setClipPlaying] = useState(false);
  const [activeMobileTile, setActiveMobileTile] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const waveBufRef = useRef<number[]>(new Array(36).fill(0));
  const tileRowRef = useRef<HTMLDivElement | null>(null);

  // Reset custom playback toggle when a new clip replaces the previous recording
  useEffect(() => {
    setClipPlaying(false);
  }, [lastRecording?.url]);

  // Smooth live waveform sparkline fed from Web Audio AnalyserNode (~15 fps, zero stall)
  useEffect(() => {
    if (collapsed) return;
    let alive = true;
    const id = window.setInterval(() => {
      if (!alive) return;
      const buf = waveBufRef.current;
      const hasSignal = synth.sampleWaveform(buf);
      const w = 180;
      const mid = 22;
      const amp = hasSignal ? 17 : 0;
      let d = '';
      for (let i = 0; i < buf.length; i++) {
        const x = (i / (buf.length - 1)) * w;
        const y = hasSignal
          ? mid + Math.max(-18, Math.min(18, buf[i] * amp * 2.2))
          : mid + Math.sin(i * 0.42 + performance.now() * 0.002) * (activeVoices > 0 ? 5.5 : 0.6);
        d += i === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      setWavePath(d);
    }, 90);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, [collapsed, synth, activeVoices]);

  // Circular radial ring gauge math for Hub Press Force (0..30 N)
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const pressRatio = Math.max(0, Math.min(1, pressState.forceN / 30));
  const ringOffset = ringCircumference * (1 - pressRatio);

  const accent = isDay ? '#0071e3' : proMode ? '#eab85a' : '#2dd4bf';
  const tileBase =
    'relative overflow-hidden rounded-2xl border border-black/[0.08] dark:border-white/[0.08] bg-white/95 dark:bg-[#121317]/95 shadow-lg px-3.5 py-2.5 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1.5';

  const handleTileScroll = () => {
    const el = tileRowRef.current;
    if (!el) return;
    const cardW = el.firstElementChild?.getBoundingClientRect().width ?? el.clientWidth;
    if (cardW <= 0) return;
    const idx = Math.max(0, Math.min(3, Math.round(el.scrollLeft / (cardW + 8))));
    setActiveMobileTile(idx);
  };

  const scrollToTile = (idx: number) => {
    const el = tileRowRef.current;
    if (!el) return;
    const child = el.children[idx] as HTMLElement | undefined;
    child?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    setActiveMobileTile(idx);
  };

  const mobileTileLabels = ['Play', 'Wave', 'Hub', 'Songs'] as const;

  return (
    <div
      className="fixed bottom-[max(0.6rem,env(safe-area-inset-bottom))] md:bottom-3.5 [@media(max-height:500px)]:bottom-1.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none px-2 sm:px-3"
      style={{ width: 'min(1240px, 100vw)' }}
    >
      {hintText && !collapsed && (
        <div className="hidden lg:block mb-1.5 text-[11px] text-black dark:text-white tracking-wide whitespace-nowrap">
          {hintText}
        </div>
      )}

      {/* Dock controls bar tabs anchored flush on top edge */}
      <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          onClick={onToggleCamera}
          aria-pressed={cameraOpen}
          data-testid="camera-play-toggle"
          className={`flex items-center gap-1.5 min-h-[34px] px-2.5 sm:px-3 py-1 text-[11px] font-medium border border-b-0 rounded-t-xl transition-colors cursor-pointer whitespace-nowrap ${
            cameraOpen
              ? 'bg-[#0071e3] dark:bg-[#eab85a] text-white dark:text-[#0b0c0e] border-transparent'
              : 'text-black dark:text-white hover:opacity-75 bg-white/95 dark:bg-[#14151a]/95 border-black/[0.12] dark:border-white/[0.14]'
          }`}
        >
          <Camera className="w-3.5 h-3.5" />
          <span className="sm:hidden">{cameraOpen ? 'Cam On' : 'Camera'}</span>
          <span className="hidden sm:inline">{cameraOpen ? 'Camera On' : 'Live Camera'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (collapsed) onToggleCollapse();
            setKeysOpen((v) => !v);
          }}
          aria-expanded={keysOpen && !collapsed}
          className="flex items-center gap-1.5 min-h-[34px] px-2.5 sm:px-3 py-1 text-[11px] font-medium text-black dark:text-white hover:opacity-75 bg-white/95 dark:bg-[#14151a]/95 border border-b-0 border-black/[0.12] dark:border-white/[0.14] rounded-t-xl transition-opacity cursor-pointer whitespace-nowrap"
        >
          <Keyboard className="w-3.5 h-3.5" />
          <span className="sm:hidden">{keysOpen ? 'Hide' : `Keys (${wireCount})`}</span>
          <span className="hidden sm:inline">{keysOpen ? 'Hide Keys' : `All Keys (${wireCount})`}</span>
        </button>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Show console' : 'Hide console'}
          className="flex items-center gap-1 min-h-[34px] px-2.5 sm:px-3 py-1 text-[11px] font-medium text-black dark:text-white hover:opacity-75 bg-white/95 dark:bg-[#14151a]/95 border border-b-0 border-black/[0.12] dark:border-white/[0.14] rounded-t-xl transition-opacity cursor-pointer whitespace-nowrap"
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Console</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide</span>
            </>
          )}
        </button>
      </div>

      {!collapsed && (
        <div className="animate-dock-enter pointer-events-auto w-full flex flex-col gap-2">
          {/* Expandable Full-Wire Keyboard Matrix (1234567890, QWERTYUIOP, ASDFGHJKL;', ZXCVBNM,./) */}
          {keysOpen && (
            <div className={`${tileBase} py-2.5 flex flex-col gap-1.5 max-h-[42dvh] overflow-y-auto`}>
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 mb-0.5">
                <span className="text-[11px] text-black dark:text-white">
                  Tap any pad or use your keyboard
                </span>
                {maxKeyBanks > 1 && (
                  <div className="flex items-center gap-1">
                    {Array.from({ length: maxKeyBanks }).map((_, b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => onKeyBankChange(b)}
                        aria-pressed={keyBank === b}
                        className={`px-2 py-0.5 text-[10px] font-mono rounded-md transition-colors cursor-pointer ${
                          keyBank === b
                            ? 'bg-black/15 dark:bg-white/20 text-black dark:text-white font-semibold'
                            : 'text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10'
                        }`}
                      >
                        Bank {b + 1}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {KEY_ROWS.map((row) => {
                const activeKeys = row.keys.filter((k) => keyMapByKey.has(k));
                if (activeKeys.length === 0) return null;
                return (
                  <div key={row.id} className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    <span className="w-9 text-[10px] text-black dark:text-white font-mono shrink-0">
                      {row.label}
                    </span>
                    <div className="flex-1 flex lg:grid lg:grid-cols-11 gap-1 min-w-max lg:min-w-0">
                      {activeKeys.map((k) => {
                        const b = keyMapByKey.get(k)!;
                        const isActive = activeKeyFlash === k;
                        return (
                          <button
                            key={k}
                            type="button"
                            onClick={() => onTriggerBinding(b)}
                            title={`${b.wireId} · ${b.noteName} · Key ${k}`}
                            className={`flex flex-col items-center justify-center min-w-[44px] lg:min-w-0 min-h-[38px] lg:min-h-0 py-1 rounded-lg border text-[10px] transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#0071e3]/20 dark:bg-[#eab85a]/30 border-[#0071e3] dark:border-[#eab85a] text-[#0071e3] dark:text-[#fff6dc]'
                                : b.kind === 'vertical'
                                  ? 'bg-[#f5f5f7] dark:bg-white/[0.04] border-black/10 dark:border-white/10 text-black dark:text-white hover:bg-[#e8e8ed] dark:hover:bg-white/[0.12]'
                                  : 'bg-[#eef2f6] dark:bg-[#1a222c]/60 border-black/10 dark:border-white/10 text-black dark:text-white hover:bg-[#e2e7ec] dark:hover:bg-white/[0.12]'
                            }`}
                          >
                            <span className="font-semibold leading-tight tabular-nums">
                              {b.noteName}
                            </span>
                            <span className="font-mono text-[9px] text-black dark:text-white opacity-80 leading-tight">
                              {k}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Responsive Bento Console Grid (snap-swipeable cards on phones, 12-col bento on desktop) */}
          <div
            ref={tileRowRef}
            onScroll={handleTileScroll}
            className="flex lg:grid lg:grid-cols-12 gap-2 [@media(max-height:500px)]:gap-1.5 overflow-x-auto no-scrollbar snap-x snap-mandatory lg:snap-none pb-0.5 lg:overflow-visible"
          >
            {/* Tile 1: Performance & Audio Recording */}
            <div
              className={`${tileBase} shrink-0 snap-center w-[86vw] max-w-[340px] sm:w-[305px] sm:max-w-none lg:w-auto lg:min-w-0 lg:col-span-4 flex flex-col justify-between gap-2 [@media(max-height:500px)]:gap-1`}
              style={{
                backgroundImage: isDay
                  ? 'none'
                  : 'radial-gradient(circle at 96% 8%, rgba(234, 184, 90, 0.14), transparent 55%)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onStrumChord}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white dark:text-[#0b0c0e] bg-[#0071e3] dark:bg-[#eab85a] hover:opacity-90 rounded-xl transition-opacity whitespace-nowrap cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Strum</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleRecord}
                    aria-pressed={isRecording}
                    aria-label={isRecording ? 'Stop recording' : 'Record audio'}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                      isRecording
                        ? 'bg-[#ef4444]/15 dark:bg-[#ef4444]/20 border-[#ef4444]/60 text-[#dc2626] dark:text-[#fca5a5]'
                        : 'bg-[#f5f5f7] dark:bg-white/[0.04] border-black/[0.1] dark:border-white/[0.12] text-black dark:text-white hover:bg-[#e8e8ed] dark:hover:bg-white/[0.09]'
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <Square className="w-3 h-3 fill-current" />
                        <span className="font-mono tabular-nums">
                          {formatTimer(recordingElapsedSec)}
                        </span>
                      </>
                    ) : (
                      <>
                        <Circle className="w-3 h-3 text-[#f87171] fill-[#f87171]" />
                        <span>Rec</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={onStopAll}
                    aria-label="Silence all strings"
                    title="Silence all strings"
                    className="p-1.5 text-black dark:text-white hover:opacity-75 bg-[#f5f5f7] dark:bg-white/[0.04] hover:bg-[#e8e8ed] dark:hover:bg-white/[0.09] border border-black/[0.1] dark:border-white/[0.12] rounded-xl transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-pressed={muted}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="p-1.5 text-black dark:text-white hover:opacity-75 bg-[#f5f5f7] dark:bg-white/[0.04] hover:bg-[#e8e8ed] dark:hover:bg-white/[0.09] border border-black/[0.1] dark:border-white/[0.12] rounded-xl transition-colors cursor-pointer"
                >
                  {muted ? (
                    <VolumeX className="w-3.5 h-3.5 text-amber-500" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                {/* Pedals */}
                <div className="flex items-center gap-1 p-0.5 bg-[#f5f5f7] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.08] rounded-xl">
                  <button
                    type="button"
                    onClick={onToggleSustain}
                    aria-pressed={sustainOn}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      sustainOn
                        ? 'bg-[#0071e3] dark:bg-[#eab85a] text-white dark:text-[#090b0e]'
                        : 'text-black dark:text-white hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    Sustain
                  </button>
                  <button
                    type="button"
                    onClick={onToggleFreeze}
                    aria-pressed={freezeOn}
                    className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                      freezeOn
                        ? 'bg-[#38bdf8] text-[#06121b]'
                        : 'text-black dark:text-white hover:bg-black/5 dark:hover:bg-white/10'
                    }`}
                  >
                    <Snowflake className="w-3 h-3" />
                    <span>Freeze</span>
                  </button>
                </div>

                {/* Interaction Mode + Lock 3D View */}
                <div className="flex items-center gap-1">
                  <div
                    className="flex items-center gap-0.5 p-0.5 bg-[#f5f5f7] dark:bg-white/[0.04] border border-black/[0.08] dark:border-white/[0.08] rounded-xl"
                    role="group"
                    aria-label="Interaction mode"
                  >
                    {(
                      [
                        { id: 'play', label: 'Pluck', Icon: Music },
                        { id: 'press', label: 'Press', Icon: Hand },
                        { id: 'orbit', label: 'Orbit', Icon: Move3d },
                      ] as const
                    ).map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onModeChange(id)}
                        aria-pressed={mode === id}
                        title={label}
                        aria-label={label}
                        className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                          mode === id
                            ? 'bg-white dark:bg-white/[0.16] text-black dark:text-white shadow-sm'
                            : 'text-black dark:text-white opacity-70 hover:opacity-100'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={onToggleViewLock}
                    aria-pressed={viewLocked}
                    aria-label={viewLocked ? 'Unlock 3D view' : 'Lock 3D view'}
                    title={viewLocked ? '3D locked (click to unlock)' : 'Lock 3D camera dragging'}
                    className={`p-1.5 rounded-xl border transition-colors cursor-pointer ${
                      viewLocked
                        ? 'bg-[#0071e3]/15 dark:bg-[#eab85a]/22 border-[#0071e3]/50 dark:border-[#eab85a]/65 text-[#0071e3] dark:text-[#f7dc98]'
                        : 'bg-[#f5f5f7] dark:bg-white/[0.04] border-black/[0.1] dark:border-white/[0.12] text-black dark:text-white hover:bg-[#e8e8ed] dark:hover:bg-white/[0.09]'
                    }`}
                  >
                    {viewLocked ? (
                      <Lock className="w-3.5 h-3.5" />
                    ) : (
                      <Unlock className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              {(lastRecording || recordingError) && (
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-black/[0.08] dark:border-white/[0.06] text-[11px]">
                  {recordingError ? (
                    <span className="text-amber-600 dark:text-amber-300 truncate">
                      {recordingError}
                    </span>
                  ) : lastRecording ? (
                    <>
                      <audio
                        ref={audioRef}
                        src={lastRecording.url}
                        onPlay={() => setClipPlaying(true)}
                        onPause={() => setClipPlaying(false)}
                        onEnded={() => setClipPlaying(false)}
                        className="hidden"
                        aria-label="Recorded performance playback"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const el = audioRef.current;
                          if (!el) return;
                          if (el.paused) {
                            void el.play();
                          } else {
                            el.pause();
                          }
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f5f5f7] dark:bg-white/[0.07] hover:bg-[#e8e8ed] dark:hover:bg-white/[0.13] border border-black/[0.08] dark:border-white/[0.08] text-black dark:text-white font-mono tabular-nums cursor-pointer whitespace-nowrap"
                      >
                        {clipPlaying ? (
                          <Square className="w-2.5 h-2.5 fill-current text-[#0071e3] dark:text-[#eab85a]" />
                        ) : (
                          <Play className="w-2.5 h-2.5 fill-current text-[#0071e3] dark:text-[#eab85a]" />
                        )}
                        <span>{formatTimer(lastRecording.durationSec)}</span>
                      </button>
                      <span className="text-[10px] text-black dark:text-white truncate flex-1">
                        {clipPlaying ? 'Playing take…' : 'Ready to play'}
                      </span>
                      <a
                        href={lastRecording.url}
                        download={`mattakokila-take.${lastRecording.ext}`}
                        className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#0071e3] dark:text-[#eab85a] hover:opacity-80 rounded-lg bg-[#f5f5f7] dark:bg-white/[0.06] border border-black/[0.08] dark:border-white/[0.07] whitespace-nowrap"
                      >
                        <Download className="w-3 h-3" />
                        <span>Save</span>
                      </a>
                    </>
                  ) : null}
                </div>
              )}
            </div>

            {/* Tile 2: Live Waveform Sparkline & Voices */}
            <div
              className={`${tileBase} shrink-0 snap-center w-[72vw] max-w-[260px] sm:w-[190px] sm:max-w-none lg:w-auto lg:min-w-0 lg:col-span-2 flex flex-col justify-between`}
              style={{
                backgroundImage: isDay
                  ? 'none'
                  : proMode
                    ? 'radial-gradient(circle at 8% 92%, rgba(234, 184, 90, 0.14), transparent 60%)'
                    : 'radial-gradient(circle at 8% 92%, rgba(45, 212, 191, 0.16), transparent 60%)',
              }}
            >
              <div className="flex items-baseline justify-between gap-1.5">
                <div>
                  <div className="text-base font-semibold font-mono tabular-nums text-black dark:text-white leading-none">
                    {lastWire ? lastWire.note : `${wireCount}`}
                  </div>
                  <div className="text-[10px] text-black dark:text-white mt-1 font-mono tabular-nums truncate">
                    {lastWire ? `${lastWire.id} · ${lastWire.freqHz.toFixed(0)}Hz` : 'Ready'}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-[11px] font-mono tabular-nums" style={{ color: accent }}>
                    {activeVoices} active
                  </div>
                </div>
              </div>

              <svg
                viewBox="0 0 180 44"
                className="w-full h-9 [@media(max-height:500px)]:h-6 mt-1"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d={wavePath}
                  fill="none"
                  stroke={accent}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>

            {/* Tile 3: Movable Hub Selector (Which Hub + When It Moves) + Ring Gauge */}
            <div
              className={`${tileBase} shrink-0 snap-center w-[86vw] max-w-[340px] sm:w-[270px] sm:max-w-none lg:w-auto lg:min-w-0 lg:col-span-3 flex items-center gap-2.5`}
              style={{
                backgroundImage: isDay
                  ? 'none'
                  : 'radial-gradient(circle at 12% 10%, rgba(234, 184, 90, 0.11), transparent 55%)',
              }}
            >
              <div className="relative w-11 h-11 [@media(max-height:500px)]:hidden shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 52 52" className="w-11 h-11 -rotate-90" aria-hidden="true">
                  <circle
                    cx="26"
                    cy="26"
                    r={ringRadius}
                    fill="none"
                    stroke={isDay ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.12)'}
                    strokeWidth="4.5"
                  />
                  <circle
                    cx="26"
                    cy="26"
                    r={ringRadius}
                    fill="none"
                    stroke={accent}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                  />
                </svg>
                <span className="absolute text-[9.5px] font-mono tabular-nums text-black dark:text-white font-medium">
                  {Math.round(pressRatio * 100)}%
                </span>
              </div>

              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <select
                    aria-label="Select movable hub"
                    value={selectedHub}
                    onChange={(e) => onSelectHub(parseInt(e.target.value, 10))}
                    className="bg-[#f5f5f7] dark:bg-[#181a20] border border-black/15 dark:border-white/15 text-black dark:text-white text-[10px] font-mono rounded-md px-1.5 py-0.5 min-w-0 cursor-pointer"
                  >
                    {movableHubs.map((h) => (
                      <option key={h.index} value={h.index}>
                        H{h.index} · R{h.ring}
                      </option>
                    ))}
                  </select>

                  <span className="text-[11px] font-mono tabular-nums text-black dark:text-white font-medium whitespace-nowrap">
                    {pressState.forceN.toFixed(0)} N
                  </span>

                  {pressState.forceN > 0.2 && (
                    <button
                      type="button"
                      onClick={onResetAllHubs}
                      title="Reset hub press force to 0 N"
                      className="text-[9px] uppercase tracking-wider text-black dark:text-white hover:opacity-70 cursor-pointer"
                    >
                      0
                    </button>
                  )}
                </div>

                <input
                  id="hub-press-slider"
                  type="range"
                  min={0}
                  max={30}
                  step={0.5}
                  value={pressState.forceN}
                  onChange={(e) => onPressForceChange(parseFloat(e.target.value))}
                  className="studio-slider w-full"
                />

                {/* When the selected hub moves */}
                <div
                  className="flex items-center justify-between gap-1"
                  role="group"
                  aria-label="Hub motion timing"
                >
                  {(
                    [
                      { id: 'manual', label: 'Manual' },
                      { id: 'on-pluck', label: 'On Pluck' },
                      { id: 'pulse', label: 'Pulse' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onHubScheduleChange(opt.id)}
                      aria-pressed={hubSchedule === opt.id}
                      className={`flex-1 py-0.5 text-[9.5px] rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                        hubSchedule === opt.id
                          ? 'bg-black dark:bg-white border-transparent text-white dark:text-black font-medium'
                          : 'bg-[#f5f5f7] dark:bg-white/[0.03] border-black/10 dark:border-white/10 text-black dark:text-white hover:bg-[#e8e8ed] dark:hover:bg-white/[0.09]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Tile 4: Curated Melodies + Scale / Modules / Camera */}
            <div
              className={`${tileBase} shrink-0 snap-center w-[86vw] max-w-[340px] sm:w-[295px] sm:max-w-none lg:w-auto lg:min-w-0 lg:col-span-3 flex flex-col justify-between gap-2 [@media(max-height:500px)]:gap-1`}
              style={{
                backgroundImage: isDay
                  ? 'none'
                  : proMode
                    ? 'radial-gradient(circle at 95% 95%, rgba(234, 184, 90, 0.12), transparent 60%)'
                    : 'radial-gradient(circle at 95% 95%, rgba(56, 189, 248, 0.12), transparent 60%)',
              }}
            >
              {/* Curated Melodies 2x2 buttons */}
              <div className="grid grid-cols-2 gap-1">
                {MELODIES.map((m) => {
                  const playing = activeMelodyId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onToggleMelody(m.id)}
                      aria-pressed={playing}
                      className={`flex items-center gap-1 px-2 py-1 text-[11px] rounded-lg border transition-all duration-200 truncate cursor-pointer ${
                        playing
                          ? 'animate-melody-breathe bg-[#0071e3]/15 dark:bg-[#eab85a]/20 border-[#0071e3]/60 dark:border-[#eab85a]/65 text-[#0071e3] dark:text-[#ffdfa0] font-medium'
                          : 'bg-[#f5f5f7] dark:bg-white/[0.03] border-black/10 dark:border-white/10 text-black dark:text-white hover:bg-[#e8e8ed] dark:hover:bg-white/[0.09] active:scale-[0.97]'
                      }`}
                    >
                      {playing ? (
                        <Square className="w-2.5 h-2.5 shrink-0 fill-current" />
                      ) : (
                        <Play className="w-2.5 h-2.5 shrink-0" />
                      )}
                      <span className="truncate">{m.title}</span>
                    </button>
                  );
                })}
              </div>

              {/* Scale · Modules · Camera */}
              <div className="flex items-center justify-between gap-1.5">
                <select
                  aria-label="Tuning scale"
                  value={scaleId}
                  onChange={(e) => onScaleChange(e.target.value as ScaleId)}
                  className="bg-[#f5f5f7] dark:bg-[#181a20] border border-black/12 dark:border-white/12 text-black dark:text-white text-[10px] rounded-lg px-2 py-1 min-w-[76px] flex-1 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#0071e3] dark:focus-visible:ring-[#eab85a] cursor-pointer"
                >
                  {SCALE_LIST.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id === 'd-minor-pent'
                        ? 'D Minor'
                        : s.id === 'bhairav'
                          ? 'Bhairav'
                          : s.id === 'open-d9'
                            ? 'Open D9'
                            : 'Tanpura'}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-0.5 shrink-0" role="group" aria-label="Module count">
                  {([4, 8, 12] as ModuleCount[]).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onModulesChange(n)}
                      aria-pressed={modules === n}
                      className={`px-1.5 py-0.5 text-[10px] font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                        modules === n
                          ? 'bg-black dark:bg-white text-white dark:text-black font-medium'
                          : 'text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-0.5 shrink-0" role="group" aria-label="Camera views">
                  {(
                    [
                      { id: 'iso', label: 'Iso' },
                      { id: 'front', label: 'Fr' },
                      { id: 'end', label: 'Ax' },
                      { id: 'hub', label: 'Hub' },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => onCameraPresetChange(c.id)}
                      aria-pressed={cameraPreset === c.id}
                      className={`px-1.5 py-0.5 text-[10px] rounded-md transition-colors cursor-pointer ${
                        cameraPreset === c.id
                          ? 'bg-black dark:bg-white text-white dark:text-black font-medium'
                          : 'text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/10'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Mobile quick tile switcher labels (< lg only) */}
          <div
            className="flex lg:hidden items-center justify-center gap-3 self-center px-3 py-1 rounded-full bg-white/95 dark:bg-[#121317]/95 border border-black/[0.08] dark:border-white/[0.1] [@media(max-height:500px)]:hidden"
            aria-label="Console panel selector"
          >
            {mobileTileLabels.map((label, idx) => {
              const active = activeMobileTile === idx;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => scrollToTile(idx)}
                  aria-current={active ? 'true' : undefined}
                  className={`text-[10px] uppercase tracking-[0.09em] px-1 py-0.5 transition-colors cursor-pointer ${
                    active
                      ? 'text-[#0071e3] dark:text-[#eab85a] font-semibold border-b border-[#0071e3] dark:border-[#eab85a]'
                      : 'text-black/70 dark:text-white/70 hover:text-black dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
