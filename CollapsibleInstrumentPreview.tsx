import { useEffect, useState } from 'react';
import { Pause, Play, SlidersHorizontal } from 'lucide-react';
import { TensegrityAssembly } from '../engine/tensegrity';
import { computeCollapseMetrics } from '../cad/mattakokilaStl';
import LiveStlViewer from './LiveStlViewer';
import ScrollReveal from './ScrollReveal';

interface CollapsibleInstrumentPreviewProps {
  assembly: TensegrityAssembly;
}

/**
 * Smoothly loops the collapsible Mattakokilā between full playing length (0%)
 * and travel length (100%) automatically. Drag slider only appears if the user
 * chooses to adjust it manually.
 */
export default function CollapsibleInstrumentPreview({
  assembly,
}: CollapsibleInstrumentPreviewProps) {
  const [collapsePct, setCollapsePct] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [manualOpen, setManualOpen] = useState(false);

  useEffect(() => {
    if (!autoPlay) return;
    let rafId = 0;
    const startMs = performance.now();
    let lastCommitMs = -100;
    let lastVal = -1;
    // Brisk continuous 2.8 s shrink/expand cycle with zero stillness pause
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

  const metrics = computeCollapseMetrics(assembly, collapsePct);

  return (
    <section
      data-testid="collapsible-story-section"
      className="py-12 sm:py-24 border-t border-black/[0.12] dark:border-white/[0.12]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <ScrollReveal direction="left" className="lg:col-span-5">
          <p className="text-[16px] sm:text-[19px] font-semibold tracking-[-0.012em] text-[#0071e3] dark:text-[#f4d88c]">
            Portable Concept
          </p>
          <h2
            className="mt-2 font-semibold tracking-[-0.028em] text-black dark:text-white leading-[1.08] text-balance"
            style={{ fontSize: 'clamp(1.9rem, 4vw, 3.25rem)' }}
          >
            Shrinks down for travel. Opens back to tension.
          </h2>
          <p className="mt-5 text-[15px] sm:text-[17px] leading-[1.6] text-black dark:text-white">
            My collapsible variant replaces each rigid 600 mm strut with a 3-stage nested
            telescoping carbon tube and quick-release cam-lock collars. Sliding the end cradles
            together along my central steel rail compresses the entire {assembly.modules}-module
            stack to nearly one-third of its playing length so I can carry it effortlessly in a
            compact travel case.
          </p>

          {/* Open borderless live metrics */}
          <div className="mt-8 pt-6 border-t border-black/[0.12] dark:border-white/[0.12] grid grid-cols-2 gap-6">
            <div>
              <div className="text-[12px] text-[#424245] dark:text-[#a1a1a6]">Current Length</div>
              <div className="mt-1 text-2xl sm:text-3xl font-semibold font-mono tabular-nums tracking-[-0.025em] leading-none text-[#0071e3] dark:text-[#f4d88c]">
                {metrics.currentLengthM.toFixed(2)} m
              </div>
              <div className="mt-1 text-[11px] font-mono text-[#424245] dark:text-[#a1a1a6]">
                {Math.round(metrics.lengthReductionPct)}% shorter · {collapsePct > 0.85 ? 'Travel Ready' : collapsePct < 0.08 ? 'Full Playing' : 'Collapsing'}
              </div>
            </div>
            <div>
              <div className="text-[12px] text-[#424245] dark:text-[#a1a1a6]">Telescopic Strut</div>
              <div className="mt-1 text-2xl sm:text-3xl font-semibold font-mono tabular-nums tracking-[-0.025em] leading-none">
                {Math.round(metrics.currentStrutM * 1000)} mm
              </div>
              <div className="mt-1 text-[11px] font-mono text-[#424245] dark:text-[#a1a1a6]">
                600 mm → {Math.round(metrics.collapsedMinStrutM * 1000)} mm min
              </div>
            </div>
          </div>

          {/* Quiet auto-play controls — manual drag slider only opens on demand */}
          <div className="mt-7 flex flex-wrap items-center gap-5 text-[13px]">
            <button
              type="button"
              onClick={() => setAutoPlay((p) => !p)}
              className="inline-flex items-center gap-1.5 font-semibold text-[#0071e3] dark:text-[#f4d88c] hover:opacity-75 transition-opacity cursor-pointer"
            >
              {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoPlay ? 'Pause auto-play' : 'Resume auto-play'}</span>
            </button>
            <button
              type="button"
              onClick={() => setManualOpen((m) => !m)}
              className="inline-flex items-center gap-1.5 text-[#424245] dark:text-[#a1a1a6] hover:text-black dark:hover:text-white transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{manualOpen ? 'Hide manual slider' : 'Adjust manually'}</span>
            </button>
          </div>

          {manualOpen && (
            <div className="mt-4 pt-4 border-t border-black/[0.08] dark:border-white/[0.08] flex items-center gap-4">
              <input
                id="story-collapse-slider"
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={collapsePct}
                onChange={(e) => {
                  setAutoPlay(false);
                  setCollapsePct(parseFloat(e.target.value));
                }}
                aria-label="Manually scrub collapse state"
                className="studio-slider flex-1"
              />
              <span className="text-[12px] font-mono tabular-nums w-10 text-right text-[#0071e3] dark:text-[#f4d88c] font-semibold">
                {Math.round(collapsePct * 100)}%
              </span>
            </div>
          )}
        </ScrollReveal>

        <ScrollReveal direction="right" delayMs={100} className="lg:col-span-7">
          <LiveStlViewer
            assembly={assembly}
            collapsible={true}
            collapsePct={collapsePct}
            componentId="full-assembly"
            heightClass="h-[270px] sm:h-[380px] lg:h-[420px]"
            label="Auto-playing collapsible Mattakokilā 3D replica"
          />
        </ScrollReveal>
      </div>
    </section>
  );
}
