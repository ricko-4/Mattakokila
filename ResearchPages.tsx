import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Pause, Play, X, ZoomIn } from 'lucide-react';
import { TensegrityAssembly, PressResponseState, HubNode } from '../engine/tensegrity';
import ScrollReveal from './ScrollReveal';
import CollapsibleInstrumentPreview from './CollapsibleInstrumentPreview';
import StlExportSection from './StlExportSection';
import LiveStlViewer from './LiveStlViewer';
import { exportComponentToStl, triggerBlobDownload } from '../cad/mattakokilaStl';

const REFERENCE_SHEETS = [
  {
    id: 'cad-iso',
    label: '4-Module Render',
    src: '/assets/aistudio/mattakokila_render_iso_56a28cd1.png',
    caption: 'Shared-hub class-2 tensegrity stack on steel rail stand with end cradles and master box.',
  },
  {
    id: 'cad-ga',
    label: 'General Arrangement',
    src: '/assets/aistudio/mattakokila_general_arrangement_20e269fe.png',
    caption: 'MKL-CAD-001: 459 mm module pitch, 200 mm ring radius, 1837 mm overall hub-to-hub length.',
  },
  {
    id: 'cad-hub',
    label: 'Exploded Hub',
    src: '/assets/aistudio/mattakokila_hub_detail_715917b3.png',
    caption: 'Brass sphere node, two strut socket collars, turnbuckle tuners, and piezo on isolating pad.',
  },
  {
    id: 'press-plot',
    label: 'Press Response Plot',
    src: '/assets/aistudio/press_response_ec0b36fc.png',
    caption: 'Measured chord morphing at 20 N inward force on hub 6 and beam stiffness vs. length.',
  },
  {
    id: 'elec-1',
    label: 'Signal Chain (1/3)',
    src: '/assets/aistudio/circuit_sheet1_signal_chain_81024ad1.png',
    caption: 'Piezo front end (OPA2365) feeding ADS8688 16-bit 8-ch ADC, RP2040, and analog mix bus.',
  },
  {
    id: 'elec-2',
    label: 'Drivers & Bus (2/3)',
    src: '/assets/aistudio/circuit_sheet2_drivers_bus_power_ad2e91df.png',
    caption: 'Electromagnetic sustainer coils (20 Ω, 0.4 A max), HX711 load cells, RS-485, M12-A 8-pin.',
  },
  {
    id: 'elec-3',
    label: 'System Arch (3/3)',
    src: '/assets/aistudio/circuit_sheet3_system_054bc938.png',
    caption: 'Teensy 4.1 master unit with MPE MIDI, sustain/freeze footswitches, and auto-addressed chain.',
  },
];

const CODE_EXCERPTS = [
  {
    file: 'src/engine/tensegrity.ts',
    title: 'Exact Shared-Hub Geometry & Press Solver',
    description:
      'I alternate ±150.039° chirality so the stack stays straight with 600 mm struts and 459 mm pitch. Every interior hub is independently movable and redistributes tension across all coupled wires.',
    code: `export const MODULE_PITCH_M = 0.459;
export const RING_RADIUS_M  = 0.200;
export const STRUT_LENGTH_M = 0.600;

// Exact twist so chord length + pitch = 600 mm (~150.039°)
export const EXACT_TWIST_RAD =
  2 * Math.asin(
    Math.sqrt(STRUT_LENGTH_M ** 2 - MODULE_PITCH_M ** 2)
    / (2 * RING_RADIUS_M)
  );

// Pressing any interior hub deflects neighbors & retunes every wire:
const kWire = 22500 / w.restLength;
const rawTension = w.restTensionN + kWire * dL * (w.kind === 'vertical' ? 0.62 : 0.55);
const ratio = clampedTension / w.restTensionN;
const freqHz = w.baseFreqHz * Math.sqrt(ratio);
const cents  = Math.round(1200 * Math.log2(Math.sqrt(ratio)));`,
  },
  {
    file: 'src/audio/synthEngine.ts',
    title: 'Warm Karplus-Strong Waveguide & Acoustic Body Model',
    description:
      'For each pluck, I synthesize a bespoke physical waveguide AudioBuffer with pick-position comb filtering, fractional-delay tuning, plain vs. wound damping, gentle brass/CFRP body resonance, and real-time playbackRate pitch morphing.',
    code: `// Comb-filtered excitation simulating real pluck point along steel wire
const pickDelay = Math.max(2, Math.floor(delayLen * (isRing ? 0.29 : 0.21)));
for (let i = 0; i < delayLen; i++) {
  const delayed = i >= pickDelay ? exc[i - pickDelay] : 0;
  ring[i] = (exc[i] - delayed * 0.58) * 0.84;
}
// Warm low-pass damping tuned for soothing, lifelike steel decay
const loss = isWound ? 0.9968 : 0.9970;
const lowpass = 0.5 * (ring[idx] + ring[(idx + 1) % delayLen]);
ring[idx] = lowpass * loss;`,
  },
  {
    file: 'src/engine/keymap.ts',
    title: 'Full-Wire 41-Key Matrix & Bank Paging',
    description:
      'I mapped every single wire on my 4-module Mattakokilā (27 wires) to a unique key across Z–/, A–\', Q–Y, and 1–0. Longer 8- and 12-module stacks page cleanly across banks with [ and ].',
    code: `export const KEY_ROWS = [
  { id: 'num', label: 'Top',   keys: ['1','2','3','4','5','6','7','8','9','0'] },
  { id: 'top', label: 'Upper', keys: ['Q','W','E','R','T','Y','U','I','O','P'] },
  { id: 'mid', label: 'Mid',   keys: ['A','S','D','F','G','H','J','K','L',';',"'"] },
  { id: 'bot', label: 'Bass',  keys: ['Z','X','C','V','B','N','M',',','.','/'] },
];`,
  },
  {
    file: 'firmware/ (companion design)',
    title: 'RP2040 Node + Teensy 4.1 MPE MIDI Bus',
    description:
      'In my hardware plan, each physical module carries a node PCB with an ADS8688 16-bit 8-channel ADC sampling 3 top hubs, 3 strut piezos, 3 summed bottom hubs, and coil current. Decimated ×4 audio runs a 512-point FFT (6.1 Hz bins, parabolic peak interpolation) to drive the electromagnetic sustainer coil and report MPE MIDI pitch bend over RS-485.',
    code: `// Node board signal path (per module):
//   6× Piezo discs → OPA2365 preamps → ADS8688 (12.5 kS/s × 8 ch)
//   3× Strut strain collars → HX711 (24-bit, 80 SPS load cells)
//   3× Sustainer coils → PWM NCO (62.5 kHz carrier, 0.4 A max)
//   Analog mix bus → THAT1246 → OPA1612 Σ → THAT1646 → M12-A XLR
//   RS-485 auto-enumeration → Teensy 4.1 Master → MPE MIDI (±48 st)`,
  },
];

export function StoryPage({ assembly }: { assembly: TensegrityAssembly }) {
  return (
    <div
      data-testid="story-page"
      className="min-h-screen w-full bg-white dark:bg-[#080a0c] text-black dark:text-white pt-16 sm:pt-20 pb-14 sm:pb-20 pl-4 pr-[3.5rem] md:px-10 lg:px-14 transition-colors"
    >
      <div className="max-w-6xl mx-auto">
        {/* Hero Story Statement — two-column split with render on the right, zero boxes */}
        <section className="pt-6 sm:pt-14 pb-12 sm:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6">
              <p className="text-[16px] sm:text-[19px] font-semibold tracking-[-0.015em] text-black dark:text-white">
                Mattakokilā · Story &amp; Thesis
              </p>
              <h1
                className="mt-2 font-semibold tracking-[-0.032em] text-black dark:text-white leading-[1.05] text-balance"
                style={{ fontSize: 'clamp(2.2rem, 4.6vw, 3.85rem)' }}
              >
                A theoretical instrument built on pure tension.
              </h1>
              <p className="mt-6 text-[16px] sm:text-[17px] leading-[1.58] font-normal text-black dark:text-white max-w-xl">
                I&rsquo;m <strong className="font-semibold text-black dark:text-white">Ritwik Kumar</strong>, and I
                have <strong className="font-semibold text-black dark:text-white">not physically built</strong>{' '}
                the Mattakokilā yet due to lack of funding and limited access to precision
                carbon-fiber tubing, CNC-machined brass ball-joint hubs, strain-gauge load cells,
                custom PCBs, and electromagnetic sustainers.
              </p>
              <p className="mt-4 text-[15px] sm:text-[16px] leading-[1.6] text-black dark:text-white max-w-xl">
                I put deep effort into the physics solver, tension-to-pitch equations, and physical
                waveguide sound synthesis so my simulation captures how I imagine the real
                instrument would feel and resonate in a room.
              </p>
            </div>
            <div className="lg:col-span-6">
              <img
                src="/assets/aistudio/mattakokila_render_iso_56a28cd1.png"
                alt="Four-module Mattakokilā isometric engineering render"
                referrerPolicy="no-referrer"
                className="w-full h-auto block object-contain"
              />
            </div>
          </div>
        </section>

        {/* Earliest Design & Evolution Comparison — Tensegrity Acoustic Array (May 2025) -> Mattakokilā */}
        <section
          data-testid="evolution-section"
          className="py-12 sm:py-24 border-t border-black/[0.12] dark:border-white/[0.12]"
        >
          <ScrollReveal className="w-full text-center">
            <p className="text-[16px] sm:text-[19px] font-semibold tracking-[-0.012em] text-[#0071e3] dark:text-[#f4d88c]">
              Evolution · May 2025 Origin Prototype
            </p>
            <h2
              className="mt-2 w-full font-semibold tracking-[-0.028em] text-black dark:text-white leading-[1.08] text-balance"
              style={{ fontSize: 'clamp(1.9rem, 3.6vw, 3.05rem)' }}
            >
              Before Mattakokilā, I started in May 2025 with a 3-strut Tensegrity Acoustic Array.
            </h2>
            <p className="mt-5 w-full text-[15px] sm:text-[17px] leading-[1.6] text-black dark:text-white">
              When I began in <strong className="font-semibold text-black dark:text-white">May 2025</strong>,
              my earliest concept — originally named the{' '}
              <strong className="font-semibold text-black dark:text-white">
                Tensegrity Acoustic Array
              </strong>{' '}
              — was a single floating triangular prism built from just{' '}
              <strong className="font-semibold text-black dark:text-white">3 rigid struts</strong>,
              6 end-cap nodes, and 9 tension cables. As I kept iterating, scaling that single cell
              into four shared-hub modules unlocked playable range, coupled chord morphing, and
              full electronics.
            </p>
          </ScrollReveal>

          {/* Side-by-side Then vs. Now Visual Comparison */}
          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-12 items-start">
            <ScrollReveal direction="left">
              <div className="border-t border-black/[0.12] dark:border-white/[0.12] pt-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[13px] font-semibold tracking-[-0.01em] text-[#0071e3] dark:text-[#f4d88c]">
                    Then · May 2025
                  </span>
                  <span className="text-[12px] font-mono text-[#424245] dark:text-[#a1a1a6]">
                    3 struts · 6 nodes · 9 cables
                  </span>
                </div>
                <h3 className="mt-1 text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-black dark:text-white">
                  Tensegrity Acoustic Array
                </h3>
                <div className="mt-4 bg-[#12151a] overflow-hidden border border-black/[0.08] dark:border-white/[0.08]">
                  <img
                    src="/assets/aistudio/image_e6e683bb.png"
                    alt="My May 2025 3-strut Tensegrity Acoustic Array concept photo"
                    referrerPolicy="no-referrer"
                    className="w-full aspect-[16/10] object-contain block"
                  />
                </div>
                <p className="mt-3 text-[13.5px] leading-[1.55] text-[#424245] dark:text-[#a1a1a6]">
                  My original May 2025 single-module concept: 3 white crossing struts capped with
                  warm orange nodes and suspended purely by 3 upper blue tendons and 6 base cables.
                </p>
              </div>
            </ScrollReveal>

            <ScrollReveal direction="right" delayMs={80}>
              <div className="border-t border-black/[0.12] dark:border-white/[0.12] pt-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[13px] font-semibold tracking-[-0.01em] text-[#0071e3] dark:text-[#f4d88c]">
                    Now · Current Design
                  </span>
                  <span className="text-[12px] font-mono text-[#424245] dark:text-[#a1a1a6]">
                    12 struts · 15 hubs · 27 wires
                  </span>
                </div>
                <h3 className="mt-1 text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-black dark:text-white">
                  Mattakokilā (4-Module Array)
                </h3>
                <div className="mt-4 bg-[#12151a] overflow-hidden border border-black/[0.08] dark:border-white/[0.08]">
                  <img
                    src="/assets/aistudio/mattakokila_render_iso_56a28cd1.png"
                    alt="My current 4-module Mattakokilā engineering render"
                    referrerPolicy="no-referrer"
                    className="w-full aspect-[16/10] object-contain block"
                  />
                </div>
                <p className="mt-3 text-[13.5px] leading-[1.55] text-[#424245] dark:text-[#a1a1a6]">
                  My class-2 shared-hub stack on a central steel rail stand with machined brass
                  ball joints, HX711 strain collars, copper sustainer coils, and Teensy 4.1 master
                  bus.
                </p>
              </div>
            </ScrollReveal>
          </div>

          {/* Open Borderless Then → Now Spec Comparison Table */}
          <div className="mt-10 sm:mt-12 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
            <table className="w-full table-fixed min-w-[460px] sm:min-w-[540px] text-[12px] sm:text-[14px] font-mono tabular-nums border-collapse text-center">
              <thead>
                <tr className="text-[#424245] dark:text-[#a1a1a6] border-b border-black/25 dark:border-white/25 text-[11px] sm:text-[12px]">
                  <th className="w-1/3 py-2 sm:py-2.5 px-2 sm:px-4 text-center font-medium">Attribute</th>
                  <th className="w-1/3 py-2 sm:py-2.5 px-2 sm:px-4 text-center font-medium">Then (May 2025)</th>
                  <th className="w-1/3 py-2 sm:py-2.5 px-2 sm:px-4 text-center font-medium text-[#0071e3] dark:text-[#f4d88c]">
                    Now (Mattakokilā)
                  </th>
                </tr>
              </thead>
              <tbody className="text-black dark:text-white">
                <tr className="border-b border-black/10 dark:border-white/10">
                  <td className="py-3 px-4 font-sans font-medium text-center">Date</td>
                  <td className="py-3 px-4 font-sans text-center">May 2025</td>
                  <td className="py-3 px-4 font-sans font-semibold text-center">Current iteration</td>
                </tr>
                <tr className="border-b border-black/10 dark:border-white/10">
                  <td className="py-3 px-4 font-sans font-medium text-center">Name</td>
                  <td className="py-3 px-4 font-sans text-center">Tensegrity Acoustic Array</td>
                  <td className="py-3 px-4 font-sans font-semibold text-center">Mattakokilā</td>
                </tr>
                <tr className="border-b border-black/10 dark:border-white/10">
                  <td className="py-3 px-4 font-sans font-medium text-center">Struts</td>
                  <td className="py-3 px-4 text-center">3 rigid struts</td>
                  <td className="py-3 px-4 font-semibold text-center">12 CFRP tubes (up to 36)</td>
                </tr>
                <tr className="border-b border-black/10 dark:border-white/10">
                  <td className="py-3 px-4 font-sans font-medium text-center">Nodes / Hubs</td>
                  <td className="py-3 px-4 text-center">6 end-cap nodes</td>
                  <td className="py-3 px-4 font-semibold text-center">15 machined brass hubs</td>
                </tr>
                <tr className="border-b border-black/10 dark:border-white/10">
                  <td className="py-3 px-4 font-sans font-medium text-center">Cables / Wires</td>
                  <td className="py-3 px-4 text-center">9 tension cables</td>
                  <td className="py-3 px-4 font-semibold text-center">27 tuned music wires</td>
                </tr>
                <tr className="border-b border-black/10 dark:border-white/10">
                  <td className="py-3 px-4 font-sans font-medium text-center">Modules &amp; Length</td>
                  <td className="py-3 px-4 text-center">1 prism · ~0.62 m</td>
                  <td className="py-3 px-4 font-semibold text-center">4 modules · 1.84 m (0.56 m collapsed)</td>
                </tr>
                <tr className="border-b border-black/10 dark:border-white/10">
                  <td className="py-3 px-4 font-sans font-medium text-center">Stand &amp; Electronics</td>
                  <td className="py-3 px-4 font-sans text-center">Floating concept only</td>
                  <td className="py-3 px-4 font-sans font-semibold text-center">
                    Rail stand, piezos, HX711, sustainer coils, MPE MIDI
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Interactive Earliest Version 3-Strut STL Diagram */}
          <div className="mt-12 pt-8 border-t border-black/[0.12] dark:border-white/[0.12]">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[13px] font-semibold tracking-[-0.01em] text-[#0071e3] dark:text-[#f4d88c]">
                  May 2025 Version · Interactive 3D STL Diagram
                </p>
                <h3 className="mt-1 text-[20px] sm:text-[24px] font-semibold tracking-[-0.02em] text-black dark:text-white">
                  Inspect my original 3-strut simplex in 3D.
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  const res = exportComponentToStl(assembly, {
                    collapsible: false,
                    variant: 'early',
                    collapsePct: 0,
                    componentId: 'full-assembly',
                    binary: true,
                  });
                  triggerBlobDownload(res.blob, res.filename);
                }}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0071e3] dark:text-[#f4d88c] border-b border-[#0071e3] dark:border-[#f4d88c] pb-0.5 hover:opacity-75 transition-opacity cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download 3-strut .STL</span>
              </button>
            </div>
            <div className="mt-5">
              <LiveStlViewer
                assembly={assembly}
                collapsible={false}
                variant="early"
                collapsePct={0}
                componentId="full-assembly"
                heightClass="h-[320px] sm:h-[380px]"
                label="My May 2025 3-strut Tensegrity Acoustic Array STL diagram"
              />
            </div>
          </div>
        </section>

        {/* Movable Hubs Editorial Section — zero boxes */}
        <section className="py-12 sm:py-24 border-t border-black/[0.12] dark:border-white/[0.12]">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <ScrollReveal direction="left" className="lg:col-span-7">
              <p className="text-[16px] sm:text-[19px] font-semibold tracking-[-0.012em] text-[#0071e3] dark:text-[#f4d88c]">
                Adjustable Geometry
              </p>
              <h2
                className="mt-2 font-semibold tracking-[-0.028em] text-black dark:text-white leading-[1.08] text-balance"
                style={{ fontSize: 'clamp(1.9rem, 4vw, 3.25rem)' }}
              >
                Every interior hub moves. Not just one.
              </h2>
              <p className="mt-5 text-[15px] sm:text-[17px] leading-[1.6] text-black dark:text-white max-w-2xl">
                On the 4-module array (15 hubs total), all{' '}
                <strong className="font-semibold text-black dark:text-white">9 interior hubs</strong>{' '}
                across rings 1, 2, and 3 can be selected individually and pressed inward — 21
                movable hubs on 8 modules, and 33 on 12 modules.
              </p>
              <p className="mt-3.5 text-[15px] leading-[1.6] text-black dark:text-white max-w-2xl">
                In my Instrument studio, choose which hub you want to bend from the dropdown (or
                click any interior brass sphere directly in 3D) and pick when it moves: Manual, On
                Pluck, or Pulse. Only the two outer end rings (6 hubs total) stay fixed in my stand
                cradles.
              </p>
            </ScrollReveal>
            <ScrollReveal direction="right" delayMs={100} className="lg:col-span-5">
              <img
                src="/assets/aistudio/mattakokila_hub_detail_715917b3.png"
                alt="Exploded brass hub CAD detail"
                referrerPolicy="no-referrer"
                className="w-full h-auto block bg-white transition-transform duration-700 hover:scale-[1.02]"
              />
            </ScrollReveal>
          </div>
        </section>

        {/* Interactive Collapsible / Portable Concept Section */}
        <CollapsibleInstrumentPreview assembly={assembly} />

        {/* Sound Design Section — honest acoustic explanation, zero boxes */}
        <section className="py-16 sm:py-24 border-t border-black/[0.12] dark:border-white/[0.12]">
          <ScrollReveal>
            <p className="text-[16px] sm:text-[19px] font-semibold tracking-[-0.012em] text-[#0071e3] dark:text-[#f4d88c]">
              Sound Design
            </p>
            <h2
              className="mt-2 font-semibold tracking-[-0.028em] text-black dark:text-white leading-[1.08] max-w-4xl text-balance"
              style={{ fontSize: 'clamp(1.9rem, 4vw, 3.25rem)' }}
            >
              Not fake audio. A physics-based approximation.
            </h2>
            <p className="mt-5 text-[15px] sm:text-[17px] leading-[1.6] text-black dark:text-white max-w-3xl">
              Every note you hear is synthesized by my engine in real time from physical string math
              rather than prerecorded samples. If I built a real Mattakokilā, the core pitches,
              tension bends, and metallic warmth would feel familiar — though a physical frame would
              sound richer and grittier in a room.
            </p>
          </ScrollReveal>

          <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-x-16 gap-y-10">
            <ScrollReveal delayMs={80}>
              <h3 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-black dark:text-white">
                What I physically modeled
              </h3>
              <p className="mt-3 text-[15px] text-black dark:text-white leading-[1.65]">
                Each pluck generates my Karplus-Strong waveguide string with pick-position comb
                filtering, distinct damping for plain steel versus wound bass wires, and a brief
                initial body knock. Pressing a hub bends fundamental and overtones together via{' '}
                <span className="font-mono text-[14px]">f = f₀ √(T / T₀)</span>, shaped through
                resonant filters I tuned to hollow carbon-fiber tubes (215 Hz) and brass hubs (580
                Hz), stereo panning, hall reverb, a coil-sustainer harmonic bed, and sympathetic
                ringing on a neighboring wire sharing the same hub.
              </p>
            </ScrollReveal>
            <ScrollReveal delayMs={160}>
              <h3 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-black dark:text-white">
                What would differ in real life
              </h3>
              <p className="mt-3 text-[15px] text-black dark:text-white leading-[1.65]">
                If I built a physical prototype, it would be less predictable and more alive. My
                model simplifies simultaneous vibration coupling across all connected struts (beyond
                one neighbor), nonlinear wire stiffness inharmonicity, brass ball-joint friction and
                micro-slip, electromagnetic coil hysteresis and feedback bloom, and true room
                radiation compared to the softened synthetic reverb I tuned for comfortable
                listening.
              </p>
            </ScrollReveal>
          </div>
        </section>

        {/* Open Borderless Scaling Table — zero card wrapper */}
        <section className="py-16 sm:py-24 border-t border-black/[0.12] dark:border-white/[0.12]">
          <p className="text-[16px] sm:text-[19px] font-semibold tracking-[-0.012em] text-black dark:text-white">
            Modular Scaling
          </p>
          <h2
            className="mt-2 font-semibold tracking-[-0.028em] text-black dark:text-white leading-[1.08]"
            style={{ fontSize: 'clamp(1.75rem, 3.6vw, 2.75rem)' }}
          >
            I built it to extend from 4 to 12 modules.
          </h2>

          <div className="mt-8 sm:mt-10 overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[520px] text-[12px] sm:text-[14px] font-mono tabular-nums border-collapse">
              <thead>
                <tr className="text-black dark:text-white border-b border-black/25 dark:border-white/25">
                  <th className="py-2.5 pr-3 sm:pr-4 text-left font-medium">Modules (N)</th>
                  <th className="py-2.5 px-2.5 sm:px-4 text-right font-medium">Length</th>
                  <th className="py-2.5 px-2.5 sm:px-4 text-right font-medium">Struts</th>
                  <th className="py-2.5 px-2.5 sm:px-4 text-right font-medium">Total Hubs</th>
                  <th className="py-2.5 px-2.5 sm:px-4 text-right font-medium">Movable</th>
                  <th className="py-2.5 px-2.5 sm:px-4 text-right font-medium">Wires</th>
                  <th className="py-2.5 pl-2.5 sm:pl-4 text-right font-medium">Softest Mode</th>
                </tr>
              </thead>
              <tbody className="text-black dark:text-white">
                <tr className="border-b border-black/12 dark:border-white/12">
                  <td className="py-4 pr-4 font-semibold">4</td>
                  <td className="py-4 px-4 text-right">1.84 m</td>
                  <td className="py-4 px-4 text-right">12</td>
                  <td className="py-4 px-4 text-right">15</td>
                  <td className="py-4 px-4 text-right text-[#0071e3] dark:text-[#f4d88c] font-semibold">
                    9
                  </td>
                  <td className="py-4 px-4 text-right">27</td>
                  <td className="py-4 pl-4 text-right">57 N/m</td>
                </tr>
                <tr className="border-b border-black/12 dark:border-white/12">
                  <td className="py-4 pr-4 font-semibold">8</td>
                  <td className="py-4 px-4 text-right">3.67 m</td>
                  <td className="py-4 px-4 text-right">24</td>
                  <td className="py-4 px-4 text-right">27</td>
                  <td className="py-4 px-4 text-right text-[#0071e3] dark:text-[#f4d88c] font-semibold">
                    21
                  </td>
                  <td className="py-4 px-4 text-right">51</td>
                  <td className="py-4 pl-4 text-right">12.8 N/m</td>
                </tr>
                <tr className="border-b border-black/12 dark:border-white/12">
                  <td className="py-4 pr-4 font-semibold">12</td>
                  <td className="py-4 px-4 text-right">5.51 m</td>
                  <td className="py-4 px-4 text-right">36</td>
                  <td className="py-4 px-4 text-right">39</td>
                  <td className="py-4 px-4 text-right text-[#0071e3] dark:text-[#f4d88c] font-semibold">
                    33
                  </td>
                  <td className="py-4 px-4 text-right">75</td>
                  <td className="py-4 pl-4 text-right">~3.2 N/m</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-[12px] text-black dark:text-white mt-4 font-mono">
            length = N × 459 mm · struts = 3N · hubs = 3N + 3 · wires = 6N + 3 · tension 58–137 N ·
            peak thrust 175 N
          </p>
        </section>

        {/* Engineering Notes — pure open two-column typography, zero boxes */}
        <section className="py-16 sm:py-24 border-t border-black/[0.12] dark:border-white/[0.12]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-16 gap-y-12">
            <div>
              <h3 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-black dark:text-white">
                Why I chose shared brass hubs.
              </h3>
              <p className="mt-3 text-[15px] text-black dark:text-white leading-[1.6]">
                My early cable-only links between modules went slack under Newton equilibrium
                solving. Crossing struts joined at machined brass ball joints let me carry vibration
                and chord bends smoothly across the entire stack.
              </p>
            </div>
            <div>
              <h3 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-black dark:text-white">
                How I tune via mass density.
              </h3>
              <p className="mt-3 text-[15px] text-black dark:text-white leading-[1.6]">
                Equilibrium locks each wire&rsquo;s tension (58–137 N), so I tune pitch using linear
                mass density: μ = T / (2Lf)². Lowest bass strings use wound wraps (~30 g/m) over a
                0.5 mm structural steel core.
              </p>
            </div>
            <div>
              <h3 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-black dark:text-white">
                Electromagnetic sustain.
              </h3>
              <p className="mt-3 text-[15px] text-black dark:text-white leading-[1.6]">
                I positioned outrigger coils (3.5 mm clearance) to track wire pitch with a 512-point
                FFT so notes sustain endlessly or freeze sounding harmonies in place.
              </p>
            </div>
            <div>
              <h3 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em] text-black dark:text-white">
                Real-world limits I know about.
              </h3>
              <p className="mt-3 text-[15px] text-black dark:text-white leading-[1.6]">
                My solver assumes linear-elastic steel, zero gravity/damping, and concurrent hubs.
                When I build hardware prototypes, I&rsquo;ll need ADS8688 SPI verification, HX711
                bench calibration, and stiff 9 mm outrigger rods.
              </p>
            </div>
          </div>
        </section>

        <footer className="pt-8 border-t border-black/[0.12] dark:border-white/[0.12] flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-black dark:text-white">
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
    </div>
  );
}

interface PhysicsPageProps {
  assembly: TensegrityAssembly;
  pressState: PressResponseState;
  movableHubs: HubNode[];
  selectedHub: number;
  onSelectHub: (idx: number) => void;
  onPressForceChange: (forceN: number) => void;
  onPluckWire: (idx: number) => void;
}

export function PhysicsPage({
  assembly,
  pressState,
  movableHubs,
  selectedHub,
  onSelectHub,
  onPressForceChange,
  onPluckWire,
}: PhysicsPageProps) {
  const maxAbsCents = Math.max(
    120,
    Math.abs(pressState.maxSharpCents),
    Math.abs(pressState.maxFlatCents)
  );

  return (
    <div
      data-testid="physics-page"
      className="min-h-screen w-full bg-white dark:bg-[#080a0c] text-black dark:text-white pt-16 sm:pt-20 pb-14 sm:pb-20 pl-4 pr-[3.5rem] md:px-10 lg:px-14 transition-colors"
    >
      <div className="max-w-6xl mx-auto">
        {/* Hero Statement + Live Pitch-Shift Graph — matches StoryPage 6/6 split */}
        <section className="pt-6 sm:pt-14 pb-10 sm:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6">
              <p className="text-[16px] sm:text-[19px] font-semibold tracking-[-0.015em] text-[#0071e3] dark:text-[#f4d88c]">
                Mattakokilā · Live Physics
              </p>
              <h1
                className="mt-2 font-semibold tracking-[-0.032em] text-black dark:text-white leading-[1.05] text-balance"
                style={{ fontSize: 'clamp(2.2rem, 4.6vw, 3.85rem)' }}
              >
                Watch pure tension bend every chord.
              </h1>
              <p className="mt-5 text-[16px] sm:text-[17px] leading-[1.58] text-black dark:text-white max-w-xl">
                Select any movable interior brass hub, apply inward force, and watch how tensions
                and pitches redistribute immediately across every coupled wire in my solver.
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-[13px] font-semibold tracking-[-0.01em] text-[#0071e3] dark:text-[#f4d88c]">
                  Chord Morphing · {assembly.wires.length} wires
                </p>
                <span className="text-[12px] sm:text-[13px] font-mono tabular-nums text-black dark:text-white">
                  +{pressState.maxSharpCents}¢ / {pressState.maxFlatCents}¢ peak
                </span>
              </div>

              <div className="mt-3 h-48 sm:h-52 w-full py-3 flex items-center gap-[2px] border-y border-black/[0.12] dark:border-white/[0.12]">
                {assembly.wires.map((w, i) => {
                  const cents = pressState.wireCentsDelta[i] || 0;
                  const pct = Math.min(48, (Math.abs(cents) / maxAbsCents) * 48);
                  const isSharp = cents >= 0;
                  const barColor = w.kind === 'vertical' ? '#e59a38' : '#0071e3';
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => onPluckWire(i)}
                      title={`${w.id} (${w.noteName}) · ${cents >= 0 ? '+' : ''}${cents}¢`}
                      className="relative h-full flex-1 flex items-center justify-center hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    >
                      <div className="w-full h-px bg-black/15 dark:bg-white/18" />
                      {Math.abs(cents) > 0 && (
                        <div
                          className="absolute left-0 right-0 rounded-[1px] transition-all duration-150"
                          style={{
                            backgroundColor: barColor,
                            height: `${Math.max(2, pct)}%`,
                            bottom: isSharp ? '50%' : undefined,
                            top: isSharp ? undefined : '50%',
                          }}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 mt-3 text-[11px] sm:text-[12px] text-[#424245] dark:text-[#a1a1a6] font-mono">
                <span>Click any bar to pluck</span>
                <div className="flex items-center gap-4">
                  <span>Blue · Ring</span>
                  <span>Amber · Longitudinal</span>
                </div>
              </div>
            </div>
          </div>

          {/* Open hairline interactive controls */}
          <div className="mt-10 pt-6 border-t border-black/[0.12] dark:border-white/[0.12] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <label
                htmlFor="physics-hub-select"
                className="text-[13px] font-medium text-black dark:text-white whitespace-nowrap"
              >
                Active Hub
              </label>
              <select
                id="physics-hub-select"
                value={selectedHub}
                onChange={(e) => onSelectHub(parseInt(e.target.value, 10))}
                className="bg-transparent border-b border-black/30 dark:border-white/30 text-black dark:text-white text-[14px] font-mono py-1 pr-4 focus:outline-none focus:border-[#0071e3] dark:focus:border-[#f4d88c] cursor-pointer"
              >
                {movableHubs.map((h) => (
                  <option
                    key={h.index}
                    value={h.index}
                    className="bg-white dark:bg-[#101216] text-black dark:text-white"
                  >
                    Hub {h.index} · Ring {h.ring} · Slot {h.slot + 1}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-4 flex-1 max-w-md">
              <span className="text-[13px] font-medium text-black dark:text-white whitespace-nowrap">
                Press Force
              </span>
              <input
                type="range"
                min={0}
                max={30}
                step={0.5}
                value={pressState.forceN}
                onChange={(e) => onPressForceChange(parseFloat(e.target.value))}
                className="studio-slider flex-1"
              />
              <span className="text-[15px] font-mono tabular-nums text-[#0071e3] dark:text-[#f4d88c] w-14 text-right font-semibold">
                {pressState.forceN.toFixed(1)} N
              </span>
            </div>
          </div>

          {/* Open borderless metrics strip */}
          <div className="mt-8 sm:mt-10 pt-6 sm:pt-8 border-t border-black/[0.12] dark:border-white/[0.12] grid grid-cols-2 sm:grid-cols-4 gap-5 sm:gap-8">
            <div>
              <div className="text-[11.5px] sm:text-[12px] text-[#424245] dark:text-[#a1a1a6]">Overall Length</div>
              <div
                className="mt-1 font-semibold font-mono tabular-nums tracking-[-0.025em] leading-none"
                style={{ fontSize: 'clamp(1.35rem, 2.8vw, 2.25rem)' }}
              >
                {assembly.lengthM.toFixed(2)} m
              </div>
            </div>
            <div>
              <div className="text-[11.5px] sm:text-[12px] text-[#424245] dark:text-[#a1a1a6]">Softest Mode</div>
              <div
                className="mt-1 font-semibold font-mono tabular-nums tracking-[-0.025em] leading-none"
                style={{ fontSize: 'clamp(1.35rem, 2.8vw, 2.25rem)' }}
              >
                {assembly.softestStiffnessNPerM.toFixed(assembly.softestStiffnessNPerM < 10 ? 1 : 0)}{' '}
                N/m
              </div>
            </div>
            <div>
              <div className="text-[11.5px] sm:text-[12px] text-[#424245] dark:text-[#a1a1a6]">Movable Hubs</div>
              <div
                className="mt-1 font-semibold font-mono tabular-nums tracking-[-0.025em] leading-none text-[#0071e3] dark:text-[#f4d88c]"
                style={{ fontSize: 'clamp(1.35rem, 2.8vw, 2.25rem)' }}
              >
                {movableHubs.length} / {assembly.hubs.length}
              </div>
            </div>
            <div>
              <div className="text-[11.5px] sm:text-[12px] text-[#424245] dark:text-[#a1a1a6]">
                Hub {pressState.pressedHubIndex} Flex
              </div>
              <div
                className="mt-1 font-semibold font-mono tabular-nums tracking-[-0.025em] leading-none text-[#0071e3] dark:text-[#f4d88c]"
                style={{ fontSize: 'clamp(1.35rem, 2.8vw, 2.25rem)' }}
              >
                {pressState.peakDeflectionMm.toFixed(2)} mm
              </div>
            </div>
          </div>
        </section>

        {/* Open Borderless Wire Schedule — split into two compact side-by-side tables */}
        <section className="py-12 sm:py-16 border-t border-black/[0.12] dark:border-white/[0.12]">
          <p className="text-[15px] sm:text-[17px] font-semibold tracking-[-0.012em] text-black dark:text-white">
            Wire Schedule
          </p>
          <h2
            className="mt-1.5 font-semibold tracking-[-0.028em] text-black dark:text-white leading-[1.08]"
            style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.35rem)' }}
          >
            Every string, tension, and pitch shift.
          </h2>

          {(() => {
            const perCol = Math.ceil(assembly.wires.length / 3);
            const allRows = assembly.wires.map((w, i) => ({ w, i }));
            const columns = [
              allRows.slice(0, perCol),
              allRows.slice(perCol, perCol * 2),
              allRows.slice(perCol * 2),
            ];
            return (
              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-y-5">
                {columns.map((rows, colIdx) => (
                  <div
                    key={colIdx}
                    className={`overflow-x-auto ${
                      colIdx > 0
                        ? 'pt-4 md:pt-0 border-t md:border-t-0 border-black/[0.1] dark:border-white/[0.1] lg:border-l lg:border-black/[0.12] dark:lg:border-white/[0.12] lg:pl-6'
                        : ''
                    } ${colIdx < 2 ? 'lg:pr-6' : ''} ${
                      colIdx === 1 ? 'md:pl-5 md:border-l md:border-black/[0.12] dark:md:border-white/[0.12]' : ''
                    } ${colIdx === 0 ? 'md:pr-5' : ''}`}
                  >
                    <table className="w-full text-[12px] font-mono tabular-nums border-collapse">
                      <thead>
                        <tr className="text-[#424245] dark:text-[#a1a1a6] border-b border-black/20 dark:border-white/20 text-[11px]">
                          <th className="py-1.5 pr-2 text-left font-medium">Wire</th>
                          <th className="py-1.5 px-2 text-left font-medium">Note</th>
                          <th className="py-1.5 px-2 text-right font-medium">Freq</th>
                          <th className="py-1.5 px-2 text-right font-medium">Tension</th>
                          <th className="py-1.5 pl-2 text-right font-medium">Shift</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map(({ w, i }) => {
                          const cents = pressState.wireCentsDelta[i] || 0;
                          const freq = pressState.wireFreqsHz[i] || w.baseFreqHz;
                          const tens = pressState.wireTensionsN[i] || w.restTensionN;
                          return (
                            <tr
                              key={w.id}
                              onClick={() => onPluckWire(i)}
                              className="border-b border-black/[0.08] dark:border-white/[0.08] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors cursor-pointer"
                            >
                              <td className="py-1.5 pr-2 font-semibold">{w.id}</td>
                              <td className="py-1.5 px-2 whitespace-nowrap">
                                <span className="font-medium">{w.noteName}</span>
                                <span className="ml-1.5 text-[10px] font-sans text-[#424245] dark:text-[#a1a1a6]">
                                  {w.isWound ? 'Wound' : 'Plain'}
                                </span>
                              </td>
                              <td className="py-1.5 px-2 text-right whitespace-nowrap">
                                {freq.toFixed(1)} Hz
                              </td>
                              <td className="py-1.5 px-2 text-right whitespace-nowrap">
                                {tens.toFixed(0)} N
                              </td>
                              <td
                                className={`py-1.5 pl-2 text-right font-semibold whitespace-nowrap ${
                                  cents > 5
                                    ? 'text-[#c26d00] dark:text-[#f4d88c]'
                                    : cents < -5
                                      ? 'text-[#0071e3] dark:text-[#6dc4ff]'
                                      : 'text-[#424245] dark:text-[#a1a1a6]'
                                }`}
                              >
                                {cents > 0 ? `+${cents}` : cents}¢
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            );
          })()}
        </section>

        {/* Two Live Interactive STL CAD Files & Component Exports */}
        <StlExportSection assembly={assembly} />

        <footer className="pt-8 border-t border-black/[0.12] dark:border-white/[0.12] flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-black dark:text-white">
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
    </div>
  );
}

export function CircuitsPage() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const pointerStartX = useRef<number | null>(null);
  const count = REFERENCE_SHEETS.length;
  const active = REFERENCE_SHEETS[activeIndex] ?? REFERENCE_SHEETS[0];

  const goPrev = () => setActiveIndex((i) => (i - 1 + count) % count);
  const goNext = () => setActiveIndex((i) => (i + 1) % count);

  useEffect(() => {
    if (!autoPlay || isHovered || zoomed) return;
    const id = window.setInterval(() => {
      setActiveIndex((i) => (i + 1) % count);
    }, 4000);
    return () => window.clearInterval(id);
  }, [autoPlay, isHovered, zoomed, count, activeIndex]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setActiveIndex((i) => (i + 1) % count);
      } else if (e.key === 'ArrowLeft') {
        setActiveIndex((i) => (i - 1 + count) % count);
      } else if (e.key === 'Escape' && zoomed) {
        setZoomed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [count, zoomed]);

  const handlePointerDown = (e: React.PointerEvent) => {
    pointerStartX.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (pointerStartX.current === null) return;
    const dx = e.clientX - pointerStartX.current;
    pointerStartX.current = null;
    if (dx < -45) goNext();
    else if (dx > 45) goPrev();
  };

  return (
    <div
      data-testid="circuits-page"
      className="min-h-screen w-full bg-white dark:bg-[#080a0c] text-black dark:text-white pt-16 sm:pt-20 pb-14 sm:pb-20 pl-4 pr-[3.5rem] md:px-10 lg:px-14 transition-colors"
    >
      <div className="max-w-6xl mx-auto">
        {/* Editorial Hero Statement — matches StoryPage */}
        <section className="pt-6 sm:pt-14 pb-8 sm:pb-12">
          <div className="max-w-3xl">
            <p className="text-[16px] sm:text-[19px] font-semibold tracking-[-0.015em] text-[#0071e3] dark:text-[#f4d88c]">
              Mattakokilā · Circuits &amp; CAD
            </p>
            <h1
              className="mt-2 font-semibold tracking-[-0.032em] text-black dark:text-white leading-[1.05] text-balance"
              style={{ fontSize: 'clamp(2rem, 4.6vw, 3.85rem)' }}
            >
              Every drawing, hub detail, and schematic.
            </h1>
            <p className="mt-4 sm:mt-5 text-[15px] sm:text-[17px] leading-[1.58] text-black dark:text-white max-w-2xl">
              Step through my general arrangement CAD, exploded brass ball-joint hub, measured
              press-response plot, and three-sheet analog-to-MIDI electronics architecture.
            </p>
          </div>

          {/* Clean text-link tabs with subtle active underline (zero pills) */}
          <div className="mt-8 sm:mt-10 pt-3 sm:pt-4 border-t border-black/[0.12] dark:border-white/[0.12] flex items-center gap-5 sm:gap-6 overflow-x-auto no-scrollbar pb-1">
            {REFERENCE_SHEETS.map((sheet, idx) => {
              const isActive = activeIndex === idx;
              return (
                <button
                  key={sheet.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-pressed={isActive}
                  className={`relative py-2 text-[13px] transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-black dark:text-white font-semibold'
                      : 'text-[#424245] dark:text-[#a1a1a6] hover:text-black dark:hover:text-white'
                  }`}
                >
                  {sheet.label}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#0071e3] dark:bg-[#eab85a]"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {/* Full-Width Clean Auto-Advancing Gallery */}
        <section className="pb-14 sm:pb-20">
          <div
            className="relative border-y border-black/[0.12] dark:border-white/[0.12] bg-white overflow-hidden select-none touch-pan-y"
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            data-testid="circuits-carousel"
            data-slide-index={activeIndex}
            data-autoplay={autoPlay ? 'on' : 'off'}
          >
            <div
              className="flex transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform"
              style={{ transform: `translateX(-${activeIndex * 100}%)` }}
            >
              {REFERENCE_SHEETS.map((sheet, idx) => (
                <div
                  key={sheet.id}
                  className="w-full shrink-0 flex items-center justify-center bg-white"
                >
                  <img
                    src={sheet.src}
                    alt={sheet.label}
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="w-full h-auto max-h-[68vh] object-contain block cursor-zoom-in"
                    onClick={() => {
                      if (idx === activeIndex) setZoomed(true);
                    }}
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goPrev();
              }}
              aria-label="Previous slide"
              className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                goNext();
              }}
              aria-label="Next slide"
              className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            {autoPlay && !isHovered && !zoomed && (
              <div className="absolute bottom-0 inset-x-0 h-[2.5px] bg-black/10 pointer-events-none">
                <div
                  key={`prog-${activeIndex}`}
                  className="h-full bg-[#0071e3] dark:bg-[#eab85a] animate-carousel-progress"
                />
              </div>
            )}
          </div>

          {/* Caption & quiet utility row */}
          <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <div className="text-[12px] font-mono tabular-nums text-[#0071e3] dark:text-[#f4d88c]">
                Sheet {activeIndex + 1} of {count} · {active.label}
              </div>
              <p className="text-[15px] text-black dark:text-white leading-relaxed">
                {active.caption}
              </p>
            </div>
            <div className="flex items-center gap-4 shrink-0 text-[13px]">
              <button
                type="button"
                onClick={() => setAutoPlay((p) => !p)}
                aria-label={autoPlay ? 'Pause slideshow' : 'Play slideshow'}
                aria-pressed={autoPlay}
                data-testid="carousel-autoplay-toggle"
                className="flex items-center gap-1.5 text-black dark:text-white hover:opacity-70 transition-opacity cursor-pointer"
              >
                {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{autoPlay ? 'Pause auto' : 'Play auto'}</span>
              </button>
              <button
                type="button"
                onClick={() => setZoomed(true)}
                className="flex items-center gap-1.5 text-[#0071e3] dark:text-[#f4d88c] font-medium hover:opacity-75 transition-opacity cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                <span>Full view</span>
              </button>
            </div>
          </div>

          {/* Thumbnail strip */}
          <div className="mt-6 sm:mt-8 flex gap-3 overflow-x-auto no-scrollbar pb-2">
            {REFERENCE_SHEETS.map((sheet, idx) => (
              <button
                key={sheet.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`flex flex-col gap-2 pb-1.5 border-b-2 transition-colors cursor-pointer shrink-0 w-36 text-left ${
                  activeIndex === idx
                    ? 'border-[#0071e3] dark:border-[#eab85a]'
                    : 'border-transparent opacity-65 hover:opacity-100'
                }`}
              >
                <img
                  src={sheet.src}
                  alt={sheet.label}
                  referrerPolicy="no-referrer"
                  className="w-full h-16 object-cover bg-white"
                />
                <span className="text-[11px] font-medium text-black dark:text-white truncate">
                  {sheet.label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* Two-column editorial architecture notes — matches StoryPage */}
        <section className="py-14 sm:py-20 border-t border-black/[0.12] dark:border-white/[0.12]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-16 gap-y-12">
            <ScrollReveal>
              <h3 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em]">
                Analog piezo front-end.
              </h3>
              <p className="mt-3 text-[15px] text-black dark:text-white leading-[1.6]">
                I isolate a piezo disc in each brass hub, feeding an OPA2365 low-noise preamp into
                an ADS8688 16-bit 8-channel ADC for clean pluck transients and continuous harmonic
                pitch tracking.
              </p>
            </ScrollReveal>
            <ScrollReveal delayMs={80}>
              <h3 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em]">
                Sustainer coil drivers.
              </h3>
              <p className="mt-3 text-[15px] text-black dark:text-white leading-[1.6]">
                I mounted 20 Ω electromagnetic coils on rigid outrigger rods clearing each wire by
                3.5 mm, running up to 0.4 A to hold infinite sustain or freeze sounding harmonies.
              </p>
            </ScrollReveal>
            <ScrollReveal delayMs={120}>
              <h3 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em]">
                Load-cell force sensing.
              </h3>
              <p className="mt-3 text-[15px] text-black dark:text-white leading-[1.6]">
                I use HX711 24-bit converters to read strut strain collars at 80 SPS and measure
                real-time compression force when any hub is pressed inward.
              </p>
            </ScrollReveal>
            <ScrollReveal delayMs={160}>
              <h3 className="text-[20px] sm:text-[22px] font-semibold tracking-[-0.02em]">
                Modular bus &amp; master unit.
              </h3>
              <p className="mt-3 text-[15px] text-black dark:text-white leading-[1.6]">
                I link every 4-module node via auto-addressed RS-485 over rugged M12-A 8-pin
                connectors into my Teensy 4.1 master with MPE MIDI and dual footswitches.
              </p>
            </ScrollReveal>
          </div>
        </section>

        <footer className="pt-8 border-t border-black/[0.12] dark:border-white/[0.12] flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-black dark:text-white">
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

      {/* Full-resolution lightbox */}
      {zoomed && (
        <div
          className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-4"
          onClick={() => setZoomed(false)}
        >
          <button
            type="button"
            onClick={() => setZoomed(false)}
            aria-label="Close zoomed view"
            className="fixed top-4 right-4 p-2.5 text-white bg-white/15 hover:bg-white/30 rounded-full cursor-pointer z-10"
          >
            <X className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goPrev();
            }}
            aria-label="Previous slide"
            className="fixed left-4 top-1/2 -translate-y-1/2 p-2.5 text-white bg-white/15 hover:bg-white/30 rounded-full cursor-pointer z-10"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <img
            src={active.src}
            alt={active.label}
            referrerPolicy="no-referrer"
            className="max-w-full max-h-[90vh] object-contain bg-white"
            onClick={(e) => e.stopPropagation()}
          />

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              goNext();
            }}
            aria-label="Next slide"
            className="fixed right-4 top-1/2 -translate-y-1/2 p-2.5 text-white bg-white/15 hover:bg-white/30 rounded-full cursor-pointer z-10"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>
      )}
    </div>
  );
}

export function CodePage() {
  return (
    <div
      data-testid="code-page"
      className="min-h-screen w-full bg-white dark:bg-[#080a0c] text-black dark:text-white pt-16 sm:pt-20 pb-14 sm:pb-20 pl-4 pr-[3.5rem] md:px-10 lg:px-14 transition-colors"
    >
      <div className="max-w-6xl mx-auto">
        {/* Editorial Hero Statement — matches StoryPage */}
        <section className="pt-6 sm:pt-14 pb-10 sm:pb-16">
          <div className="max-w-3xl">
            <p className="text-[16px] sm:text-[19px] font-semibold tracking-[-0.015em] text-[#0071e3] dark:text-[#f4d88c]">
              Mattakokilā · Code &amp; Sound Engine
            </p>
            <h1
              className="mt-2 font-semibold tracking-[-0.032em] text-black dark:text-white leading-[1.05] text-balance"
              style={{ fontSize: 'clamp(2.2rem, 4.6vw, 3.85rem)' }}
            >
              Physics equations, turned into live sound.
            </h1>
            <p className="mt-5 text-[16px] sm:text-[17px] leading-[1.58] text-black dark:text-white max-w-2xl">
              Open excerpts from my real equilibrium solver, Karplus-Strong physical waveguide
              synthesis, full-wire keyboard map, and companion RP2040 / Teensy 4.1 architecture.
            </p>
          </div>
        </section>

        {/* Open Two-Column Editorial Code Chapters — zero card wrappers */}
        <div>
          {CODE_EXCERPTS.map((item, idx) => (
            <section
              key={item.file}
              className="py-14 sm:py-20 border-t border-black/[0.12] dark:border-white/[0.12]"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
                <ScrollReveal direction="left" className="lg:col-span-5">
                  <p className="text-[13px] font-mono text-[#0071e3] dark:text-[#f4d88c]">
                    0{idx + 1}. {item.file}
                  </p>
                  <h2
                    className="mt-2 font-semibold tracking-[-0.026em] text-black dark:text-white leading-[1.1] text-balance"
                    style={{ fontSize: 'clamp(1.6rem, 2.8vw, 2.3rem)' }}
                  >
                    {item.title}
                  </h2>
                  <p className="mt-4 text-[15px] leading-[1.62] text-black dark:text-white">
                    {item.description}
                  </p>
                </ScrollReveal>

                <ScrollReveal direction="right" delayMs={80} className="lg:col-span-7">
                  <pre className="w-full overflow-x-auto py-4 px-3.5 sm:py-5 sm:px-6 border-y border-black/[0.12] dark:border-white/[0.14] bg-black/[0.025] dark:bg-white/[0.03] text-[11px] sm:text-[13px] leading-[1.6] font-mono text-black dark:text-white">
                    <code>{item.code}</code>
                  </pre>
                </ScrollReveal>
              </div>
            </section>
          ))}
        </div>

        <footer className="pt-8 border-t border-black/[0.12] dark:border-white/[0.12] flex flex-col sm:flex-row items-center justify-between gap-3 text-[12px] text-black dark:text-white">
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
    </div>
  );
}
