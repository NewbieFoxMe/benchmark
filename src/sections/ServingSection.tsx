import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from 'cn';
import { ChartCanvas } from '@/components/ChartCanvas';
import { ModelIcon, ToneBadge } from '@/components/ModelIdentity';
import { SectionHeader } from '@/components/SectionHeader';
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
} from '@/lib/chart-kit';
import {
  MODEL_PALETTE,
  computeSloRanking,
  filterServingCurves,
  fmtNum,
  fmtPct,
  fmtUsd,
} from '@/lib/data-model';
import { useTheme } from '@/lib/theme';
import type { ServingCurve, ServingDataset, ServingPoint } from '@/lib/types';

const X_LOG_TICKS = new Set([20, 30, 50, 75, 100, 150, 200, 300, 500, 800]);

export function ServingSection({
  dataset,
  onSelectModel,
}: {
  dataset: ServingDataset;
  onSelectModel: (modelId: string) => void;
}) {
  const { isDark } = useTheme();
  const [slo, setSlo] = useState(30);
  const [hardwareTier, setHardwareTier] = useState('flagship');
  const [showAllCurves, setShowAllCurves] = useState(false);
  const [showAllTiles, setShowAllTiles] = useState(false);

  const tiersById = useMemo(() => new Map(dataset.hardwareTiers.map((t) => [t.id, t])), [dataset.hardwareTiers]);
  const modelColorIndex = useMemo(() => {
    const map = new Map<string, number>();
    [...new Set(dataset.curves.map((c) => c.model))].sort().forEach((name, idx) => map.set(name, idx));
    return map;
  }, [dataset.curves]);
  const colorOf = (model: string) => MODEL_PALETTE[(modelColorIndex.get(model) ?? 0) % MODEL_PALETTE.length];

  const curves = useMemo(
    () => filterServingCurves(dataset.curves, { hardwareTier }),
    [dataset.curves, hardwareTier],
  );
  const ranking = useMemo(() => computeSloRanking(curves, slo), [curves, slo]);
  const visibleRanking = showAllTiles ? ranking : ranking.slice(0, 8);

  const curveConfig = useMemo<ChartConfiguration>(() => {
    const t = getChartTheme(isDark);
    const rankOrder = new Map(ranking.map((r, i) => [r.curveId, i]));
    const ordered = [...curves].sort(
      (a, b) =>
        (rankOrder.get(a.id) ?? 999) - (rankOrder.get(b.id) ?? 999)
        || Math.max(...b.points.map((p) => p.usdPerGpuHour)) - Math.max(...a.points.map((p) => p.usdPerGpuHour)),
    );

    let shown: ServingCurve[];
    if (showAllCurves) {
      shown = ordered;
    } else {
      shown = ordered.slice(0, 8);
      const ids = new Set(shown.map((c) => c.id));
      for (const c of ordered) {
        if (c.measuredDate >= '2026-12-01' && !ids.has(c.id)) shown.push(c);
      }
    }

    const baseColors = shown.map((c) => colorOf(c.model));
    let focusedIdx = -1;

    return {
      type: 'scatter',
      data: {
        datasets: shown.map((c, idx) => {
          const col = baseColors[idx];
          const tierTag = hardwareTier === 'all' ? ` · ${tiersById.get(c.hardwareTier)?.shortLabel ?? ''}` : '';
          const pts = [...c.points]
            .filter((p) => p.cacheHitRatio == null || p.cacheHitRatio >= 0.7)
            .sort((a, b) => a.p90Interactivity - b.p90Interactivity)
            .map((p) => ({ x: p.p90Interactivity, y: p.usdPerGpuHour, point: p, curve: c }));
          return {
            label: `${c.model}${tierTag}`,
            data: pts,
            showLine: pts.length > 1,
            borderColor: col,
            backgroundColor: col,
            borderWidth: 2.6,
            pointRadius: 3.8,
            pointHoverRadius: 7.5,
            tension: 0.3,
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
          chart.data.datasets.forEach((ds, i) => {
            const dim = focusedIdx >= 0 && i !== focusedIdx;
            ds.borderColor = dim ? `${baseColors[i]}2b` : baseColors[i];
            ds.backgroundColor = dim ? `${baseColors[i]}2b` : baseColors[i];
            ds.borderWidth = i === focusedIdx ? 4.2 : 2.6;
          });
          chart.update('none');
        },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 10, padding: 12, font: { size: 11 }, color: t.label } },
          tooltip: chartTooltip(isDark, {
            callbacks: {
              title: ([it]) => (it.raw as { curve?: ServingCurve })?.curve?.model ?? '',
              label: (it) => {
                const p = (it.raw as { point?: ServingPoint })?.point;
                if (!p) return '';
                return [
                  `卡时费 ${fmtUsd(p.usdPerGpuHour, 2)}/卡·时 · P90 交互 ${fmtNum(p.p90Interactivity, 1)} tok/s`,
                  `单卡输出 ${fmtNum(p.outputTpsPerGpu, 0)} tok/s · TTFT ${fmtNum(p.ttftP90, 2)}s · 缓存 ${fmtPct(p.cacheHitRatio, 0)}`,
                ];
              },
            },
          }),
        },
        scales: {
          x: {
            type: 'logarithmic',
            min: 14,
            max: 1000,
            title: { display: true, text: 'P90 交互速度（tok/s/用户）', color: t.muted, font: { size: 11, weight: 'bold' } },
            grid: { display: false },
            border: { display: false },
            ticks: { color: t.tick, font: { size: 10.5 }, callback: (v) => (X_LOG_TICKS.has(Number(v)) ? String(v) : '') },
          },
          y: {
            beginAtZero: true,
            title: { display: true, text: '卡时费（$/卡·时）', color: t.muted, font: { size: 11, weight: 'bold' } },
            grid: { color: t.grid, tickLength: 0 },
            border: { display: false, dash: [3, 4] },
            ticks: { color: t.tick, font: { size: 11 }, padding: 8, callback: (v) => `$${v}` },
          },
        },
      },
      plugins: [
        {
          id: 'sloThresholdLine',
          beforeDatasetsDraw(chart) {
            const x = chart.scales.x.getPixelForValue(slo);
            const { left, right, top, bottom } = chart.chartArea;
            if (x < left || x > right) return;
            const ctx = chart.ctx;
            ctx.save();
            ctx.fillStyle = t.sloDim;
            ctx.fillRect(left, top, Math.max(0, x - left), bottom - top);
            ctx.strokeStyle = isDark ? 'rgba(167, 139, 250, 0.8)' : 'rgba(109, 74, 255, 0.7)';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(x, top);
            ctx.lineTo(x, bottom);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.roundRect(x + 6, top + 6, 62, 20, 99);
            ctx.fillStyle = isDark ? 'rgba(139, 110, 255, 0.28)' : 'rgba(109, 74, 255, 0.14)';
            ctx.fill();
            ctx.fillStyle = isDark ? '#e9ddff' : '#5b21b6';
            ctx.font = '800 10.5px ui-monospace, monospace';
            ctx.textBaseline = 'middle';
            ctx.fillText(`SLO ≥ ${slo}`, x + 13, top + 16);
            ctx.restore();
          },
        },
        frontierGlowPlugin('srvLeaderGlow', isDark, 0),
        crosshairPlugin('srvCrosshair', isDark, (v) => `${Math.round(v)} t/s`, (v) => `$${v.toFixed(1)}`),
        curvePeakIconsPlugin('srvPeakIcons', (idx) => {
          const c = shown[idx];
          return c ? { name: c.model, org: c.org, color: baseColors[idx] } : null;
        }),
      ],
    };
  }, [curves, hardwareTier, isDark, ranking, showAllCurves, slo, tiersById]);

  return (
    <section id="serving" aria-labelledby="serving-title" className="mb-14 scroll-mt-[72px]">
      <SectionHeader
        index="02 / SELF-HOSTED TELEMETRY"
        title="自部署吞吐与卡时费实测"
        titleId="serving-title"
        description="按 P90 交互速度 SLO 门槛动态筛选实测曲线与达标排行，点击卡片查看单卡吞吐、延迟与完整并发详情。"
      />

      <Card className="gap-0 overflow-hidden bg-card/95 py-0 shadow-sm">
        {/* Single Minimal Control Strip: ONLY SLO + Tier */}
        <div className="flex flex-wrap items-center gap-3 border-b border-border bg-muted/40 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold whitespace-nowrap text-primary">SLO ≥</span>
            <SegmentedToggle
              value={String(slo)}
              onValueChange={(v) => setSlo(Number(v))}
              ariaLabel="选择 P90 交互速度 SLO"
              options={dataset.sloLevels.map((lv) => ({ value: String(lv), label: String(lv) }))}
            />
            <span className="text-[11px] text-muted-foreground">tok/s</span>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <SegmentedToggle
              value={hardwareTier}
              onValueChange={setHardwareTier}
              ariaLabel="算力档位"
              options={[
                { value: 'flagship', label: '旗舰节点' },
                { value: 'all', label: '全部档位' },
              ]}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowAllCurves((v) => !v)}
              className="h-8 rounded-full bg-background/80 px-3 text-[11px] font-bold"
            >
              {showAllCurves ? '仅看精选' : `全部 ${curves.length} 条`}
            </Button>
          </div>
        </div>

        <div className="p-4 pb-3">
          <ChartCanvas config={curveConfig} className="h-[385px]" ariaLabel="自部署卡时费与交互速度曲线" />
        </div>

        {/* Clean Single-Headline Score Cards (Top 8 by default, expand on demand) */}
        <div className="border-t border-border/70 p-4">
          {ranking.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">当前 SLO 下无达标模型，请调低门槛。</p>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {visibleRanking.map((r, idx) => {
                  const p = r.point;
                  const isNew = r.measuredDate >= '2026-12-01';
                  return (
                    <button
                      key={r.curveId}
                      type="button"
                      onClick={() => onSelectModel(r.modelId)}
                      className="group relative flex items-center gap-3 overflow-hidden rounded-xl border border-border bg-background/60 px-3.5 py-3 text-left transition hover:-translate-y-0.5 hover:border-primary/55 hover:bg-card hover:shadow-xs"
                    >
                      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: colorOf(r.model) }} />
                      <span
                        className={cn(
                          'grid size-6 shrink-0 place-items-center rounded-md text-[11px] font-black tabular-nums',
                          idx === 0 && 'bg-amber-400 text-slate-950',
                          idx === 1 && 'bg-slate-300 text-slate-950',
                          idx === 2 && 'bg-orange-500 text-white',
                          idx > 2 && 'bg-muted text-muted-foreground',
                        )}
                      >
                        {idx + 1}
                      </span>
                      <ModelIcon name={r.model} org={r.org} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-extrabold text-foreground">{r.model}</span>
                          {isNew ? <ToneBadge tone="emerald" className="px-1.5 py-0 text-[9.5px]">新测</ToneBadge> : null}
                        </div>
                        <div className="text-[10.5px] text-muted-foreground">P90 {Math.round(p.p90Interactivity)} t/s</div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="text-base font-black tabular-nums text-foreground">{fmtUsd(p.usdPerGpuHour, 2)}</div>
                        <div className="text-[9.5px] text-muted-foreground">/卡·时</div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {ranking.length > 8 ? (
                <div className="mt-3 flex justify-center">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowAllTiles((v) => !v)}
                    className="h-7 gap-1 text-xs font-semibold text-muted-foreground hover:text-primary"
                  >
                    {showAllTiles ? (
                      <>收起其余模型<ChevronUp className="size-3.5" /></>
                    ) : (
                      <>展开全部 {ranking.length} 个达标模型<ChevronDown className="size-3.5" /></>
                    )}
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </Card>
    </section>
  );
}
