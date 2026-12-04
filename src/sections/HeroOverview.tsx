import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { ArrowDownRight, ArrowUpRight, Film, Gem, Sparkles, Trophy, Zap } from 'lucide-react';
import { cn } from 'cn';
import { ChartCanvas } from '@/components/ChartCanvas';
import { ModelIcon, ToneBadge } from '@/components/ModelIdentity';
import { SegmentedToggle } from '@/components/SegmentedToggle';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  CHART_ANIM,
  chartTooltip,
  crosshairPlugin,
  curvePeakIconsPlugin,
  frontierGlowPlugin,
  getChartTheme,
  scatterLogoPlugin,
  sweetSpotZonePlugin,
} from '@/lib/chart-kit';
import {
  MODEL_PALETTE,
  computeCostPareto,
  computeSloRanking,
  filterServingCurves,
  fmtInt,
  fmtNum,
  fmtUsd,
} from '@/lib/data-model';
import { useTheme } from '@/lib/theme';
import type { CapabilityDataset, CapabilityModel, ServingDataset } from '@/lib/types';

const LOG_TICKS = new Set([0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1]);

export function HeroOverview({
  cap,
  srv,
  onSelectModel,
}: {
  cap: CapabilityDataset;
  srv: ServingDataset;
  onSelectModel: (modelId: string) => void;
}) {
  const { isDark } = useTheme();
  const [stage, setStage] = useState<'pareto' | 'serving'>('pareto');

  const flagshipCurves = useMemo(() => filterServingCurves(srv.curves, { hardwareTier: 'flagship' }), [srv.curves]);
  const slo30 = useMemo(() => computeSloRanking(flagshipCurves, 30), [flagshipCurves]);

  const topCap = useMemo(() => cap.models.find((m) => m.rank === 1) ?? cap.models[0], [cap.models]);
  const topCost = slo30[0];
  const dsCap = useMemo(() => cap.models.find((m) => m.id === topCost?.modelId) ?? cap.models[1], [cap.models, topCost]);
  const cheapest = useMemo(() => cap.models.reduce((a, b) => (a.taskCost.index < b.taskCost.index ? a : b)), [cap.models]);
  const peakTps = useMemo(() => {
    let best = 0;
    for (const c of flagshipCurves) for (const p of c.points) best = Math.max(best, p.outputTpsPerGpu ?? 0);
    return best;
  }, [flagshipCurves]);

  const newDec2 = useMemo(
    () => slo30.filter((r) => r.measuredDate >= '2026-12-01'),
    [slo30],
  );
  const uniqueCount = useMemo(
    () => new Set([...cap.models.map((m) => m.id), ...srv.curves.map((c) => c.modelId)]).size,
    [cap.models, srv.curves],
  );

  const stageConfig = useMemo<ChartConfiguration>(() => {
    const t = getChartTheme(isDark);
    if (stage === 'pareto') {
      const frontier = computeCostPareto(cap.models, { includeTimeGate: true });
      const fIds = new Set(frontier.map((m) => m.id));
      return {
        type: 'scatter',
        data: {
          datasets: [
            {
              label: 'Pareto 前沿',
              data: frontier.map((m) => ({ x: m.taskCost.index, y: m.total })),
              showLine: true,
              borderColor: isDark ? '#10d9a3' : '#059669',
              borderWidth: 2.6,
              borderDash: [7, 4],
              tension: 0.25,
              pointRadius: 0,
            },
            {
              label: '模型',
              data: cap.models.map((m) => ({ x: m.taskCost.index, y: m.total, m })),
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              pointRadius: cap.models.map((m) => (fIds.has(m.id) ? 15 : 12)),
              pointHoverRadius: 19,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: CHART_ANIM,
          layout: { padding: { top: 24, right: 28, bottom: 8, left: 8 } },
          onClick: (_e, active, chart) => {
            if (!active.length) return;
            const pt = active[0];
            if (pt.datasetIndex !== 1) return;
            const m = (chart.data.datasets[1].data[pt.index] as { m?: CapabilityModel })?.m;
            if (m) onSelectModel(m.id);
          },
          onHover: (e, active) => {
            const el = e.native?.target as HTMLElement | null;
            if (el) el.style.cursor = active.some((a) => a.datasetIndex === 1) ? 'pointer' : 'default';
          },
          plugins: {
            legend: { display: false },
            tooltip: chartTooltip(isDark, {
              displayColors: false,
              callbacks: {
                title: ([it]) => (it.raw as { m?: CapabilityModel })?.m?.name ?? '',
                label: (it) => {
                  const m = (it.raw as { m?: CapabilityModel })?.m;
                  return m ? [`能力总分：${fmtNum(m.total, 2)}`, `每题成本：${fmtUsd(m.taskCost.index, 4)}`, '点击图标打开完整档案 ↗'] : '';
                },
              },
            }),
          },
          scales: {
            x: {
              type: 'logarithmic',
              min: 0.0075,
              max: 1.35,
              title: { display: true, text: '每题 API 成本（USD · 越靠左越便宜）', color: t.muted, font: { size: 11, weight: 'bold' } },
              grid: { display: false },
              border: { display: false },
              ticks: { color: t.tick, font: { size: 10.5 }, callback: (v) => (LOG_TICKS.has(Number(v)) ? `$${v}` : '') },
            },
            y: {
              min: 65,
              max: 82.5,
              title: { display: true, text: '综合能力总分', color: t.muted, font: { size: 11, weight: 'bold' } },
              grid: { color: t.grid, tickLength: 0 },
              border: { display: false, dash: [3, 4] },
              ticks: { color: t.tick, font: { size: 10.5 }, stepSize: 5, padding: 8 },
            },
          },
        },
        plugins: [
          sweetSpotZonePlugin('heroSweetSpot', isDark),
          frontierGlowPlugin('heroFrontierGlow', isDark, 0),
          crosshairPlugin('heroParetoCrosshair', isDark, (v) => `$${v < 0.1 ? v.toFixed(3) : v.toFixed(2)}`, (v) => v.toFixed(1)),
          scatterLogoPlugin('heroParetoIcons', isDark, (ds, dsIdx, idx) => {
            if (dsIdx !== 1) return null;
            const m = (ds.data[idx] as { m?: CapabilityModel })?.m;
            if (!m) return null;
            const isF = fIds.has(m.id);
            return {
              name: m.name,
              org: m.org,
              tag: isF ? fmtNum(m.total, 1) : undefined,
              frontier: isF,
              ring: isF ? '#10d9a3' : m.rankStatus === 'time_gate' ? '#f59e0b' : '#8b6eff',
            };
          }),
        ],
      };
    }

    const topCurves = slo30
      .slice(0, 6)
      .map((r) => flagshipCurves.find((c) => c.id === r.curveId))
      .filter((c): c is NonNullable<typeof c> => Boolean(c && c.points.length >= 2));

    let focusedIdx = -1;
    return {
      type: 'scatter',
      data: {
        datasets: topCurves.map((c, i) => {
          const col = MODEL_PALETTE[i % MODEL_PALETTE.length];
          return {
            label: c.model,
            data: [...c.points]
              .filter((p) => p.cacheHitRatio == null || p.cacheHitRatio >= 0.7)
              .sort((a, b) => a.p90Interactivity - b.p90Interactivity)
              .map((p) => ({ x: p.p90Interactivity, y: p.usdPerGpuHour })),
            showLine: true,
            borderColor: col,
            backgroundColor: col,
            borderWidth: 2.8,
            pointRadius: 4,
            pointHoverRadius: 7.5,
            tension: 0.32,
          };
        }),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: CHART_ANIM,
        layout: { padding: { top: 14, right: 16, bottom: 8, left: 6 } },
        onHover: (_e, active, chart) => {
          const next = active.length ? active[0].datasetIndex : -1;
          if (next === focusedIdx) return;
          focusedIdx = next;
          chart.data.datasets.forEach((ds, idx) => {
            const base = MODEL_PALETTE[idx % MODEL_PALETTE.length];
            const dim = focusedIdx >= 0 && idx !== focusedIdx;
            ds.borderColor = dim ? `${base}2e` : base;
            ds.backgroundColor = dim ? `${base}2e` : base;
            ds.borderWidth = idx === focusedIdx ? 4.2 : 2.8;
          });
          chart.update('none');
        },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 9, padding: 12, font: { size: 11 }, color: t.label } },
          tooltip: chartTooltip(isDark, {
            callbacks: { label: (it) => `${it.dataset.label}: $${fmtNum(it.parsed.y, 2)}/卡·时 @ ${fmtNum(it.parsed.x, 1)} tok/s` },
          }),
        },
        scales: {
          x: {
            type: 'logarithmic',
            min: 15,
            max: 900,
            title: { display: true, text: 'P90 交互速度（tok/s/用户 · 对数刻度）', color: t.muted, font: { size: 11, weight: 'bold' } },
            grid: { display: false },
            border: { display: false },
            ticks: { color: t.tick, font: { size: 10.5 }, callback: (v) => ([20, 30, 50, 100, 200, 500].includes(Number(v)) ? String(v) : '') },
          },
          y: {
            beginAtZero: true,
            title: { display: true, text: '卡时费（$/卡·时）', color: t.muted, font: { size: 11, weight: 'bold' } },
            grid: { color: t.grid, tickLength: 0 },
            border: { display: false, dash: [3, 4] },
            ticks: { color: t.tick, font: { size: 10.5 }, padding: 8, callback: (v) => `$${v}` },
          },
        },
      },
      plugins: [
        frontierGlowPlugin('heroSrvLeaderGlow', isDark, 0),
        crosshairPlugin('heroSrvCrosshair', isDark, (v) => `${Math.round(v)} t/s`, (v) => `$${v.toFixed(1)}`),
        curvePeakIconsPlugin('heroSrvPeakIcons', (idx) => {
          const c = topCurves[idx];
          return c ? { name: c.model, org: c.org, color: MODEL_PALETTE[idx % MODEL_PALETTE.length] } : null;
        }),
      ],
    };
  }, [cap.models, flagshipCurves, isDark, onSelectModel, slo30, stage]);

  return (
    <section id="overview" aria-labelledby="page-title" className="hero-grid-bg border-b border-border py-5">
      <div className="mx-auto w-[min(100%-32px,1480px)]">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[10.5px] font-extrabold tracking-[0.12em] text-primary uppercase">
              OPEN-WEIGHT BENCHMARK STUDIO · {uniqueCount} MODELS
            </p>
            <h1
              id="page-title"
              className="mt-1 bg-gradient-to-r from-foreground via-violet-600 to-emerald-600 bg-clip-text text-[clamp(24px,2.5vw,34px)] leading-tight font-extrabold tracking-tight text-transparent dark:from-white dark:via-violet-200 dark:to-emerald-300"
            >
              开放权重模型评测与自部署基准
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="hidden text-xs text-muted-foreground sm:inline">点击任意模型图标或卡片打开完整档案</span>
            <Button
              asChild
              size="sm"
              className="h-8 bg-gradient-to-r from-violet-600 to-emerald-500 px-3.5 text-xs font-extrabold text-white shadow-sm hover:opacity-95"
            >
              <a href="#serving">
                自部署遥测
                <ArrowUpRight className="size-3.5" />
              </a>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-8 bg-card/85 text-xs font-bold">
              <a href="#pelican">
                <Film className="size-3.5 text-violet-500" />
                鹈鹕影院
              </a>
            </Button>
          </div>
        </div>

        {/* Asymmetric 12-Col Bento Hero */}
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          {/* Left 7 cols, 2 rows: Giant Interactive Galaxy Stage */}
          <Card className="flex flex-col gap-2 bg-card/95 p-4 shadow-sm lg:col-span-7 lg:row-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'size-2.5 rounded-full',
                    stage === 'pareto' ? 'bg-emerald-500 shadow-[0_0_10px_#10d9a3]' : 'bg-sky-500 shadow-[0_0_10px_#38bdf8]',
                  )}
                />
                <h2 className="text-[15px] font-extrabold text-foreground">
                  {stage === 'pareto' ? '能力 × 成本 · 厂商星图' : '旗舰节点 · 卡时费前沿 Top 6'}
                </h2>
              </div>
              <SegmentedToggle
                value={stage}
                onValueChange={setStage}
                ariaLabel="切换全景主图"
                options={[
                  { value: 'pareto', label: 'Pareto 性价比星图' },
                  { value: 'serving', label: '旗舰卡时费 Top 6' },
                ]}
              />
            </div>
            <p className="text-[11.5px] text-muted-foreground">
              {stage === 'pareto'
                ? '翡翠虚线为 Pareto 最优前沿 · 点击任意厂商徽标打开该模型完整档案'
                : '悬停单条曲线自动压暗其余线 · 越靠右上代表高速交互下卡时产出越高'}
            </p>
            <ChartCanvas config={stageConfig} className="min-h-[380px] flex-1 lg:min-h-[455px]" ariaLabel="全景核心交互图" />
          </Card>

          {/* Right 5 cols, Row 1: Featured Dual-Crown Champion + Mini Duo */}
          <div className="flex flex-col gap-3 lg:col-span-5">
            <Card
              onClick={() => topCost && onSelectModel(topCost.modelId)}
              className="group relative cursor-pointer gap-2.5 overflow-hidden border-emerald-500/35 bg-gradient-to-br from-emerald-500/12 via-card to-sky-500/8 p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-500/60"
            >
              <span className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-emerald-400 to-sky-400" />
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  <Zap className="size-3.5" />
                  自部署产出王 · 排名池最佳能效
                </span>
                <ToneBadge tone="emerald">SLO 30 #1</ToneBadge>
              </div>
              <div className="flex items-center gap-3">
                <ModelIcon name={topCost.model} org={topCost.org} size="lg" />
                <div className="min-w-0 flex-1">
                  <h2 className="truncate text-lg font-extrabold tracking-tight text-foreground">{topCost.model}</h2>
                  <p className="text-[11.5px] text-muted-foreground">{topCost.org} · 旗舰级 8 卡节点 · C{topCost.point.concurrency}</p>
                </div>
                <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-emerald-500" />
              </div>
              <div className="grid grid-cols-3 gap-2 pt-0.5">
                <div className="rounded-lg border border-border/70 bg-background/65 px-2.5 py-2">
                  <div className="text-[10px] font-semibold text-muted-foreground">卡时产出</div>
                  <div className="text-lg font-black tabular-nums text-emerald-600 dark:text-emerald-300">
                    {fmtUsd(topCost.point.usdPerGpuHour, 2)}
                  </div>
                </div>
                <div className="rounded-lg border border-border/70 bg-background/65 px-2.5 py-2">
                  <div className="text-[10px] font-semibold text-muted-foreground">能力 #2 / 单题</div>
                  <div className="text-base font-extrabold tabular-nums text-foreground">
                    {fmtNum(dsCap?.total, 1)} <small className="text-[10.5px] font-semibold text-muted-foreground">{fmtUsd(dsCap?.taskCost.index, 3)}</small>
                  </div>
                </div>
                <div className="rounded-lg border border-border/70 bg-background/65 px-2.5 py-2">
                  <div className="text-[10px] font-semibold text-muted-foreground">单卡输出峰值</div>
                  <div className="text-base font-extrabold tabular-nums text-sky-600 dark:text-sky-300">
                    {fmtInt(peakTps)} <small className="text-[10px] font-semibold text-muted-foreground">t/s</small>
                  </div>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-3">
              <Card
                onClick={() => onSelectModel(topCap.id)}
                className="group relative cursor-pointer gap-2 overflow-hidden bg-card/95 p-3.5 transition hover:-translate-y-0.5 hover:border-violet-500/50"
              >
                <span className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-violet-500 to-fuchsia-400" />
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-violet-700 dark:text-violet-300">
                    <Trophy className="size-3" />能力榜首
                  </span>
                  <ToneBadge tone="indigo">#1</ToneBadge>
                </div>
                <div className="flex items-center gap-2">
                  <ModelIcon name={topCap.name} org={topCap.org} size="md" />
                  <strong className="truncate text-sm font-extrabold text-foreground">{topCap.name}</strong>
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-2xl font-black tabular-nums text-foreground">{fmtNum(topCap.total, 2)}</span>
                  <span className="text-[10.5px] font-semibold text-muted-foreground">代码 {fmtNum(topCap.scores.code, 1)}</span>
                </div>
              </Card>

              <Card
                onClick={() => onSelectModel(cheapest.id)}
                className="group relative cursor-pointer gap-2 overflow-hidden bg-card/95 p-3.5 transition hover:-translate-y-0.5 hover:border-amber-500/50"
              >
                <span className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-amber-500 to-orange-400" />
                <div className="flex items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-700 dark:text-amber-300">
                    <Gem className="size-3" />极致低价
                  </span>
                  <ToneBadge tone="amber">参照</ToneBadge>
                </div>
                <div className="flex items-center gap-2">
                  <ModelIcon name={cheapest.name} org={cheapest.org} size="md" />
                  <strong className="truncate text-sm font-extrabold text-foreground">{cheapest.name}</strong>
                </div>
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-2xl font-black tabular-nums text-amber-600 dark:text-amber-300">{fmtUsd(cheapest.taskCost.index, 4)}</span>
                  <span className="text-[10.5px] font-semibold text-muted-foreground">{fmtNum(cheapest.total, 1)} 分</span>
                </div>
              </Card>
            </div>
          </div>

          {/* Right 5 cols, Row 2: 12-02 New Radar + Live Pelican Mini Portal */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
            <Card className="gap-2 bg-card/95 p-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11.5px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  <Sparkles className="size-3.5" />12-02 新测实测
                </span>
                <a href="#serving" className="text-[11px] font-bold text-primary hover:underline">SLO 30 ↗</a>
              </div>
              <div className="flex flex-1 flex-col justify-between gap-1.5">
                {newDec2.map((r) => (
                  <button
                    key={r.curveId}
                    type="button"
                    onClick={() => onSelectModel(r.modelId)}
                    className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/45 px-2.5 py-1.5 text-left transition hover:border-emerald-500/50 hover:bg-emerald-500/8"
                  >
                    <ModelIcon name={r.model} org={r.org} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-xs font-bold text-foreground">{r.model}</span>
                    <span className="shrink-0 font-mono text-xs font-extrabold tabular-nums text-emerald-600 dark:text-emerald-300">
                      {fmtUsd(r.point.usdPerGpuHour, 2)}
                    </span>
                  </button>
                ))}
              </div>
            </Card>

            <a
              href="#pelican"
              className="group relative flex min-h-[168px] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs transition hover:-translate-y-0.5 hover:border-primary/60"
            >
              <video
                src="/pelican/kimi-k31-pro.mp4"
                poster="/pelican/kimi-k31-pro.webp"
                autoPlay
                loop
                muted
                playsInline
                className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
              <div className="relative mt-auto bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-transparent p-3 pt-8 text-white">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold">鹈鹕骑自行车 · 同步影院</div>
                    <div className="text-[10.5px] text-slate-300">13 模型硬解 MP4 同屏播放</div>
                  </div>
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/15 backdrop-blur-xs">
                    <ArrowDownRight className="size-4" />
                  </span>
                </div>
              </div>
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
