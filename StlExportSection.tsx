import { RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { Code2, Copy, Check, Download, Pause, Play, X } from 'lucide-react';
import { TensegrityAssembly } from '../engine/tensegrity';
import {
  COLLAPSIBLE_COMPONENTS,
  CadComponentDef,
  CadVariant,
  EARLY_COMPONENTS,
  STANDARD_COMPONENTS,
  computeCollapseMetrics,
  exportComponentToStl,
  triggerBlobDownload,
} from '../cad/mattakokilaStl';
import LiveStlViewer from './LiveStlViewer';

interface StlExportSectionProps {
  assembly: TensegrityAssembly;
}

/**
 * Cycles through every CAD component waiting 1 s at each part.
 * Clicking any component pauses auto-cycling so the user can inspect it;
 * leaving the page, switching tabs, blurring the window, or scrolling the
 * section completely out of view restarts auto-cycling automatically.
 */
function useAutoCycleComponents(
  items: ReadonlyArray<CadComponentDef>,
  sectionRef: RefObject<HTMLElement | null>,
  intervalMs = 1000
) {
  const [activeId, setActiveId] = useState<string>(items[0]?.id ?? 'full-assembly');
  const [isAuto, setIsAuto] = useState<boolean>(true);
  const wasVisibleRef = useRef<boolean>(false);

  // Advance every 1 second while auto-cycling
  useEffect(() => {
    if (!isAuto || items.length <= 1) return;
    const id = window.setInterval(() => {
      setActiveId((prev) => {
        const idx = items.findIndex((it) => it.id === prev);
        const nextIdx = idx < 0 ? 0 : (idx + 1) % items.length;
        return items[nextIdx].id;
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [isAuto, items, intervalMs]);

  // Restart auto-cycling whenever user leaves the tab or window
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        setIsAuto(true);
      }
    };
    const handleBlur = () => {
      setIsAuto(true);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // Restart auto-cycling when the section is scrolled completely out of view
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          wasVisibleRef.current = true;
        } else if (wasVisibleRef.current) {
          wasVisibleRef.current = false;
          setIsAuto(true);
        }
      },
      { threshold: 0 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [sectionRef]);

  const selectForInspection = useCallback((id: string) => {
    setActiveId(id);
    setIsAuto(false);
  }, []);

  const toggleAuto = useCallback(() => {
    setIsAuto((prev) => !prev);
  }, []);

  return { activeId, isAuto, selectForInspection, toggleAuto };
}

export default function StlExportSection({ assembly }: StlExportSectionProps) {
  const stdSectionRef = useRef<HTMLElement | null>(null);
  const colSectionRef = useRef<HTMLElement | null>(null);
  const earlySectionRef = useRef<HTMLElement | null>(null);

  const stdTour = useAutoCycleComponents(STANDARD_COMPONENTS, stdSectionRef, 1000);
  const colTour = useAutoCycleComponents(COLLAPSIBLE_COMPONENTS, colSectionRef, 1000);
  const earlyTour = useAutoCycleComponents(EARLY_COMPONENTS, earlySectionRef, 1000);

  const [collapsePct, setCollapsePct] = useState<number>(0);
  const [autoPlay, setAutoPlay] = useState(true);

  const [rawModal, setRawModal] = useState<{
    filename: string;
    ascii: string;
    triangles: number;
    variant: CadVariant;
    componentId: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Brisk continuous 2.8 s shrink & expand loop with zero stillness pause
  useEffect(() => {
    if (!autoPlay) return;
    let rafId = 0;
    const startMs = performance.now();
    let lastCommitMs = -100;
    let lastVal = -1;
    const cycleMs = 2800;

    const tick = (now: number) => {
      if (now - lastCommitMs >= 42) {
        const p = ((now - startMs) % cycleMs) / cycleMs;
        const val = 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
        if (Math.abs(val - lastVal) >= 0.005) {
          lastCommitMs = now;
          lastVal = val;
          setCollapsePct(val);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [autoPlay]);

  // Restart collapse auto-play too if the user leaves the tab/window
  useEffect(() => {
    const restart = () => setAutoPlay(true);
    const onVis = () => {
      if (document.hidden) restart();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', restart);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', restart);
    };
  }, []);

  const metrics = computeCollapseMetrics(assembly, collapsePct);

  const handleToggleAnimate = () => {
    setAutoPlay((p) => !p);
  };

  const handleDownload = (variant: CadVariant, componentId: string, binary = true) => {
    const key = `${variant}:${componentId}:${binary ? 'bin' : 'asc'}`;
    setBusyKey(key);
    window.setTimeout(() => {
      try {
        const result = exportComponentToStl(assembly, {
          collapsible: variant === 'collapsible',
          variant,
          collapsePct: variant === 'collapsible' ? collapsePct : 0,
          componentId,
          binary,
        });
        triggerBlobDownload(result.blob, result.filename);
      } finally {
        setBusyKey(null);
      }
    }, 10);
  };

  const handleInspectRaw = (variant: CadVariant, componentId: string) => {
    const result = exportComponentToStl(assembly, {
      collapsible: variant === 'collapsible',
      variant,
      collapsePct: variant === 'collapsible' ? collapsePct : 0,
      componentId,
      binary: false,
    });
    setCopied(false);
    setRawModal({
      filename: result.filename,
      ascii: result.asciiPreview,
      triangles: result.triangles,
      variant,
      componentId,
    });
  };

  const handleCopyRaw = async () => {
    if (!rawModal) return;
    try {
      await navigator.clipboard.writeText(rawModal.ascii);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  const renderSidebar = (
    items: ReadonlyArray<CadComponentDef>,
    variant: CadVariant,
    activeId: string,
    onSelect: (id: string) => void
  ) => (
    <aside
      aria-label={
        variant === 'collapsible'
          ? 'Collapsible STL components'
          : variant === 'early'
            ? 'Earliest 3-strut array STL components'
            : 'Actual design STL components'
      }
      className="order-2 lg:order-1 lg:col-span-4 border-t border-black/[0.12] dark:border-white/[0.12]"
    >
      <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 divide-y divide-black/[0.08] dark:divide-white/[0.08] sm:gap-x-4 lg:gap-x-0 max-h-[260px] sm:max-h-none overflow-y-auto lg:overflow-visible">
        {items.map((item) => {
          const isSelected = activeId === item.id;
          const binKey = `${variant}:${item.id}:bin`;
          return (
            <li
              key={`${variant}-${item.id}`}
              className={`flex items-center justify-between gap-2 min-h-[42px] lg:min-h-0 py-2 px-2 transition-colors ${
                isSelected
                  ? 'bg-[#0071e3]/[0.07] dark:bg-[#eab85a]/[0.11]'
                  : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelect(item.id)}
                className={`flex-1 text-left text-[12.5px] leading-tight truncate cursor-pointer py-1 ${
                  isSelected
                    ? 'font-semibold text-black dark:text-white'
                    : 'text-[#424245] dark:text-[#b4b4ba] hover:text-black dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
              <button
                type="button"
                onClick={() => handleDownload(variant, item.id, true)}
                aria-label={`Download ${item.label} STL`}
                className="shrink-0 inline-flex items-center gap-1 py-1 px-1.5 text-[11px] font-mono font-semibold text-[#0071e3] dark:text-[#f4d88c] hover:opacity-75 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                <span>{busyKey === binKey ? '…' : '.STL'}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );

  const renderTourToggle = (isAuto: boolean, onToggle: () => void) => (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={isAuto}
      className="inline-flex items-center gap-1 text-[#424245] dark:text-[#a1a1a6] hover:text-black dark:hover:text-white transition-colors cursor-pointer"
    >
      {isAuto ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
      <span>{isAuto ? 'Auto 1s' : 'Resume auto'}</span>
    </button>
  );

  return (
    <>
      {/* STL Model 1 — Actual Full Rigid Design + Auto-Cycling Component Sidebar */}
      <section
        ref={stdSectionRef}
        data-testid="stl-standard-section"
        className="py-12 sm:py-16 border-t border-black/[0.12] dark:border-white/[0.12]"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[15px] sm:text-[17px] font-semibold tracking-[-0.012em] text-[#0071e3] dark:text-[#f4d88c]">
              Live STL 01 · Actual Design
            </p>
            <h2
              className="mt-1.5 font-semibold tracking-[-0.028em] text-black dark:text-white leading-[1.08]"
              style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.35rem)' }}
            >
              Every component I designed, ready as its own raw STL.
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[12px]">
            {renderTourToggle(stdTour.isAuto, stdTour.toggleAuto)}
            <button
              type="button"
              onClick={() => handleInspectRaw('standard', stdTour.activeId)}
              className="inline-flex items-center gap-1 text-[#424245] dark:text-[#a1a1a6] hover:text-black dark:hover:text-white transition-colors cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>View ASCII</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownload('standard', stdTour.activeId, true)}
              className="inline-flex items-center gap-1.5 font-semibold text-[#0071e3] dark:text-[#f4d88c] border-b border-[#0071e3] dark:border-[#f4d88c] pb-0.5 hover:opacity-75 transition-opacity cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download selected .STL</span>
            </button>
          </div>
        </div>

        <div className="mt-5 sm:mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {renderSidebar(
            STANDARD_COMPONENTS,
            'standard',
            stdTour.activeId,
            stdTour.selectForInspection
          )}
          <div className="order-1 lg:order-2 lg:col-span-8">
            <LiveStlViewer
              assembly={assembly}
              collapsible={false}
              variant="standard"
              collapsePct={0}
              componentId={stdTour.activeId}
              heightClass="h-[270px] sm:h-[380px] lg:h-[420px]"
              label="Actual Mattakokilā live STL viewer"
            />
          </div>
        </div>
      </section>

      {/* STL Model 2 — Collapsible / Portable Design + Auto-Cycling Component Sidebar */}
      <section
        ref={colSectionRef}
        data-testid="stl-collapsible-section"
        className="py-12 sm:py-16 border-t border-black/[0.12] dark:border-white/[0.12]"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[15px] sm:text-[17px] font-semibold tracking-[-0.012em] text-[#0071e3] dark:text-[#f4d88c]">
              Live STL 02 · Collapsible Design
            </p>
            <h2
              className="mt-1.5 font-semibold tracking-[-0.028em] text-black dark:text-white leading-[1.08]"
              style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.35rem)' }}
            >
              My shrinking telescopic STL for transport.
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[12px]">
            {renderTourToggle(colTour.isAuto, colTour.toggleAuto)}
            <button
              type="button"
              onClick={() => handleInspectRaw('collapsible', colTour.activeId)}
              className="inline-flex items-center gap-1 text-[#424245] dark:text-[#a1a1a6] hover:text-black dark:hover:text-white transition-colors cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>View ASCII</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownload('collapsible', colTour.activeId, true)}
              className="inline-flex items-center gap-1.5 font-semibold text-[#0071e3] dark:text-[#f4d88c] border-b border-[#0071e3] dark:border-[#f4d88c] pb-0.5 hover:opacity-75 transition-opacity cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download collapsed .STL ({Math.round(collapsePct * 100)}%)</span>
            </button>
          </div>
        </div>

        {/* Live hairline Collapse Slider */}
        <div className="mt-6 pt-4 border-t border-black/[0.1] dark:border-white/[0.1] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md">
            <span className="text-[12.5px] font-medium whitespace-nowrap">Collapse</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={collapsePct}
              onChange={(e) => {
                setAutoPlay(false);
                setCollapsePct(parseFloat(e.target.value));
              }}
              aria-label="Collapse instrument STL length"
              className="studio-slider flex-1"
            />
            <span className="text-[13px] font-mono tabular-nums font-semibold text-[#0071e3] dark:text-[#f4d88c] w-10 text-right">
              {Math.round(collapsePct * 100)}%
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-[12px] font-mono tabular-nums">
            <span>
              Length:{' '}
              <strong className="text-black dark:text-white">
                {Math.round(metrics.currentLengthM * 1000)} mm
              </strong>{' '}
              <span className="text-[#424245] dark:text-[#a1a1a6]">
                (-{Math.round(metrics.lengthReductionPct)}%)
              </span>
            </span>
            <span>
              Strut:{' '}
              <strong className="text-black dark:text-white">
                {Math.round(metrics.currentStrutM * 1000)} mm
              </strong>
            </span>
            <button
              type="button"
              onClick={handleToggleAnimate}
              className="inline-flex items-center gap-1 text-[#0071e3] dark:text-[#f4d88c] font-semibold hover:opacity-75 transition-opacity cursor-pointer"
            >
              {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoPlay ? 'Pause' : 'Auto-play'}</span>
            </button>
          </div>
        </div>

        <div className="mt-5 sm:mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          {renderSidebar(
            COLLAPSIBLE_COMPONENTS,
            'collapsible',
            colTour.activeId,
            colTour.selectForInspection
          )}
          <div className="order-1 lg:order-2 lg:col-span-8">
            <LiveStlViewer
              assembly={assembly}
              collapsible={true}
              variant="collapsible"
              collapsePct={collapsePct}
              componentId={colTour.activeId}
              heightClass="h-[270px] sm:h-[380px] lg:h-[420px]"
              label="Collapsible Mattakokilā live STL viewer"
            />
          </div>
        </div>
      </section>

      {/* STL Model 3 — Earliest 3-Strut Version (Tensegrity Acoustic Array) */}
      <section
        ref={earlySectionRef}
        data-testid="stl-early-section"
        className="py-12 sm:py-16 border-t border-black/[0.12] dark:border-white/[0.12]"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[15px] sm:text-[17px] font-semibold tracking-[-0.012em] text-[#0071e3] dark:text-[#f4d88c]">
              Live STL 03 · Earliest Version (May 2025)
            </p>
            <h2
              className="mt-1.5 font-semibold tracking-[-0.028em] text-black dark:text-white leading-[1.08]"
              style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.35rem)' }}
            >
              Tensegrity Acoustic Array · my May 2025 3-strut STL.
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[12px]">
            {renderTourToggle(earlyTour.isAuto, earlyTour.toggleAuto)}
            <button
              type="button"
              onClick={() => handleInspectRaw('early', earlyTour.activeId)}
              className="inline-flex items-center gap-1 text-[#424245] dark:text-[#a1a1a6] hover:text-black dark:hover:text-white transition-colors cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>View ASCII</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownload('early', earlyTour.activeId, true)}
              className="inline-flex items-center gap-1.5 font-semibold text-[#0071e3] dark:text-[#f4d88c] border-b border-[#0071e3] dark:border-[#f4d88c] pb-0.5 hover:opacity-75 transition-opacity cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download selected .STL</span>
            </button>
          </div>
        </div>

        <div className="mt-5 sm:mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
          <div className="order-2 lg:order-1 lg:col-span-4 space-y-5">
            {renderSidebar(
              EARLY_COMPONENTS,
              'early',
              earlyTour.activeId,
              earlyTour.selectForInspection
            )}
            <figure className="pt-2 border-t border-black/[0.1] dark:border-white/[0.1]">
              <img
                src="/assets/aistudio/image_e6e683bb.png"
                alt="My May 2025 3-strut Tensegrity Acoustic Array concept photo"
                referrerPolicy="no-referrer"
                className="w-full h-auto block bg-[#12151a]"
              />
              <figcaption className="mt-2 text-[11.5px] font-mono text-[#424245] dark:text-[#a1a1a6]">
                May 2025 concept photo · 3 struts · 6 nodes · 9 cables
              </figcaption>
            </figure>
          </div>
          <div className="order-1 lg:order-2 lg:col-span-8">
            <LiveStlViewer
              assembly={assembly}
              collapsible={false}
              variant="early"
              collapsePct={0}
              componentId={earlyTour.activeId}
              heightClass="h-[270px] sm:h-[380px] lg:h-[420px]"
              label="Earliest 3-strut Tensegrity Acoustic Array live STL viewer"
            />
          </div>
        </div>
      </section>

      {/* Raw ASCII STL Inspector Modal */}
      {rawModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-2.5 sm:p-4"
          onClick={() => setRawModal(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[90dvh] flex flex-col bg-white dark:bg-[#101216] text-black dark:text-white border border-black/15 dark:border-white/15 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-black/10 dark:border-white/10">
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold font-mono truncate">{rawModal.filename}</div>
                <div className="text-[11px] sm:text-xs text-[#424245] dark:text-[#a1a1a6]">
                  Raw ASCII STL preview (1:1 mm) · {rawModal.triangles.toLocaleString()} total triangles
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRawModal(null)}
                aria-label="Close raw STL preview"
                className="p-1.5 hover:opacity-70 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <pre className="flex-1 overflow-auto p-3.5 sm:p-5 text-[10.5px] sm:text-[11px] leading-relaxed font-mono bg-[#f7f8fa] dark:bg-[#080a0c] text-[#1d1d1f] dark:text-[#d1d1d6]">
              {rawModal.ascii}
              {'\n… (truncated preview — download full file below)'}
            </pre>
            <div className="flex flex-wrap items-center justify-end gap-3 sm:gap-4 px-4 sm:px-5 py-3 sm:py-3.5 border-t border-black/10 dark:border-white/10">
              <button
                type="button"
                onClick={handleCopyRaw}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-black dark:text-white hover:opacity-75 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-[#0071e3] dark:text-[#eab85a]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? 'Copied' : 'Copy snippet'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownload(rawModal.variant, rawModal.componentId, false)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-black dark:text-white hover:opacity-75 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Full ASCII .STL</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownload(rawModal.variant, rawModal.componentId, true)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold bg-[#0071e3] dark:bg-[#eab85a] text-white dark:text-[#0b0c0e] hover:opacity-90 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Binary .STL</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
