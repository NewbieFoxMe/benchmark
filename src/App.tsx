import { useEffect, useMemo, useState } from 'react';
import { ModelDossierSheet } from '@/components/ModelDossierSheet';
import { ModelIcon } from '@/components/ModelIdentity';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TooltipProvider } from '@/components/ui/tooltip';
import { preloadModelIcons } from '@/lib/chart-kit';
import { fmtDate, isValidCapabilityDataset, isValidServingDataset } from '@/lib/data-model';
import { ThemeProvider } from '@/lib/theme';
import type { CapabilityDataset, CapabilityModel, ServingDataset } from '@/lib/types';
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

function BenchmarkApp() {
  const [cap, setCap] = useState<CapabilityDataset | null>(null);
  const [srv, setSrv] = useState<ServingDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [activePelican, setActivePelican] = useState<CapabilityModel | null>(null);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      fetchJson('/data/capability.json'),
      fetchJson('/data/serving.json'),
    ]).then(([capRes, srvRes]) => {
      if (!active) return;
      const c = capRes.status === 'fulfilled' && isValidCapabilityDataset(capRes.value) ? capRes.value : null;
      const s = srvRes.status === 'fulfilled' && isValidServingDataset(srvRes.value) ? srvRes.value : null;
      preloadModelIcons([...(c?.models ?? []), ...(s?.curves ?? [])]);
      setCap(c);
      setSrv(s);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const selectedCap = useMemo(
    () => (selectedModelId && cap ? cap.models.find((m) => m.id === selectedModelId) ?? null : null),
    [cap, selectedModelId],
  );
  const selectedCurves = useMemo(
    () => (selectedModelId && srv ? srv.curves.filter((c) => c.modelId === selectedModelId) : []),
    [selectedModelId, srv],
  );

  const updatedLabel = loading ? '更新中…' : srv ? `更新 ${fmtDate(srv.publishedAt)}` : '数据加载异常';

  return (
    <TooltipProvider delayDuration={180}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-[200] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-bold focus:text-primary-foreground"
      >
        跳转到主要内容
      </a>

      <SiteHeader updatedLabel={updatedLabel} ready={!loading} />

      <main id="main">
        {cap && srv ? <HeroOverview cap={cap} srv={srv} onSelectModel={setSelectedModelId} /> : null}
        <div className="mx-auto w-[min(100%-32px,1480px)] pt-10 pb-16">
          {cap ? <CapabilitySection dataset={cap} onSelectModel={setSelectedModelId} /> : null}
          {srv ? <ServingSection dataset={srv} onSelectModel={setSelectedModelId} /> : null}
          {cap ? <EconomicsSection dataset={cap} onSelectModel={setSelectedModelId} /> : null}
          {cap ? (
            <FunSection
              dataset={cap}
              activePelican={activePelican}
              onOpenPelican={setActivePelican}
              onSelectModel={setSelectedModelId}
            />
          ) : null}
        </div>
      </main>

      <footer className="border-t border-border bg-muted/35">
        <div className="mx-auto flex w-[min(100%-32px,1480px)] flex-wrap items-center justify-between gap-3 py-5 text-[11.5px] text-muted-foreground">
          <span>Benchmark · 开放权重模型评测与自部署基准</span>
          <a href="#overview" className="font-bold text-primary hover:underline">返回顶部 ↑</a>
        </div>
      </footer>

      <ModelDossierSheet
        modelId={selectedModelId}
        capModel={selectedCap}
        servingCurves={selectedCurves}
        onClose={() => setSelectedModelId(null)}
        onOpenPelican={(m) => {
          setSelectedModelId(null);
          setActivePelican(m);
        }}
      />

      <Dialog open={activePelican != null} onOpenChange={(open) => { if (!open) setActivePelican(null); }}>
        <DialogContent className="max-w-[min(94vw,1040px)] gap-0 overflow-hidden border-border bg-popover p-0 sm:max-w-[min(94vw,1040px)]">
          <DialogHeader className="border-b border-border bg-muted/50 px-4 py-3 text-left">
            <DialogTitle className="flex items-center gap-2 text-sm font-extrabold text-foreground">
              {activePelican ? <ModelIcon name={activePelican.name} org={activePelican.org} size="sm" /> : null}
              <span>{activePelican ? `${activePelican.name} · 鹈鹕骑自行车（原版交互 SVG）` : ''}</span>
            </DialogTitle>
          </DialogHeader>
          <div className="h-[min(76vh,650px)] bg-[#eef4f7]">
            {activePelican?.pelicanUrl ? (
              <iframe
                src={activePelican.pelicanUrl}
                title={`${activePelican.name} 鹈鹕骑自行车全屏预览`}
                sandbox="allow-scripts"
                className="block size-full border-0"
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <BenchmarkApp />
    </ThemeProvider>
  );
}
