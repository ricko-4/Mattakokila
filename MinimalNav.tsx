import { Atom, BookOpen, Code2, Cpu, Home, Moon, Music, Sun } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type PageId = 'home' | 'instrument' | 'story' | 'physics' | 'circuits' | 'code';
export type ColorMode = 'day' | 'night';

interface MinimalNavProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  colorMode: ColorMode;
  onToggleColorMode: () => void;
  rightSlot?: React.ReactNode;
}

const NAV_LINKS: Array<{ id: PageId; label: string; mobileLabel: string; Icon: LucideIcon }> = [
  { id: 'home', label: 'Home', mobileLabel: 'Home', Icon: Home },
  { id: 'instrument', label: 'Instrument', mobileLabel: 'Play', Icon: Music },
  { id: 'story', label: 'Story', mobileLabel: 'Story', Icon: BookOpen },
  { id: 'physics', label: 'Physics', mobileLabel: 'Physics', Icon: Atom },
  { id: 'circuits', label: 'Circuits', mobileLabel: 'Circuits', Icon: Cpu },
  { id: 'code', label: 'Code', mobileLabel: 'Code', Icon: Code2 },
];

export default function MinimalNav({
  activePage,
  onNavigate,
  colorMode,
  onToggleColorMode,
  rightSlot,
}: MinimalNavProps) {
  const isDay = colorMode === 'day';

  return (
    <>
      <header className="fixed top-0 inset-x-0 z-30 h-14 bg-white dark:bg-[#080a0c] border-b border-black/[0.06] dark:border-white/[0.06] transition-colors">
        <div className="max-w-[1320px] mx-auto h-full px-4 sm:px-6 md:px-10 flex items-center justify-between gap-3 md:gap-6">
          {/* Clean mobile brand logo + wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="md:hidden flex items-center gap-2 min-w-0 cursor-pointer"
          >
            <img
              src="/assets/aistudio/image_2dab1600.png"
              alt="Mattakokilā"
              className="w-7 h-7 object-contain shrink-0"
              draggable={false}
            />
            <span className="text-[14px] font-medium tracking-[-0.015em] text-black dark:text-white truncate">
              Mattakokilā
            </span>
          </button>

          {/* Clean desktop brand logo */}
          <button
            type="button"
            onClick={() => onNavigate('home')}
            aria-label="Mattakokilā Home"
            className="hidden md:flex items-center justify-start w-16 shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
          >
            <img
              src="/assets/aistudio/image_2dab1600.png"
              alt="Mattakokilā"
              className="w-8 h-8 object-contain"
              draggable={false}
            />
          </button>

          {/* Desktop single-line navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center justify-center gap-7 lg:gap-8"
          >
            {NAV_LINKS.map((item) => {
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`relative text-[11px] uppercase tracking-[0.12em] transition-all duration-200 cursor-pointer whitespace-nowrap shrink-0 py-1 ${
                    active
                      ? 'text-black dark:text-white font-medium'
                      : 'text-black dark:text-white hover:opacity-65'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="animate-nav-underline absolute left-0 right-0 bottom-0 h-[1.5px] bg-black dark:bg-white"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right controls: optional Pro button + Theme toggle */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {rightSlot}
            <button
              type="button"
              onClick={onToggleColorMode}
              aria-label={isDay ? 'Switch to night mode' : 'Switch to day mode'}
              aria-pressed={isDay}
              data-testid="theme-toggle"
              className="flex items-center justify-center gap-1.5 min-w-[34px] h-[32px] px-2 sm:px-3 text-[11px] font-normal tracking-[0.04em] border border-black/30 dark:border-white/30 text-black dark:text-white hover:border-black dark:hover:border-white transition-colors cursor-pointer whitespace-nowrap shrink-0 bg-transparent"
            >
              {isDay ? (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Night</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#eab85a]" />
                  <span className="hidden sm:inline">Day</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Sleek compact vertical floating navigation rail (site Day/Night color-coded) */}
      <nav
        aria-label="Mobile navigation"
        data-testid="mobile-floating-tabs"
        className="md:hidden fixed right-1.5 top-[46%] -translate-y-1/2 z-30 flex flex-col items-center gap-0.5 p-1 rounded-full bg-white/95 dark:bg-[#14161b]/95 ring-1 ring-black/[0.07] dark:ring-white/[0.1] shadow-[0_6px_18px_rgba(0,0,0,0.08)] dark:shadow-[0_8px_22px_rgba(0,0,0,0.45)]"
      >
        {NAV_LINKS.map((item) => {
          const active = activePage === item.id;
          const Icon = item.Icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              aria-label={item.label}
              className={`flex flex-col items-center justify-center rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer shrink-0 ${
                active
                  ? 'w-9 py-2 gap-[3px] bg-[#0071e3] dark:bg-[#eab85a] text-white dark:text-[#0b0c0e] shadow-[0_3px_10px_rgba(0,113,227,0.28)] dark:shadow-[0_3px_10px_rgba(234,184,90,0.25)]'
                  : 'w-8 h-8 text-black/70 dark:text-white/75 hover:bg-black/[0.05] dark:hover:bg-white/[0.08]'
              }`}
            >
              <Icon className="w-[14px] h-[14px] shrink-0" strokeWidth={active ? 2.2 : 1.7} />
              {active && (
                <span className="text-[7.5px] font-semibold tracking-[0.01em] leading-none">
                  {item.mobileLabel}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </>
  );
}
