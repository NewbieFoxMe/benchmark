import { useEffect, useState } from 'react';
import { cn } from 'cn';

const NAV_ITEMS = [
  { href: '#overview', label: '总览' },
  { href: '#capability', label: '能力榜' },
  { href: '#economics', label: '成本与效率' },
  { href: '#serving', label: '自部署卡时费' },
  { href: '#fun', label: '趣味检测' },
  { href: '#pelican', label: '鹈鹕画廊' },
  { href: '#arena', label: 'Arena 参照' },
];

export function SiteHeader({ updatedLabel, ready }: { updatedLabel: string; ready: boolean }) {
  const [activeId, setActiveId] = useState('#overview');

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
    <header className="sticky top-0 z-50 border-b border-border bg-[#070911]/82 backdrop-blur-xl">
      <div className="mx-auto flex min-h-[58px] w-[min(100%-32px,1480px)] items-center gap-4">
        <a
          href="#overview"
          aria-label="Benchmark 首页"
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-violet-400/30 bg-[#141a2d]/90 py-1 pr-3.5 pl-1.5 text-[14.5px] font-extrabold tracking-tight text-white shadow-[0_0_20px_rgba(139,110,255,0.2)]"
        >
          <span className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-emerald-400 text-[13px] font-black text-[#070911]">
            B
          </span>
          <span className="hidden sm:inline">Benchmark</span>
        </a>

        <nav
          aria-label="主导航"
          className="mx-auto flex items-center gap-0.5 overflow-x-auto rounded-full border border-border bg-[#101524]/85 p-[3px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className={cn(
                'rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors',
                activeId === item.href
                  ? 'bg-gradient-to-r from-violet-500/30 to-sky-500/20 text-white shadow-[inset_0_0_0_1px_rgba(167,139,250,0.38)]'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white',
              )}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-bold whitespace-nowrap text-emerald-300 md:inline-flex">
          <span className="size-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#10d9a3]" />
          {updatedLabel}
        </span>
      </div>
    </header>
  );
}
