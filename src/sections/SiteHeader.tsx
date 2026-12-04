import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useTheme } from '@/lib/theme';

const NAV_ITEMS = [
  { href: '#overview', label: '全景' },
  { href: '#capability', label: '能力矩阵' },
  { href: '#serving', label: '自部署遥测' },
  { href: '#economics', label: '成本与思考' },
  { href: '#pelican', label: '鹈鹕影院' },
];

export function SiteHeader({ updatedLabel, ready }: { updatedLabel: string; ready: boolean }) {
  const [activeId, setActiveId] = useState('#overview');
  const { isDark, toggleTheme } = useTheme();

  useEffect(() => {
    const sections = NAV_ITEMS.map((item) => document.querySelector(item.href)).filter(Boolean) as Element[];
    if (!('IntersectionObserver' in window) || sections.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (window.scrollY < 100) {
          setActiveId('#overview');
          return;
        }
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (top) setActiveId(`#${top.target.id}`);
      },
      { rootMargin: '-20% 0px -65% 0px', threshold: [0.05, 0.25, 0.5] },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [ready]);

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/82 backdrop-blur-xl">
      <div className="mx-auto flex min-h-[56px] w-[min(100%-32px,1480px)] items-center gap-3">
        <a
          href="#overview"
          aria-label="Benchmark 首页"
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-primary/30 bg-card/90 py-1 pr-3.5 pl-1.5 text-[14.5px] font-extrabold tracking-tight text-foreground shadow-xs"
        >
          <span className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-emerald-400 text-[13px] font-black text-slate-950">
            B
          </span>
          <span className="hidden sm:inline">Benchmark</span>
        </a>

        <nav
          aria-label="主导航"
          className="mx-auto flex items-center gap-0.5 overflow-x-auto rounded-full border border-border bg-muted/75 p-[3px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors',
                activeId === item.href
                  ? 'bg-card text-primary shadow-xs ring-1 ring-primary/25 dark:bg-gradient-to-r dark:from-violet-500/30 dark:to-sky-500/20 dark:text-white'
                  : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
              )}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-bold whitespace-nowrap text-emerald-700 dark:text-emerald-300 md:inline-flex">
            <span className="size-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_#10d9a3]" />
            {updatedLabel}
          </span>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={toggleTheme}
                aria-label={isDark ? '切换到浅色模式' : '切换到暗黑模式'}
                className="size-8 rounded-full border-border bg-card/85 text-foreground hover:border-primary/50"
              >
                {isDark ? <Sun className="size-4 text-amber-300" /> : <Moon className="size-4 text-violet-600" />}
              </Button>
            </TooltipTrigger>
            <TooltipContent>{isDark ? '切换浅色外观' : '切换暗夜外观'}</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}
