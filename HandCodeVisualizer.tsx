import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { FINGER_CODE_TABLE, SINGLE_HAND_CODE_LABELS } from '../vision/handAnalyzer';

/**
 * Maps a single-hand code (1..10 or null) into exact 5-digit open booleans:
 * [thumb, index, middle, ring, pinky].
 */
export function codeToDigits(
  code: number | null
): { active: boolean; thumb: boolean; index: boolean; middle: boolean; ring: boolean; pinky: boolean } {
  switch (code) {
    case 1:
      return { active: true, thumb: false, index: true, middle: false, ring: false, pinky: false };
    case 2:
      return { active: true, thumb: false, index: true, middle: true, ring: false, pinky: false };
    case 3:
      return { active: true, thumb: false, index: true, middle: true, ring: true, pinky: false };
    case 4:
      return { active: true, thumb: false, index: true, middle: true, ring: true, pinky: true };
    case 5:
      return { active: true, thumb: true, index: true, middle: true, ring: true, pinky: true };
    case 6:
      return { active: true, thumb: true, index: false, middle: false, ring: false, pinky: false };
    case 7:
      return { active: true, thumb: true, index: true, middle: false, ring: false, pinky: false };
    case 8:
      return { active: true, thumb: true, index: true, middle: true, ring: false, pinky: false };
    case 9:
      return { active: true, thumb: true, index: true, middle: true, ring: true, pinky: false };
    case 10:
      return { active: true, thumb: false, index: false, middle: false, ring: false, pinky: false };
    default:
      return { active: false, thumb: false, index: false, middle: false, ring: false, pinky: false };
  }
}

interface SingleHandSvgProps {
  side: 'left' | 'right';
  code: number | null;
  compact?: boolean;
  darkOnly?: boolean;
  fast?: boolean;
}

/**
 * Crisp articulated anatomical SVG hand (palm facing camera).
 * Smoothly animates between open/curled finger positions and inactive lowered stance.
 * Left hand has thumb toward the center-right; Right hand mirrors it symmetrically.
 */
export function SingleHandSvg({
  side,
  code,
  compact = false,
  darkOnly = false,
  fast = false,
}: SingleHandSvgProps) {
  const digits = codeToDigits(code);
  const isFist = code === 10;
  const isRight = side === 'right';
  const durCls = fast ? 'duration-100' : 'duration-300';

  const inactiveClass = darkOnly ? 'text-white/25' : 'text-black/25 dark:text-white/25';
  const palmStrokeClass = digits.active
    ? darkOnly
      ? 'stroke-white/80 fill-white/[0.1]'
      : 'stroke-black/75 dark:stroke-white/80 fill-black/[0.06] dark:fill-white/[0.1]'
    : darkOnly
      ? 'stroke-white/25 fill-white/[0.02]'
      : 'stroke-black/25 dark:stroke-white/25 fill-black/[0.02] dark:fill-white/[0.02]';

  const openFingerClass = darkOnly
    ? 'fill-[#eab85a] stroke-[#fff6d8]'
    : 'fill-[#0071e3] dark:fill-[#eab85a] stroke-white dark:stroke-[#fff6d8]';

  const curledFingerClass = darkOnly
    ? 'fill-white/20 stroke-white/55'
    : 'fill-black/15 dark:fill-white/20 stroke-black/45 dark:stroke-white/55';

  // Coordinates designed for Left Hand in 100x120 viewBox (thumb on right side, pinky on left side)
  const fingerGeom = [
    { name: 'pinky', open: digits.pinky, x: 24, openY: 32, h: 36, w: 10 },
    { name: 'ring', open: digits.ring, x: 38, openY: 20, h: 46, w: 11 },
    { name: 'middle', open: digits.middle, x: 53, openY: 14, h: 52, w: 11.5 },
    { name: 'index', open: digits.index, x: 68, openY: 22, h: 44, w: 11 },
  ];

  const width = compact ? 30 : 108;
  const height = compact ? 36 : 128;

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 100 120"
      aria-hidden="true"
      className={`overflow-visible transition-all ${durCls} ease-[cubic-bezier(0.16,1,0.3,1)] ${
        compact ? 'w-[30px] h-[36px]' : 'w-[84px] h-[100px] sm:w-[108px] sm:h-[128px]'
      } ${
        digits.active ? 'opacity-100 translate-y-0' : `opacity-40 translate-y-2 ${inactiveClass}`
      }`}
    >
      <g transform={isRight ? 'translate(100, 0) scale(-1, 1)' : undefined}>
        {/* Wrist & forearm stub */}
        <rect
          x={34}
          y={94}
          width={36}
          height={18}
          rx={6}
          strokeWidth={compact ? 2.8 : 2}
          className={`transition-colors ${durCls} ${palmStrokeClass}`}
        />

        {/* Palm silhouette */}
        <path
          d="M 21 68 C 21 56, 26 52, 34 52 L 69 52 C 77 52, 81 58, 80 70 L 76 92 C 74 100, 66 102, 50 102 C 32 102, 24 98, 22 86 Z"
          strokeWidth={compact ? 2.8 : 2}
          className={`transition-colors ${durCls} ${palmStrokeClass}`}
        />

        {/* Four fingers (Pinky, Ring, Middle, Index) */}
        {fingerGeom.map((f) => {
          const isOpen = digits.active && f.open;
          // Open finger extends cleanly upward; curled finger folds neatly down over upper palm
          const rectY = isOpen ? f.openY : 51;
          const rectH = isOpen ? f.h : 19;
          return (
            <g
              key={f.name}
              className={`transition-all ${durCls} ease-[cubic-bezier(0.16,1,0.3,1)]`}
            >
              <rect
                x={f.x - f.w / 2}
                y={rectY}
                width={f.w}
                height={rectH}
                rx={f.w / 2}
                strokeWidth={compact ? 2.4 : 1.7}
                className={`transition-all ${durCls} ${
                  isOpen ? openFingerClass : digits.active ? curledFingerClass : palmStrokeClass
                }`}
              />
              {/* Subtle finger knuckle joint line on full-size view */}
              {!compact && isOpen && (
                <line
                  x1={f.x - f.w * 0.28}
                  y1={rectY + rectH * 0.42}
                  x2={f.x + f.w * 0.28}
                  y2={rectY + rectH * 0.42}
                  strokeWidth={1.3}
                  className="stroke-white/45 dark:stroke-black/25"
                />
              )}
            </g>
          );
        })}

        {/* Thumb (rotates cleanly outward when open, tucks across front of fist when closed) */}
        <g
          className={`transition-transform ${durCls} ease-[cubic-bezier(0.16,1,0.3,1)]`}
          style={{
            transformOrigin: '76px 82px',
            transform:
              digits.active && digits.thumb
                ? 'rotate(36deg)'
                : isFist
                  ? 'rotate(-68deg) translate(2px, -4px)'
                  : 'rotate(-40deg) translate(0px, -2px)',
          }}
        >
          <rect
            x={70}
            y={50}
            width={12}
            height={36}
            rx={6}
            strokeWidth={compact ? 2.4 : 1.7}
            className={`transition-all ${durCls} ${
              digits.active && digits.thumb
                ? openFingerClass
                : digits.active
                  ? curledFingerClass
                  : palmStrokeClass
            }`}
          />
        </g>

        {/* Crisp fist curl crease across knuckles on full-size fist state */}
        {!compact && isFist && (
          <path
            d="M 27 65 Q 50 72 73 65"
            fill="none"
            strokeWidth={1.6}
            className={darkOnly ? 'stroke-white/35' : 'stroke-black/30 dark:stroke-white/35'}
          />
        )}
      </g>
    </svg>
  );
}

/**
 * Mini side-by-side Left + Right hand pose graphic for inline tables & charts (1..27).
 */
export function DualHandThumbnail({
  number,
  darkOnly = false,
}: {
  number: number;
  darkOnly?: boolean;
}) {
  const entry = FINGER_CODE_TABLE[number - 1] ?? FINGER_CODE_TABLE[0];
  return (
    <div className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
      <SingleHandSvg side="left" code={entry.leftCode} compact darkOnly={darkOnly} />
      <SingleHandSvg side="right" code={entry.rightCode} compact darkOnly={darkOnly} />
    </div>
  );
}

interface AnimatedHandCodeStageProps {
  activeNumber?: number;
  hoveredNumber?: number | null;
  onSelectNumber?: (num: number) => void;
  autoPlayDefault?: boolean;
  darkOnly?: boolean;
}

/**
 * Smooth looping animated GIF-style showcase stepping through BOTH hands from 1 to 27.
 * Hovering any number 1–27 (or table row) instantly previews that exact hand sign.
 */
export function AnimatedHandCodeStage({
  activeNumber,
  hoveredNumber = null,
  onSelectNumber,
  autoPlayDefault = true,
  darkOnly = false,
}: AnimatedHandCodeStageProps) {
  const [internalNum, setInternalNum] = useState(1);
  const [hoveredScrubberNum, setHoveredScrubberNum] = useState<number | null>(null);
  const [playing, setPlaying] = useState(autoPlayDefault);

  const selectedNum = activeNumber ?? internalNum;
  const effectiveHovered = hoveredNumber ?? hoveredScrubberNum;
  const isHoverPreview = effectiveHovered !== null;
  const displayNum = effectiveHovered ?? selectedNum;

  const setNum = (next: number) => {
    const wrapped = ((next - 1 + 27) % 27) + 1;
    if (onSelectNumber) {
      onSelectNumber(wrapped);
    } else {
      setInternalNum(wrapped);
    }
  };

  const advanceRef = useRef<() => void>(() => {});
  advanceRef.current = () => {
    setNum(selectedNum + 1);
  };

  useEffect(() => {
    if (!playing || isHoverPreview) return;
    const id = window.setInterval(() => {
      advanceRef.current();
    }, 750);
    return () => window.clearInterval(id);
  }, [playing, isHoverPreview]);

  const entry = FINGER_CODE_TABLE[displayNum - 1] ?? FINGER_CODE_TABLE[0];

  const surfaceCls = darkOnly
    ? 'bg-white/[0.04] border-white/15 text-white'
    : 'bg-[#f5f5f7] dark:bg-white/[0.03] border-black/[0.08] dark:border-white/[0.09] text-black dark:text-white';
  const mutedCls = darkOnly ? 'text-white/65' : 'text-[#424245] dark:text-[#a1a1a6]';
  const accentCls = darkOnly ? 'text-[#eab85a]' : 'text-[#0071e3] dark:text-[#eab85a]';

  return (
    <div className={`rounded-2xl border p-4 sm:p-5 ${surfaceCls}`}>
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        {/* Both Articulated Animated Hands */}
        <div className="flex items-end justify-center gap-6 sm:gap-10 py-1">
          <div className="flex flex-col items-center gap-1">
            <SingleHandSvg side="left" code={entry.leftCode} darkOnly={darkOnly} fast={isHoverPreview} />
            <span className={`text-[11px] font-mono tabular-nums ${entry.leftCode ? accentCls : mutedCls}`}>
              Left · {entry.leftCode ? SINGLE_HAND_CODE_LABELS[entry.leftCode] : 'Down'}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <SingleHandSvg side="right" code={entry.rightCode} darkOnly={darkOnly} fast={isHoverPreview} />
            <span className={`text-[11px] font-mono tabular-nums ${entry.rightCode ? accentCls : mutedCls}`}>
              Right · {entry.rightCode ? SINGLE_HAND_CODE_LABELS[entry.rightCode] : 'Down'}
            </span>
          </div>
        </div>

        {/* Live String Number, Formula & Controls */}
        <div className="flex flex-col items-center sm:items-end text-center sm:text-right gap-2 min-w-[185px]">
          <div className={`text-4xl sm:text-5xl font-semibold font-mono tabular-nums leading-none ${accentCls}`}>
            {entry.number}
          </div>
          <div className="text-sm font-medium leading-tight">
            {entry.leftCode && entry.rightCode
              ? `Fist + ${entry.rightLabel}`
              : entry.leftCode
                ? entry.leftLabel
                : entry.rightLabel}
          </div>
          <div className={`text-xs font-mono tabular-nums ${mutedCls}`}>
            {isHoverPreview ? `Preview · ${entry.formula}` : `Formula: ${entry.formula} · String ${entry.number} of 27`}
          </div>

          <div className="flex items-center gap-1.5 mt-1">
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setNum(selectedNum - 1);
              }}
              aria-label="Previous hand pose"
              className="p-1.5 rounded-lg border border-black/15 dark:border-white/20 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-pressed={playing}
              aria-label={playing ? 'Pause hand animation' : 'Play hand animation'}
              className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-opacity hover:opacity-90 cursor-pointer ${
                darkOnly
                  ? 'bg-[#eab85a] text-[#090b0e]'
                  : 'bg-[#0071e3] dark:bg-[#eab85a] text-white dark:text-[#090b0e]'
              }`}
            >
              {playing ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{playing ? 'Pause' : 'Play 1–27'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setNum(selectedNum + 1);
              }}
              aria-label="Next hand pose"
              className="p-1.5 rounded-lg border border-black/15 dark:border-white/20 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Quick 1–27 Pose Scrubber — Hover to instantly preview any sign */}
      <div
        className="mt-4 pt-3 border-t border-black/[0.07] dark:border-white/[0.08] flex flex-wrap justify-center gap-1"
        onMouseLeave={() => setHoveredScrubberNum(null)}
      >
        {FINGER_CODE_TABLE.map((row) => {
          const isShown = row.number === displayNum;
          const isSelected = row.number === selectedNum;
          const poseSummary =
            row.leftCode && row.rightCode
              ? `Left Fist + Right ${row.rightLabel}`
              : row.leftCode
                ? `Left: ${row.leftLabel}`
                : `Right: ${row.rightLabel}`;
          return (
            <button
              key={row.number}
              type="button"
              title={`${row.number} · ${poseSummary} (${row.formula})`}
              onMouseEnter={() => setHoveredScrubberNum(row.number)}
              onFocus={() => setHoveredScrubberNum(row.number)}
              onBlur={() => setHoveredScrubberNum(null)}
              onClick={() => {
                setPlaying(false);
                setNum(row.number);
              }}
              aria-pressed={isSelected}
              className={`w-8 h-8 sm:w-6 sm:h-6 text-[11px] sm:text-[10px] font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                isShown
                  ? darkOnly
                    ? 'bg-[#eab85a] text-[#090b0e] font-semibold'
                    : 'bg-[#0071e3] dark:bg-[#eab85a] text-white dark:text-[#090b0e] font-semibold'
                  : isSelected
                    ? darkOnly
                      ? 'ring-1 ring-[#eab85a]/70 text-[#eab85a] font-medium'
                      : 'ring-1 ring-[#0071e3]/60 dark:ring-[#eab85a]/70 text-[#0071e3] dark:text-[#eab85a] font-medium'
                    : darkOnly
                      ? 'text-white/70 hover:bg-white/12'
                      : 'text-black/70 dark:text-white/70 hover:bg-black/10 dark:hover:bg-white/12'
              }`}
            >
              {row.number}
            </button>
          );
        })}
      </div>
    </div>
  );
}
