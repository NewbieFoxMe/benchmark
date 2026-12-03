import { useEffect, useState } from 'react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { isValidArenaDataset } from '@/lib/arena-data';
import { preloadModelIcons } from '@/lib/chart-kit';
import { fmtDate, isValidCapabilityDataset, isValidServingDataset } from '@/lib/data-model';
import type { ArenaDataset, CapabilityDataset, ServingDataset } from '@/lib/types';
import { ArenaSection } from '@/sections/ArenaSection';
import { CapabilitySection } from '@/sections/CapabilitySection';
import { EconomicsSection } from '@/sections/EconomicsSection';
import { FunSection } from '@/sections/FunSection';
import { HeroOverview } from '@/sections/HeroOverview';
import { ServingSection } from '@/sections/ServingSection';
import { SiteHeader } from '@/sections/SiteHeader';

async function fetchJson(url: string) {
  const resp = await fetch(url, { cache: 'no-store' });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${url}`);
  return resp.json();
}

export function App() {
  const [cap, setCap] = useState<CapabilityDataset | null>(null);
  const [srv, setSrv] = useState<ServingDataset | null>(null);
  const [arena, setArena] = useState<ArenaDataset | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      fetchJson('/data/capability.json'),
      fetchJson('/data/serving.json'),
      fetchJson('/data/arena-text.json'),
    ]).then(([capRes, srvRes, arenaRes]) => {
      if (!active) return;
      const c = capRes.status === 'fulfilled' && isValidCapabilityDataset(capRes.value) ? capRes.value : null;
      const s = srvRes.status === 'fulfilled' && isValidServingDataset(srvRes.value) ? srvRes.value : null;
      const a = arenaRes.status === 'fulfilled' && isValidArenaDataset(arenaRes.value) ? arenaRes.value : null;
      preloadModelIcons([...(c?.models ?? []), ...(s?.curves ?? [])]);
      setCap(c);
      setSrv(s);
      setArena(a);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const updatedLabel = loading ? '更新中…' : srv ? `更新 ${fmtDate(srv.publishedAt)}` : '数据加载异常';

  return (
    <TooltipProvider delayDuration={180}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-[200] focus:rounded-lg focus:bg-violet-600 focus:px-3 focus:py-2 focus:text-xs focus:font-bold focus:text-white"
      >
        跳转到主要内容
      </a>

      <SiteHeader updatedLabel={updatedLabel} ready={!loading} />

      <main id="main">
        {cap && srv ? <HeroOverview cap={cap} srv={srv} /> : null}
        <div className="mx-auto w-[min(100%-32px,1480px)] pt-9 pb-16">
          {cap ? <CapabilitySection dataset={cap} /> : null}
          {cap ? <EconomicsSection dataset={cap} /> : null}
          {srv ? <ServingSection dataset={srv} /> : null}
          {cap ? <FunSection dataset={cap} /> : null}
          {!loading ? <ArenaSection payload={arena} /> : null}
        </div>
      </main>

      <footer className="border-t border-border bg-[#06080f]">
        <div className="mx-auto flex w-[min(100%-32px,1480px)] flex-wrap items-center justify-between gap-3 py-5 text-[11.5px] text-slate-400">
          <span>Benchmark · 开放权重模型评测与自部署基准</span>
          <a href="#overview" className="font-bold text-violet-300 hover:underline">返回顶部 ↑</a>
        </div>
      </footer>
    </TooltipProvider>
  );
}
