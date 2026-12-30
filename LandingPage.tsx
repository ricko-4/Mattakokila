import { ArrowDown, ChevronRight } from 'lucide-react';
import type { PageId } from './MinimalNav';
import ScrollReveal from './ScrollReveal';

interface LandingPageProps {
  onEnterStudio: () => void;
  onNavigate: (page: PageId) => void;
  heroViewport: React.ReactNode;
}

const SHOWCASE_CARDS: Array<{
  page: PageId;
  eyebrow: string;
  title: string;
  description: string;
  image: string;
  alt: string;
}> = [
  {
    page: 'story',
    eyebrow: 'Story & Thesis',
    title: 'Shared brass hubs',
    description: 'Why I chose crossing struts to keep tension alive across every module.',
    image: '/assets/aistudio/mattakokila_hub_detail_715917b3.png',
    alt: 'Exploded brass hub CAD detail',
  },
  {
    page: 'physics',
    eyebrow: 'Live Physics',
    title: 'Coupled pitch bends',
    description: 'Test any interior hub and see how I modeled wire tension redistribution.',
    image: '/assets/aistudio/press_response_ec0b36fc.png',
    alt: 'Press response pitch-shift chart',
  },
  {
    page: 'circuits',
    eyebrow: 'Circuits & CAD',
    title: 'Full schematic set',
    description: 'Slide horizontally through every drawing and node board I designed.',
    image: '/assets/aistudio/circuit_sheet1_signal_chain_81024ad1.png',
    alt: 'Signal chain schematic sheet 1',
  },
];

/**
 * Apple Vision Pro-inspired flagship editorial homepage (matching attached layout):
 * seamless canvas, refined San Francisco display sizing, subtle vertical margin rail,
 * centered floating 3D instrument, balanced bottom-left/bottom-right hero actions,
 * and alternating Apple product bands below.
 */
export default function LandingPage({
  onEnterStudio,
  onNavigate,
  heroViewport,
}: LandingPageProps) {
  const scrollToDetails = () => {
    document.getElementById('home-details')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div
      data-testid="landing-page"
      className="w-full pt-14 bg-white dark:bg-[#080a0c] text-black dark:text-white transition-colors"
    >
      {/* Band 1: Full-Viewport Editorial Hero */}
      <section className="relative w-full min-h-[calc(100svh-3.5rem)] max-w-[1320px] mx-auto pl-4 pr-[3.5rem] md:px-10 py-6 sm:py-10 flex flex-col justify-between overflow-x-clip">
        {/* Subtle top spacer to balance the centered composition */}
        <div className="h-1 sm:h-4" aria-hidden="true" />

        {/* Layered Centerpiece: Extra-large non-bold Mattakokilā spanning behind the transparent live 3D instrument */}
        <div className="relative w-full mx-auto h-[250px] sm:h-[420px] lg:h-[520px] flex items-center justify-center my-auto">
          <h1
            aria-label="Mattakokilā"
            className="animate-hero-wordmark absolute inset-x-0 top-[42%] sm:top-[40%] -translate-y-1/2 z-0 flex items-center justify-center font-light tracking-[-0.04em] leading-none whitespace-nowrap select-none pointer-events-none text-black/[0.16] dark:text-white/[0.22] transition-colors"
            style={{
              fontSize: 'clamp(2.55rem, 14.4vw, 14.2rem)',
            }}
          >
            Mattakokilā
          </h1>

          <div className="animate-hero-rise relative z-10 w-full max-w-6xl mx-auto h-full">
            {heroViewport}
          </div>
        </div>

        {/* Balanced bottom dual-column editorial footer */}
        <div className="animate-hero-rise-delay grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 items-end pb-1 sm:pb-4">
          <div className="max-w-sm">
            <p className="text-[12.5px] sm:text-[13px] leading-[1.55] text-black dark:text-white">
              Welcome to my modular tensegrity string instrument.
              <br className="hidden sm:inline" />{' '}
              You&rsquo;ve never played harmony like this before.
            </p>
            <button
              type="button"
              onClick={scrollToDetails}
              className="mt-3 sm:mt-4 inline-flex items-center justify-center gap-2 min-h-[40px] sm:min-h-0 px-4 sm:px-5 py-2 text-[12px] font-normal tracking-[0.02em] border border-black/35 dark:border-white/35 text-black dark:text-white hover:border-black dark:hover:border-white transition-colors cursor-pointer"
            >
              <span>Discover more</span>
              <ArrowDown className="w-3 h-3" />
            </button>
          </div>

          <div className="max-w-sm md:ml-auto md:text-right">
            <p className="text-[12.5px] sm:text-[13px] leading-[1.55] text-black dark:text-white">
              Play every wire live with your keyboard, mouse, or soothing melodies. I&rsquo;m
              Ritwik Kumar, and I started this design in May 2025.
            </p>
            <div className="mt-3 sm:mt-4 flex md:justify-end items-center gap-3">
              <button
                type="button"
                onClick={onEnterStudio}
                className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-6 py-2 text-[12px] font-medium tracking-[0.02em] bg-black dark:bg-[#00d4ff] text-white dark:text-[#041014] hover:opacity-85 transition-opacity cursor-pointer"
              >
                Play Instrument
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Band 2: Contrasting Showcase Band */}
      <section
        id="home-details"
        className="w-full bg-[#f5f5f7] dark:bg-[#0f1115] py-12 sm:py-24 pl-4 pr-[3.5rem] md:px-10 text-center transition-colors"
      >
        <div className="max-w-4xl mx-auto">
          <ScrollReveal>
            <h2
              className="font-medium tracking-[-0.024em] text-black dark:text-white leading-[1.12]"
              style={{ fontSize: 'clamp(1.65rem, 2.8vw, 2.35rem)' }}
            >
              Tension becomes melody.
            </h2>
            <p className="mt-3 text-[15px] leading-[1.5] text-black dark:text-white max-w-xl mx-auto text-balance">
              Every interior brass hub lets me bend pitch across all coupled wires simultaneously.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-6 text-[13px]">
              <button
                type="button"
                onClick={() => onNavigate('physics')}
                className="inline-flex items-center gap-0.5 text-[#0071e3] dark:text-[#2997ff] hover:underline cursor-pointer whitespace-nowrap transition-transform hover:translate-x-0.5"
              >
                <span>Explore Live Physics</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('circuits')}
                className="inline-flex items-center gap-0.5 text-[#0071e3] dark:text-[#2997ff] hover:underline cursor-pointer whitespace-nowrap transition-transform hover:translate-x-0.5"
              >
                <span>Slide Circuits &amp; CAD</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </ScrollReveal>

          <ScrollReveal delayMs={120}>
            <div className="mt-10 overflow-hidden bg-[#0b0d10] border border-black/[0.06] dark:border-white/[0.08] transition-transform duration-700 hover:scale-[1.008]">
              <img
                src="/assets/aistudio/mattakokila_render_iso_56a28cd1.png"
                alt="Four-module Mattakokilā isometric engineering render"
                referrerPolicy="no-referrer"
                className="w-full h-auto block"
              />
            </div>
            <p className="mt-3.5 text-[12px] text-black dark:text-white">
              My theoretical design with real tension-to-pitch equations and Karplus-Strong synthesis.
            </p>
          </ScrollReveal>
        </div>
      </section>

      {/* Band 3: Explore Every Layer */}
      <section className="w-full bg-white dark:bg-[#080a0c] py-12 sm:py-24 pl-4 pr-[3.5rem] md:px-10 transition-colors">
        <div className="max-w-[1200px] mx-auto">
          <ScrollReveal>
            <div className="text-center mb-8 sm:mb-12">
              <h2
                className="font-medium tracking-[-0.022em] text-black dark:text-white leading-tight"
                style={{ fontSize: 'clamp(1.5rem, 2.4vw, 2.1rem)' }}
              >
                Explore every layer.
              </h2>
              <p className="mt-2 text-[14px] text-black dark:text-white">
                Explore every part of my interactive theoretical design — Ritwik Kumar.
              </p>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {SHOWCASE_CARDS.map((card, idx) => (
              <ScrollReveal key={card.page} delayMs={idx * 90} className="flex">
                <button
                  type="button"
                  onClick={() => onNavigate(card.page)}
                  className="group w-full text-left overflow-hidden bg-[#f5f5f7] dark:bg-[#111317] border border-black/[0.06] dark:border-white/[0.07] hover:border-black/25 dark:hover:border-white/25 transition-all duration-300 hover:-translate-y-1 cursor-pointer flex flex-col"
                >
                  <div className="w-full aspect-[16/10] bg-white overflow-hidden">
                    <img
                      src={card.image}
                      alt={card.alt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="p-4 sm:p-6 flex-1 flex flex-col">
                    <div className="text-[11px] uppercase tracking-[0.12em] text-black dark:text-white">
                      {card.eyebrow}
                    </div>
                    <h3 className="mt-1.5 text-[18px] font-medium tracking-[-0.015em] text-black dark:text-white">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-[13px] text-black dark:text-white leading-relaxed flex-1">
                      {card.description}
                    </p>
                    <span className="mt-4 inline-flex items-center gap-0.5 text-[13px] text-[#0071e3] dark:text-[#2997ff]">
                      <span>Open</span>
                      <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </button>
              </ScrollReveal>
            ))}
          </div>

          <footer className="mt-16 pt-6 border-t border-black/[0.12] dark:border-white/[0.12] flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-black dark:text-white">
            <span className="inline-flex items-center gap-2.5">
              <img
                src="/assets/aistudio/image_c447e172.png"
                alt="Mattakokilā rotating logo"
                className="w-7 h-7 object-contain animate-logo-spin select-none shrink-0"
                draggable={false}
              />
              <span>Mattakokilā · My Theoretical Design (since May 2025)</span>
            </span>
            <span>— Ritwik Kumar</span>
          </footer>
        </div>
      </section>
    </div>
  );
}
