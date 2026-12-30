import { useEffect, useState } from 'react';

/**
 * Brief initial app-loading splash showing the transparent Mattakokila logo
 * rotating smoothly, then fading away cleanly once the app is ready.
 */
export default function LogoSplash() {
  const [phase, setPhase] = useState<'visible' | 'fading' | 'done'>('visible');

  useEffect(() => {
    let fadeTimer = 0;
    let doneTimer = 0;

    const startFade = () => {
      fadeTimer = window.setTimeout(() => {
        setPhase('fading');
        doneTimer = window.setTimeout(() => setPhase('done'), 450);
      }, 650);
    };

    if (document.readyState === 'complete') {
      startFade();
    } else {
      window.addEventListener('load', startFade, { once: true });
      // Fallback so splash never lingers on slow external resources
      const maxTimer = window.setTimeout(startFade, 1600);
      return () => {
        window.removeEventListener('load', startFade);
        window.clearTimeout(maxTimer);
        window.clearTimeout(fadeTimer);
        window.clearTimeout(doneTimer);
      };
    }

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  if (phase === 'done') return null;

  return (
    <div
      aria-label="Loading Mattakokilā"
      data-testid="logo-splash"
      className={`fixed inset-0 z-[120] flex flex-col items-center justify-center gap-3 bg-white dark:bg-[#080a0c] transition-opacity duration-450 ease-out ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <img
        src="/assets/aistudio/image_c447e172.png"
        alt="Mattakokilā logo"
        className="w-24 h-24 sm:w-28 sm:h-28 object-contain animate-logo-spin select-none"
        draggable={false}
      />
      <span className="text-[12px] uppercase tracking-[0.22em] text-black/65 dark:text-white/65">
        Mattakokilā
      </span>
    </div>
  );
}
