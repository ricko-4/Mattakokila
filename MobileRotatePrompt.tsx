import { Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface MobileRotatePromptProps {
  enabled?: boolean;
}

/**
 * Non-blocking mobile landscape suggestion banner.
 * Only appears on portrait phones inside the 3D Instrument view and can be
 * dismissed with a single tap so the entire app works cleanly in portrait too.
 */
export default function MobileRotatePrompt({ enabled = false }: MobileRotatePromptProps) {
  const [needsLandscape, setNeedsLandscape] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setNeedsLandscape(false);
      return;
    }

    const checkOrientation = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const isPortrait = h > w;
      const isCoarseTouch =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(hover: none) and (pointer: coarse)').matches;
      const isMobileWidth = w <= 640;
      setNeedsLandscape(isPortrait && (isMobileWidth || isCoarseTouch) && Math.min(w, h) <= 820);
    };

    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    return () => {
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
    };
  }, [enabled]);

  if (!enabled || !needsLandscape || dismissed) return null;

  return (
    <div
      role="status"
      data-testid="mobile-rotate-prompt"
      className="fixed top-[60px] left-1/2 -translate-x-1/2 z-20 w-[calc(100vw-1.5rem)] max-w-sm flex items-center gap-2.5 px-3 py-2 rounded-xl border border-black/[0.12] dark:border-white/[0.14] bg-white/95 dark:bg-[#12141a]/95 text-black dark:text-white shadow-md"
    >
      <Smartphone className="w-4 h-4 shrink-0 text-[#0071e3] dark:text-[#eab85a] animate-phone-tilt" />
      <span className="text-[11.5px] leading-snug flex-1">
        Rotate sideways for a wider playing view.
      </span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss rotate tip"
        className="p-1 rounded-md text-black/70 dark:text-white/70 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
