import { useEffect, useMemo, useRef, useState } from 'react';
import type { Chart, ChartConfiguration } from 'chart.js';
import { ArrowDownRight, ArrowUpRight, Gem, Sparkles, Trophy, Zap } from 'lucide-react';
import { cn } from 'cn';
import { ChartCanvas } from '@/components/ChartCanvas';
import { CurveLegend, type CurveLegendItem } from '@/components/CurveLegend';
import { ModelIcon, ToneBadge } from '@/components/ModelIdentity';
import { SegmentedToggle } from '@/components/SegmentedToggle';
import { Card } from '@/components/ui/card';
import {
  CHART_ANIM,
  chartTooltip,
  crosshairPlugin,
  curvePeakIconsPlugin,
  frontierGlowPlugin,
  getChartTheme,
  highlightCurveDataset,
  scatterLogoPlugin,
  sweetSpotZonePlugin,
} from '@/lib/chart-kit';
import {
  MODEL_PALETTE,
  computeCostPareto,
  computeSloRanking,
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
  const [hiddenSrvIds, setHiddenSrvIds] = useState<Set<string>>(() => new Set());
  const stageChartRef = useRef<Chart | null>(null);

  const slo30 = useMemo(() => computeSloRanking(srv.curves, 30), [srv.curves]);
  const topCurves = useMemo(
    () =>
      slo30
        .slice(0, 6)
        .map((r) => srv.curves.find((c) => c.id === r.curveId))
        .filter((c): c is NonNullable<typeof c> => Boolean(c && c.points.length >= 2)),
    [slo30, srv.curves],
  );
  const topLegendItems = useMemo<CurveLegendItem[]>(
    () => topCurves.map((c, i) => ({ id: c.id, model: c.model, org: c.org, color: MODEL_PALETTE[i % MODEL_PALETTE.length] })),
    [topCurves],
  );
  const topColors = useMemo(() => topLegendItems.map((it) => it.color), [topLegendItems]);

  useEffect(() => {
    setHiddenSrvIds(new Set());
  }, [stage]);

  const toggleTopCurve = (id: string, idx: number) => {
    setHiddenSrvIds((prev) => {
      const next = new Set(prev);
      const willHide = !next.has(id);
      if (willHide) next.add(id);
      else next.delete(id);
      stageChartRef.current?.setDatasetVisibility(idx, !willHide);
      stageChartRef.current?.update('none');
      return next;
    });
  };

  const topCap = useMemo(() => cap.models.find((m) => m.rank === 1) ?? cap.models[0], [cap.models]);
  const topCost = slo30[0];
  const cheapest = useMemo(() => cap.models.reduce((a, b) => (a.taskCost.index < b.taskCost.index ? a : b)), [cap.models]);
  const peakTps = useMemo(() => {
    let best = 0;
    for (const c of srv.curves) for (const p of c.points) best = Math.max(best, p.outputTpsPerGpu ?? 0);
    return best;
  }, [srv.curves]);

  const newDec2 = useMemo(() => slo30.filter((r) => r.measuredDate >= '2026-12-01'), [slo30]);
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
            if (!active.length || active[0].datasetIndex !== 1) return;
            const m = (chart.data.datasets[1].data[active[0].index] as { m?: CapabilityModel })?.m;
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
                  return m ? `综合 ${fmtNum(m.total, 1)} 分 · 每题 ${fmtUsd(m.taskCost.index, 4)}` : '';
                },
              },
            }),
          },
          scales: {
            x: {
              type: 'logarithmic',
              min: 0.0075,
              max: 1.35,
              title: { display: true, text: '每题花费（越靠左越便宜）', color: t.muted, font: { size: 11, weight: 'bold' } },
              grid: { display: false },
              border: { display: false },
              ticks: { color: t.tick, font: { size: 10.5 }, callback: (v) => (LOG_TICKS.has(Number(v)) ? `$${v}` : '') },
            },
            y: {
              min: 65,
              max: 82.5,
              title: { display: true, text: '综合能力分（越高越强）', color: t.muted, font: { size: 11, weight: 'bold' } },
              grid: { color: t.grid, tickLength: 0 },
              border: { display: false, dash: [3, 4] },
              ticks: { color: t.tick, font: { size: 10.5 }, stepSize: 5, padding: 8 },
            },
          },
        },
        plugins: [
          sweetSpotZonePlugin('heroSweetSpot', isDark, '又强又便宜'),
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

    let focusedIdx = -1;
    return {
      type: 'scatter',
      data: {
        datasets: topCurves.map((c, i) => {
          const col = topColors[i];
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
          highlightCurveDataset(chart, topColors, focusedIdx, 2.8);
        },
        plugins: {
          legend: { display: false },
          tooltip: chartTooltip(isDark, {
            callbacks: { label: (it) => `${it.dataset.label}: $${fmtNum(it.parsed.y, 2)}/卡·时 @ ${fmtNum(it.parsed.x, 1)} tok/s` },
          }),
        },
        scales: {
          x: {
            type: 'logarithmic',
            min: 15,
            max: 900,
            title: { display: true, text: '单用户速度（tok/s，越右越快）', color: t.muted, font: { size: 11, weight: 'bold' } },
            grid: { display: false },
            border: { display: false },
            ticks: { color: t.tick, font: { size: 10.5 }, callback: (v) => ([20, 30, 50, 100, 200, 500].includes(Number(v)) ? String(v) : '') },
          },
          y: {
            beginAtZero: true,
            title: { display: true, text: '单卡每小时产值（$/卡·时，越高越能赚）', color: t.muted, font: { size: 11, weight: 'bold' } },
            grid: { color: t.grid, tickLength: 0 },
            border: { display: false, dash: [3, 4] },
            ticks: { color: t.tick, font: { size: 10.5 }, padding: 8, callback: (v) => `$${v}` },
          },
        },
      },
      plugins: [
        frontierGlowPlugin('heroSrvLeaderGlow', isDark, 0),
        crosshairPlugin('heroSrvCrosshair', isDark, (v) => `${Math.round(v)} t/s`, (v) => `$${v.toFixed(1)}`),
        curvePeakIconsPlugin('heroSrvPeakIcons', isDark, (idx) => {
          const c = topCurves[idx];
          return c ? { name: c.model, org: c.org, color: MODEL_PALETTE[idx % MODEL_PALETTE.length] } : null;
        }),
      ],
    };
  }, [cap.models, isDark, onSelectModel, stage, topColors, topCurves]);

  return (
    <section id="overview" aria-labelledby="page-title" className="scroll-mt-[84px] pt-5 pb-6">
      <div className="mx-auto w-[min(100%-32px,1480px)]">
        <div className="mb-3.5 flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1
              id="page-title"
              className="bg-gradient-to-r from-foreground via-violet-600 to-emerald-600 bg-clip-text text-[clamp(24px,2.3vw,30px)] leading-tight font-black tracking-tight text-transparent dark:from-white dark:via-violet-200 dark:to-emerald-300"
            >
              开源模型横评
            </h1>
            <p className="text-xs font-medium text-muted-foreground">
              {uniqueCount} 款模型实测 · 谁更强、谁最能赚、谁更省钱
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          {/* Left 7 Cols: Interactive Star Map */}
          <Card className="flex flex-col gap-2 bg-card/95 p-4 shadow-sm lg:col-span-7 lg:row-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'size-2 rounded-full',
                    stage === 'pareto' ? 'bg-emerald-500 shadow-[0_0_8px_#10d9a3]' : 'bg-sky-500 shadow-[0_0_8px_#38bdf8]',
                  )}
                />
                <h2 className="text-[15px] font-extrabold text-foreground">
                  {stage === 'pareto' ? '性价比全景' : '单卡产值 Top 6'}
                </h2>
              </div>
              <SegmentedToggle
                value={stage}
                onValueChange={setStage}
                ariaLabel="切换主图"
                options={[
                  { value: 'pareto', label: '性价比' },
                  { value: 'serving', label: '单卡产值' },
                ]}
              />
            </div>
            <ChartCanvas
              config={stageConfig}
              chartRef={stageChartRef}
              className={cn('flex-1', stage === 'serving' ? 'min-h-[340px] lg:min-h-[385px]' : 'min-h-[380px] lg:min-h-[430px]')}
              ariaLabel="全景核心交互图"
            />
            {stage === 'serving' ? (
              <CurveLegend
                items={topLegendItems}
                hiddenIds={hiddenSrvIds}
                onToggle={toggleTopCurve}
                onHover={(idx) => highlightCurveDataset(stageChartRef.current, topColors, idx, 2.8)}
              />
            ) : null}
          </Card>

          {/* Right 5 Cols, Row 1: Clean Single-Metric Champion Spotlight */}
          <div className="flex flex-col gap-3 lg:col-span-5">
            <Card
              onClick={() => topCost && onSelectModel(topCost.modelId)}
              className="group relative cursor-pointer gap-3 overflow-hidden border-emerald-500/35 bg-gradient-to-br from-emerald-500/12 via-card to-sky-500/8 p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-500/60"
            >
              <span className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-emerald-400 to-sky-400" />
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  <Zap className="size-3.5" />单卡最能赚
                </span>
                <ArrowUpRight className="size-4 text-muted-foreground transition group-hover:text-emerald-500" />
              </div>
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <ModelIcon name={topCost.model} org={topCost.org} size="lg" />
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-extrabold text-foreground">{topCost.model}</h2>
                    <p className="text-xs text-muted-foreground">综合 #2 · 峰值 {fmtInt(peakTps)} tok/s</p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-3xl leading-none font-black tracking-tight tabular-nums text-emerald-600 dark:text-emerald-300">
                    {fmtUsd(topCost.point.usdPerGpuHour, 2)}
                  </div>
                  <div className="mt-0.5 text-[10.5px] font-semibold text-muted-foreground">/ 卡·时</div>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-3">
              <Card
                onClick={() => onSelectModel(topCap.id)}
                className="relative cursor-pointer gap-2 overflow-hidden bg-card/95 p-3.5 transition hover:-translate-y-0.5 hover:border-violet-500/50"
              >
                <span className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-violet-500 to-fuchsia-400" />
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-violet-700 dark:text-violet-300">
                    <Trophy className="size-3" />综合最强
                  </span>
                  <ToneBadge tone="indigo">#1</ToneBadge>
                </div>
                <div className="flex items-center gap-2">
                  <ModelIcon name={topCap.name} org={topCap.org} size="md" />
                  <strong className="truncate text-sm font-extrabold text-foreground">{topCap.name}</strong>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-black tabular-nums text-foreground">{fmtNum(topCap.total, 1)}</span>
                  <span className="text-[11px] font-semibold text-muted-foreground">分</span>
                </div>
              </Card>

              <Card
                onClick={() => onSelectModel(cheapest.id)}
                className="relative cursor-pointer gap-2 overflow-hidden bg-card/95 p-3.5 transition hover:-translate-y-0.5 hover:border-amber-500/50"
              >
                <span className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-amber-500 to-orange-400" />
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-700 dark:text-amber-300">
                    <Gem className="size-3" />单题最省
                  </span>
                  <ToneBadge tone="amber">参照</ToneBadge>
                </div>
                <div className="flex items-center gap-2">
                  <ModelIcon name={cheapest.name} org={cheapest.org} size="md" />
                  <strong className="truncate text-sm font-extrabold text-foreground">{cheapest.name}</strong>
                </div>
                <div className="flex items-baseline gap-1">
                  <span className="text-2xl font-black tabular-nums text-amber-600 dark:text-amber-300">
                    {fmtUsd(cheapest.taskCost.index, 4)}
                  </span>
                  <span className="text-[11px] font-semibold text-muted-foreground">/ 题</span>
                </div>
              </Card>
            </div>
          </div>

          {/* Right 5 Cols, Row 2: New arrivals + Mini Live Pelican */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:col-span-5">
            <Card className="gap-2 bg-card/95 p-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-[11.5px] font-extrabold text-emerald-700 dark:text-emerald-300">
                  <Sparkles className="size-3.5" />最新入榜
                </span>
                <a href="#serving" className="text-[11px] font-bold text-primary hover:underline">看全部 ↗</a>
              </div>
              <div className="flex flex-1 flex-col justify-between gap-1.5">
                {newDec2.map((r) => (
                  <button
                    key={r.curveId}
                    type="button"
                    onClick={() => onSelectModel(r.modelId)}
                    className="flex items-center gap-2 rounded-lg border border-border/70 bg-muted/45 px-2.5 py-1.5 text-left transition hover:border-emerald-500/50"
                  >
                    <ModelIcon name={r.model} org={r.org} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-xs font-bold text-foreground">{r.model}</span>
                    <span className="shrink-0 font-mono text-xs font-extrabold tabular-nums text-emerald-600 dark:text-emerald-300">
                      {fmtUsd(r.point.usdPerGpuHour, 1)}<span className="text-[9.5px] font-semibold opacity-75">/时</span>
                    </span>
                  </button>
                ))}
              </div>
            </Card>

            <a
              href="#pelican"
              className="group relative flex min-h-[156px] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs transition hover:-translate-y-0.5 hover:border-primary/60"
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
              <div className="relative mt-auto bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent p-3 pt-7 text-white">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold">画鹈鹕骑车</div>
                    <div className="text-[10.5px] text-slate-300">13 款同屏对比</div>
                  </div>
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-white/15 backdrop-blur-xs">
                    <ArrowDownRight className="size-3.5" />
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
