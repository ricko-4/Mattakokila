import { useEffect, useState } from 'react';
import { Camera, Hand, Hash, X } from 'lucide-react';
import { CameraPlayMode, FINGER_CODE_TABLE } from '../vision/handAnalyzer';
import { AnimatedHandCodeStage, DualHandThumbnail } from './HandCodeVisualizer';

interface CameraGuideModalProps {
  selectedMode: CameraPlayMode;
  onSelectMode: (mode: CameraPlayMode) => void;
  onStartCamera: () => void;
  onClose: () => void;
  wireCount: number;
}

const LEFT_GROUP = FINGER_CODE_TABLE.slice(0, 10);
const RIGHT_GROUP = FINGER_CODE_TABLE.slice(10, 20);
const COMBO_GROUP = FINGER_CODE_TABLE.slice(20, 27);

export default function CameraGuideModal({
  selectedMode,
  onSelectMode,
  onStartCamera,
  onClose,
  wireCount,
}: CameraGuideModalProps) {
  const [previewNumber, setPreviewNumber] = useState(1);
  const [hoveredNumber, setHoveredNumber] = useState<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-guide-title"
      data-testid="camera-guide-modal"
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-[920px] max-h-[94dvh] sm:max-h-[90dvh] flex flex-col rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#101216] text-black dark:text-white shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-5 border-b border-black/[0.08] dark:border-white/[0.08]">
          <div>
            <h2
              id="camera-guide-title"
              className="text-xl font-semibold tracking-tight text-balance"
            >
              Live Camera Play Guide
            </h2>
            <p className="mt-1 text-sm text-[#424245] dark:text-[#a1a1a6]">
              My 3D Mattakokilā floats directly over your webcam. Choose how you want your hands to play its {wireCount} strings before starting the camera.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="p-2 rounded-lg text-black/65 dark:text-white/65 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5 sm:space-y-6">
          {/* Mode Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Camera play mode">
            <button
              type="button"
              role="radio"
              aria-checked={selectedMode === 'pluck'}
              onClick={() => onSelectMode('pluck')}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                selectedMode === 'pluck'
                  ? 'border-[#0071e3] dark:border-[#eab85a] bg-[#0071e3]/[0.06] dark:bg-[#eab85a]/[0.09]'
                  : 'border-black/10 dark:border-white/10 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Hand className="w-4 h-4 text-[#0071e3] dark:text-[#eab85a]" />
                <span>Option 1 · Grab &amp; Sweep</span>
              </div>
              <p className="mt-1.5 text-xs text-[#424245] dark:text-[#a1a1a6] leading-relaxed">
                Move your hands across the frame to strum strings live, point to pick solo notes, pinch to bend pitch, or hold gestures for sustain and mute.
              </p>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={selectedMode === 'finger-code'}
              onClick={() => onSelectMode('finger-code')}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                selectedMode === 'finger-code'
                  ? 'border-[#0071e3] dark:border-[#eab85a] bg-[#0071e3]/[0.06] dark:bg-[#eab85a]/[0.09]'
                  : 'border-black/10 dark:border-white/10 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold text-sm">
                <Hash className="w-4 h-4 text-[#0071e3] dark:text-[#eab85a]" />
                <span>Option 2 · Finger Code (1–27)</span>
              </div>
              <p className="mt-1.5 text-xs text-[#424245] dark:text-[#a1a1a6] leading-relaxed">
                Play any of the 27 strings accurately using exact Left Hand, Right Hand, and Left Fist + Right Hand finger combinations.
              </p>
            </button>
          </div>

          {/* Grab & Sweep Details */}
          {selectedMode === 'pluck' ? (
            <div className="space-y-3">
              <h3 className="text-xs font-medium uppercase tracking-[0.08em] text-[#424245] dark:text-[#a1a1a6]">
                How Grab &amp; Sweep Works
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 text-sm border-t border-black/[0.08] dark:border-white/[0.08] pt-4">
                <div>
                  <div className="font-medium">Sweep open hand</div>
                  <div className="text-xs text-[#424245] dark:text-[#a1a1a6] mt-0.5">
                    Cross virtual string lanes to strum. Faster motion plays louder.
                  </div>
                </div>
                <div>
                  <div className="font-medium">Point index finger</div>
                  <div className="text-xs text-[#424245] dark:text-[#a1a1a6] mt-0.5">
                    Solo mode isolates only your index fingertip for clean single notes.
                  </div>
                </div>
                <div>
                  <div className="font-medium">Pinch thumb &amp; index</div>
                  <div className="text-xs text-[#424245] dark:text-[#a1a1a6] mt-0.5">
                    Squeeze and pull downward to bend hub tension and morph chord pitches.
                  </div>
                </div>
                <div>
                  <div className="font-medium">Hold peace sign (V)</div>
                  <div className="text-xs text-[#424245] dark:text-[#a1a1a6] mt-0.5">
                    Toggles electromagnetic sustain on or off without touching the screen.
                  </div>
                </div>
                <div>
                  <div className="font-medium">Hold closed fist</div>
                  <div className="text-xs text-[#424245] dark:text-[#a1a1a6] mt-0.5">
                    Smoothly damps and silences all vibrating strings.
                  </div>
                </div>
                <div>
                  <div className="font-medium">Flick downward</div>
                  <div className="text-xs text-[#424245] dark:text-[#a1a1a6] mt-0.5">
                    Sharp downward pluck triggers the exact string directly below your finger.
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Exact 1–27 Two-Hand Finger Code Animated Guide + Complete Visual Chart */
            <div className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-xs font-medium uppercase tracking-[0.08em] text-[#424245] dark:text-[#a1a1a6]">
                  Animated Both-Hands Guide (1–27)
                </h3>
                <span className="text-xs text-[#424245] dark:text-[#a1a1a6]">
                  Hover or click any number or row to preview its exact hand sign
                </span>
              </div>

              <AnimatedHandCodeStage
                activeNumber={previewNumber}
                hoveredNumber={hoveredNumber}
                onSelectNumber={setPreviewNumber}
                autoPlayDefault={true}
              />

              <div
                className="grid grid-cols-1 lg:grid-cols-3 gap-4"
                onMouseLeave={() => setHoveredNumber(null)}
              >
                {[
                  { title: 'Strings 1–10 · Left Hand', rows: LEFT_GROUP, hand: 'left' as const },
                  { title: 'Strings 11–20 · Right Hand', rows: RIGHT_GROUP, hand: 'right' as const },
                  { title: 'Strings 21–27 · Fist + Right', rows: COMBO_GROUP, hand: 'combo' as const },
                ].map((group) => (
                  <div
                    key={group.title}
                    className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] overflow-hidden"
                  >
                    <div className="px-3 py-2 text-[11px] font-semibold bg-black/[0.03] dark:bg-white/[0.04] border-b border-black/[0.07] dark:border-white/[0.07]">
                      {group.title}
                    </div>
                    <table className="w-full text-[11px] border-collapse">
                      <tbody>
                        {group.rows.map((row) => {
                          const isHighlighted = (hoveredNumber ?? previewNumber) === row.number;
                          return (
                            <tr
                              key={row.number}
                              onMouseEnter={() => setHoveredNumber(row.number)}
                              onClick={() => setPreviewNumber(row.number)}
                              className={`border-b last:border-b-0 border-black/[0.05] dark:border-white/[0.05] cursor-pointer transition-colors ${
                                isHighlighted
                                  ? 'bg-[#0071e3]/[0.08] dark:bg-[#eab85a]/[0.14]'
                                  : 'hover:bg-black/[0.025] dark:hover:bg-white/[0.04]'
                              }`}
                            >
                              <td className="py-1.5 pl-2.5 pr-1.5 font-mono tabular-nums font-semibold text-[#0071e3] dark:text-[#eab85a] w-7">
                                {row.number}
                              </td>
                              <td className="py-1 pr-1.5 w-16">
                                <DualHandThumbnail number={row.number} />
                              </td>
                              <td className="py-1.5 pr-2 text-black/90 dark:text-white/90 truncate">
                                {group.hand === 'left'
                                  ? row.leftLabel
                                  : group.hand === 'right'
                                    ? row.rightLabel
                                    : `Fist + ${row.rightLabel}`}
                              </td>
                              <td className="py-1.5 pr-2.5 text-right font-mono tabular-nums text-[10px] text-[#424245] dark:text-[#a1a1a6] whitespace-nowrap">
                                {row.formula}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Setup Tips */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#424245] dark:text-[#a1a1a6] pt-2 border-t border-black/[0.06] dark:border-white/[0.06]">
            <span>Keep good front lighting</span>
            <span aria-hidden="true">·</span>
            <span>Frame hands at chest height</span>
            <span aria-hidden="true">·</span>
            <span>Switch modes live anytime inside camera</span>
            <span aria-hidden="true">·</span>
            <span>Press Esc to exit</span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 sm:gap-2.5 px-4 sm:px-6 py-3 sm:py-4 border-t border-black/[0.08] dark:border-white/[0.08] bg-black/[0.02] dark:bg-white/[0.02]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-black/80 dark:text-white/80 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onStartCamera}
            data-testid="camera-guide-start"
            className="flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0071e3] dark:bg-[#eab85a] text-white dark:text-[#0b0c0e] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Start Live Camera</span>
          </button>
        </div>
      </div>
    </div>
  );
}
