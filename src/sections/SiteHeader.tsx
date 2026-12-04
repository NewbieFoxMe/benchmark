import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { cn } from 'cn';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useTheme } from '@/lib/theme';

const NAV_ITEMS = [
  { href: '#overview', code: '00', label: '概览' },
  { href: '#capability', code: '01', label: '谁更强' },
  { href: '#serving', code: '02', label: '谁能赚' },
  { href: '#economics', code: '03', label: '谁更省' },
  { href: '#pelican', code: '04', label: '趣味' },
];

function BrandPrismMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="bm-q1" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#8b6eff" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
        <linearGradient id="bm-q2" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#10d9a3" />
          <stop offset="100%" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      {/* Four-quadrant rose/telemetry prism emblem */}
      <path d="M12 2.2 A9.8 9.8 0 0 1 21.8 12 L14.8 12 A2.8 2.8 0 0 0 12 9.2 Z" fill="url(#bm-q1)" />
      <path d="M19.8 12 A7.8 7.8 0 0 1 12 19.8 L12 14.8 A2.8 2.8 0 0 0 14.8 12 Z" fill="url(#bm-q2)" opacity="0.92" />
      <path d="M12 18.2 A6.2 6.2 0 0 1 5.8 12 L9.2 12 A2.8 2.8 0 0 0 12 14.8 Z" fill="#8b6eff" opacity="0.62" />
      <path d="M4.2 12 A7.8 7.8 0 0 1 12 4.2 L12 9.2 A2.8 2.8 0 0 0 9.2 12 Z" fill="#10d9a3" opacity="0.78" />
      <circle cx="12" cy="12" r="2.1" fill="currentColor" opacity="0.88" />
    </svg>
  );
}

export function SiteHeader({ updatedLabel, ready }: { updatedLabel: string; ready: boolean }) {
  const [activeId, setActiveId] = useState('#overview');
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);
  const [indicator, setIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });
  const navRef = useRef<HTMLElement | null>(null);
  const linkRefs = useRef<Map<string, HTMLAnchorElement>>(new Map());
  const { isDark, toggleTheme } = useTheme();

  // Track reading progress & elevation state
  useEffect(() => {
    let raf = 0;
    const syncScroll = () => {
      raf = 0;
      const y = window.scrollY;
      setScrolled(y > 20);
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setProgress(Math.max(0, Math.min(1, y / max)));
      if (y < 90) setActiveId('#overview');
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(syncScroll);
    };
    syncScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [ready]);

  // Track active section via IntersectionObserver
  useEffect(() => {
    const sections = NAV_ITEMS.map((item) => document.querySelector(item.href)).filter(Boolean) as Element[];
    if (!('IntersectionObserver' in window) || sections.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (window.scrollY < 90) {
          setActiveId('#overview');
          return;
        }
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (top) setActiveId(`#${top.target.id}`);
      },
      { rootMargin: '-18% 0px -64% 0px', threshold: [0.05, 0.25, 0.5] },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [ready]);

  // Measure sliding magnetic cursor position
  useLayoutEffect(() => {
    const update = () => {
      const el = linkRefs.current.get(activeId);
      const nav = navRef.current;
      if (!el || !nav) return;
      setIndicator({ left: el.offsetLeft, width: el.offsetWidth, ready: true });
    };
    update();
    const ro = typeof ResizeObserver !== 'undefined' && navRef.current ? new ResizeObserver(update) : null;
    if (ro && navRef.current) ro.observe(navRef.current);
    window.addEventListener('resize', update);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [activeId]);

  const compactDate = updatedLabel.replace(/^更新\s*/, '');

  return (
    <header className="pointer-events-none sticky top-3 z-50 px-4">
      <div
        className={cn(
          'pointer-events-auto relative mx-auto flex h-12 w-full max-w-[900px] items-center justify-between gap-2 overflow-hidden rounded-2xl border px-3 transition-all duration-300 backdrop-blur-2xl',
          scrolled
            ? 'border-slate-900/12 bg-white/82 shadow-[0_10px_34px_-12px_rgba(15,23,42,0.22)] dark:border-white/14 dark:bg-[#0d1221]/82 dark:shadow-[0_14px_38px_-12px_rgba(0,0,0,0.75)]'
            : 'border-slate-900/8 bg-white/68 shadow-[0_6px_24px_-12px_rgba(15,23,42,0.12)] dark:border-white/10 dark:bg-[#0d1221]/68 dark:shadow-[0_8px_28px_-12px_rgba(0,0,0,0.55)]',
        )}
      >
        {/* Subtle top specular glass edge highlight */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-violet-400/50 to-transparent dark:via-white/25"
        />

        {/* Brand mark (no nested pill) */}
        <a
          href="#overview"
          aria-label="Benchmark 首页"
          className="group inline-flex shrink-0 items-center gap-2 rounded-xl px-1.5 py-1 text-foreground transition hover:text-primary"
        >
          <span className="transition-transform duration-300 group-hover:rotate-45">
            <BrandPrismMark />
          </span>
          <span className="hidden text-[14px] font-black tracking-tight sm:inline">Benchmark</span>
        </a>

        {/* Sliding magnetic nav dock */}
        <nav
          ref={navRef}
          aria-label="主导航"
          className="relative flex items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {indicator.ready ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 rounded-xl bg-primary/11 ring-1 ring-primary/25 transition-all duration-300 ease-out dark:bg-white/10 dark:ring-white/15"
              style={{ transform: `translateX(${indicator.left}px)`, width: `${indicator.width}px` }}
            />
          ) : null}

          {NAV_ITEMS.map((item) => {
            const isActive = activeId === item.href;
            return (
              <a
                key={item.href}
                href={item.href}
                ref={(node) => {
                  if (node) linkRefs.current.set(item.href, node);
                  else linkRefs.current.delete(item.href);
                }}
                onClick={() => setActiveId(item.href)}
                className={cn(
                  'relative z-10 inline-flex items-baseline gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors',
                  isActive ? 'text-primary dark:text-white' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span
                  className={cn(
                    'hidden font-mono text-[9.5px] font-bold transition-opacity md:inline',
                    isActive ? 'text-primary opacity-95 dark:text-emerald-300' : 'opacity-45',
                  )}
                >
                  {item.code}
                </span>
                <span>{item.label}</span>
              </a>
            );
          })}
        </nav>

        {/* Right telemetry pulse + seamless theme switch */}
        <div className="flex shrink-0 items-center gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="hidden cursor-default items-center gap-1.5 border-l border-border/80 pl-3 font-mono text-[11px] font-semibold whitespace-nowrap text-muted-foreground md:inline-flex">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
                </span>
                <span>{compactDate}</span>
              </span>
            </TooltipTrigger>
            <TooltipContent>基准数据快照 · {updatedLabel}</TooltipContent>
          </Tooltip>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? '切换到浅色模式' : '切换到暗黑模式'}
                className="group grid size-8 place-items-center rounded-xl text-muted-foreground transition hover:bg-muted/80 hover:text-foreground"
              >
                {isDark ? (
                  <Sun className="size-4 text-amber-300 transition-transform duration-300 group-hover:rotate-45" />
                ) : (
                  <Moon className="size-4 text-violet-600 transition-transform duration-300 group-hover:-rotate-12" />
                )}
              </button>
            </TooltipTrigger>
            <TooltipContent>{isDark ? '切换浅色外观' : '切换暗夜外观'}</TooltipContent>
          </Tooltip>
        </div>

        {/* Hairline reading progress laser */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 h-[1.5px] bg-gradient-to-r from-violet-500 via-sky-400 to-emerald-400 transition-[width] duration-75"
          style={{ width: `${(progress * 100).toFixed(2)}%` }}
        />
      </div>
    </header>
  );
}
