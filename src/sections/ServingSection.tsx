import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { LayoutGrid, Table2 } from 'lucide-react';
import { cn } from 'cn';
import { ChartCanvas } from '@/components/ChartCanvas';
import { FilterSelect } from '@/components/FilterSelect';
import { ModelIcon, ModelIdentity, ToneBadge } from '@/components/ModelIdentity';
import { SearchInput } from '@/components/SearchInput';
import { SectionHeader } from '@/components/SectionHeader';
import { SegmentedToggle } from '@/components/SegmentedToggle';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
  SERVING_Y_METRICS,
  computeSloRanking,
  filterServingCurves,
  fmtCompact,
  fmtInt,
  fmtNum,
  fmtPct,
  fmtUsd,
} from '@/lib/data-model';
import { useTheme } from '@/lib/theme';
import type { ServingCurve, ServingDataset, ServingPoint, ServingYMetric } from '@/lib/types';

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
  const [specGroup, setSpecGroup] = useState('all');
  const [yMetric, setYMetric] = useState<ServingYMetric>('usdPerGpuHour');
  const [xScale, setXScale] = useState<'logarithmic' | 'linear'>('logarithmic');
  const [curveLimit, setCurveLimit] = useState('top8');
  const [viewMode, setViewMode] = useState<'tiles' | 'table'>('tiles');
  const [query, setQuery] = useState('');

  const tiersById = useMemo(() => new Map(dataset.hardwareTiers.map((t) => [t.id, t])), [dataset.hardwareTiers]);
  const modelColorIndex = useMemo(() => {
    const map = new Map<string, number>();
    [...new Set(dataset.curves.map((c) => c.model))].sort().forEach((name, idx) => map.set(name, idx));
    return map;
  }, [dataset.curves]);
  const colorOf = (model: string) => MODEL_PALETTE[(modelColorIndex.get(model) ?? 0) % MODEL_PALETTE.length];

  const curves = useMemo(
    () => filterServingCurves(dataset.curves, { hardwareTier, specGroup, query }),
    [dataset.curves, hardwareTier, specGroup, query],
  );
  const ranking = useMemo(() => computeSloRanking(curves, slo), [curves, slo]);

  const curveConfig = useMemo<ChartConfiguration>(() => {
    const t = getChartTheme(isDark);
    const yMeta = SERVING_Y_METRICS[yMetric];
    const rankOrder = new Map(ranking.map((r, i) => [r.curveId, i]));
    const ordered = [...curves].sort(
      (a, b) =>
        (rankOrder.get(a.id) ?? 999) - (rankOrder.get(b.id) ?? 999)
        || Math.max(...b.points.map((p) => p.usdPerGpuHour)) - Math.max(...a.points.map((p) => p.usdPerGpuHour)),
    );

    let shown: ServingCurve[];
    if (curveLimit === 'all') {
      shown = ordered;
    } else {
      shown = ordered.slice(0, 8);
      const ids = new Set(shown.map((c) => c.id));
      for (const c of ordered) {
        if (c.measuredDate >= '2026-12-01' && !ids.has(c.id)) shown.push(c);
      }
    }

    const baseColors = shown.map((c) => colorOf(c.model));
    const isLog = xScale === 'logarithmic';
    let focusedIdx = -1;

    return {
      type: 'scatter',
      data: {
        datasets: shown.map((c, idx) => {
          const col = baseColors[idx];
          const tierTag = hardwareTier === 'all' ? ` · ${tiersById.get(c.hardwareTier)?.shortLabel ?? ''}` : '';
          const pts = [...c.points]
            .filter((p) => p[yMetric] != null && (p.cacheHitRatio == null || p.cacheHitRatio >= 0.7 || yMetric === 'ttftP90'))
            .sort((a, b) => a.p90Interactivity - b.p90Interactivity)
            .map((p) => ({ x: p.p90Interactivity, y: p[yMetric], point: p, curve: c }));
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
                const raw = it.raw as { point?: ServingPoint };
                const p = raw?.point;
                if (!p) return '';
                return [
                  `并发 C${p.concurrency} (${p.shape})`,
                  `卡时费：${fmtUsd(p.usdPerGpuHour, 2)}/卡·时`,
                  `P90 交互：${fmtNum(p.p90Interactivity, 1)} tok/s/用户 · 单卡输出：${fmtNum(p.outputTpsPerGpu, 1)} tok/s`,
                  `TTFT P90：${fmtNum(p.ttftP90, 2)} s · 缓存命中：${fmtPct(p.cacheHitRatio, 1)}`,
                ];
              },
            },
          }),
        },
        scales: {
          x: {
            type: xScale,
            min: isLog ? 14 : 0,
            max: isLog ? 1000 : undefined,
            title: { display: true, text: `P90 交互速度（tok/s/用户${isLog ? ' · 对数刻度' : ''}）`, color: t.muted, font: { size: 11, weight: 'bold' } },
            grid: { display: false },
            border: { display: false },
            ticks: { color: t.tick, font: { size: 10.5 }, callback: (v) => (isLog ? (X_LOG_TICKS.has(Number(v)) ? String(v) : '') : String(v)) },
          },
          y: {
            beginAtZero: true,
            title: { display: true, text: `${yMeta.label}（${yMeta.unit}）`, color: t.muted, font: { size: 11, weight: 'bold' } },
            grid: { color: t.grid, tickLength: 0 },
            border: { display: false, dash: [3, 4] },
            ticks: { color: t.tick, font: { size: 11 }, padding: 8, callback: (v) => (yMetric === 'usdPerGpuHour' ? `$${v}` : fmtCompact(Number(v))) },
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
            // Softly shade the below-SLO region on the left so compliant curves stand out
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
        crosshairPlugin(
          'srvCrosshair',
          isDark,
          (v) => `${Math.round(v)} t/s`,
          (v) => (yMetric === 'usdPerGpuHour' ? `$${v.toFixed(1)}` : yMetric === 'ttftP90' ? `${v.toFixed(1)}s` : fmtCompact(v)),
        ),
        curvePeakIconsPlugin('srvPeakIcons', (idx) => {
          const c = shown[idx];
          return c ? { name: c.model, org: c.org, color: baseColors[idx] } : null;
        }),
      ],
    };
  }, [curveLimit, curves, hardwareTier, isDark, ranking, slo, tiersById, xScale, yMetric]);

  return (
    <section id="serving" aria-labelledby="serving-title" className="mb-14 scroll-mt-[72px]">
      <SectionHeader
        index="02 / SELF-HOSTED TELEMETRY"
        title="自部署吞吐与卡时费遥测"
        titleId="serving-title"
        description="全宽交互式吞吐曲线 + 高密度硬件遥测卡片矩阵，按 P90 交互速度 SLO 门槛动态筛选实测达标测点。"
      />

      <Card className="gap-0 overflow-hidden bg-card/95 py-0 shadow-sm">
        {/* SLO Strip */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-primary/6 px-4 py-2.5">
          <span className="text-xs font-extrabold whitespace-nowrap text-primary">SLO 门槛 · P90 交互速度 ≥</span>
          <SegmentedToggle
            value={String(slo)}
            onValueChange={(v) => setSlo(Number(v))}
            ariaLabel="选择 P90 交互速度 SLO"
            options={dataset.sloLevels.map((lv) => ({ value: String(lv), label: String(lv) }))}
          />
          <span className="ml-auto text-[11px] text-muted-foreground">tok/s/用户 · 按实测达标点排序</span>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-muted/40 px-4 py-2.5">
          <SearchInput value={query} onChange={setQuery} placeholder="搜索模型或机构…" ariaLabel="搜索模型或机构" />
          <FilterSelect
            label="算力档位"
            value={hardwareTier}
            onValueChange={setHardwareTier}
            widthClass="min-w-[138px]"
            options={[...dataset.hardwareTiers.map((t) => ({ value: t.id, label: t.label })), { value: 'all', label: '全部算力档位' }]}
          />
          <FilterSelect
            label="解码"
            value={specGroup}
            onValueChange={setSpecGroup}
            widthClass="min-w-[110px]"
            options={[
              { value: 'all', label: '全部配置' },
              { value: 'golden', label: '投机加速' },
              { value: 'real_on_synthetic', label: '投机实测' },
              { value: 'no_spec', label: '常规解码' },
            ]}
          />
          <FilterSelect
            label="纵轴"
            value={yMetric}
            onValueChange={(v) => setYMetric(v as ServingYMetric)}
            widthClass="min-w-[134px]"
            options={[
              { value: 'usdPerGpuHour', label: '卡时费 ($/卡·时)' },
              { value: 'outputTpsPerGpu', label: '单卡输出 (tok/s)' },
              { value: 'ttftP90', label: 'TTFT P90 (秒)' },
            ]}
          />
          <FilterSelect
            label="横轴"
            value={xScale}
            onValueChange={(v) => setXScale(v as 'logarithmic' | 'linear')}
            widthClass="min-w-[96px]"
            options={[
              { value: 'logarithmic', label: '对数刻度' },
              { value: 'linear', label: '线性刻度' },
            ]}
          />
          <FilterSelect
            label="曲线"
            value={curveLimit}
            onValueChange={setCurveLimit}
            widthClass="min-w-[164px]"
            options={[
              { value: 'top8', label: '精选 Top 8 + 12-02' },
              { value: 'all', label: '全部模型曲线' },
            ]}
          />
        </div>

        {/* Full-Width Luminous Curve Canvas */}
        <div className="p-4 pb-3">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-extrabold text-foreground">{SERVING_Y_METRICS[yMetric].label} vs P90 交互速度曲线</h3>
            <span className="text-[11px] text-muted-foreground">悬停单条曲线自动高亮 · 垂直虚线为当前 SLO {slo} 门槛</span>
          </div>
          <ChartCanvas config={curveConfig} className="h-[390px]" ariaLabel="自部署卡时费与交互速度曲线" />
        </div>

        {/* Telemetry Tile Grid OR Table Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border bg-muted/35 px-4 py-2">
          <span className="text-xs font-extrabold text-foreground">
            SLO ≥ {slo} 实测达标榜（{ranking.length} / {curves.length} 模型）
          </span>
          <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-background/70 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setViewMode('tiles')}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-1 transition',
                viewMode === 'tiles' ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <LayoutGrid className="size-3" />遥测卡片
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'inline-flex items-center gap-1 rounded-md px-2 py-1 transition',
                viewMode === 'table' ? 'bg-primary text-primary-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Table2 className="size-3" />明细表
            </button>
          </div>
        </div>

        {ranking.length === 0 ? (
          <p className="py-10 text-center text-xs text-muted-foreground">当前筛选与 SLO 条件下没有实测达标点，请调低 SLO 门槛或放宽筛选。</p>
        ) : viewMode === 'tiles' ? (
          <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
            {ranking.map((r, idx) => {
              const p = r.point;
              const accent = colorOf(r.model);
              const isNew = r.measuredDate >= '2026-12-01';
              return (
                <button
                  key={r.curveId}
                  type="button"
                  onClick={() => onSelectModel(r.modelId)}
                  className="group relative flex flex-col gap-2.5 overflow-hidden rounded-xl border border-border bg-background/60 p-3.5 text-left transition hover:-translate-y-0.5 hover:border-primary/55 hover:bg-card hover:shadow-sm"
                >
                  <span className="absolute inset-x-0 top-0 h-[2.5px]" style={{ background: accent }} />
                  <div className="flex items-center gap-2">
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
                      <div className="truncate text-xs font-extrabold text-foreground">{r.model}</div>
                      <div className="truncate text-[10px] text-muted-foreground">{r.org} · {tiersById.get(r.hardwareTier)?.shortLabel}</div>
                    </div>
                    {isNew ? <ToneBadge tone="emerald">12-02</ToneBadge> : null}
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-2xl font-black tracking-tight tabular-nums text-foreground">
                        {fmtUsd(p.usdPerGpuHour, 2)}
                      </span>
                      <span className="ml-1 text-[10.5px] font-semibold text-muted-foreground">/卡·时</span>
                    </div>
                    <span className="rounded-md bg-muted/70 px-1.5 py-0.5 font-mono text-[10px] font-bold text-muted-foreground">
                      C{p.concurrency}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 border-t border-border/60 pt-2 text-center text-[10.5px]">
                    <div>
                      <div className="text-[9.5px] text-muted-foreground">单卡输出</div>
                      <div className="font-bold tabular-nums text-foreground">{fmtInt(p.outputTpsPerGpu)}</div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-muted-foreground">P90 交互</div>
                      <div className="font-bold tabular-nums text-sky-600 dark:text-sky-400">{fmtNum(p.p90Interactivity, 1)}</div>
                    </div>
                    <div>
                      <div className="text-[9.5px] text-muted-foreground">TTFT P90</div>
                      <div className="font-bold tabular-nums text-foreground">{fmtNum(p.ttftP90, 2)}s</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <ScrollArea className="h-[420px] w-full">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-muted/90 backdrop-blur-xs">
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="text-[11px] font-bold text-muted-foreground">模型 / 机构</TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground">算力档位</TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground">解码配置</TableHead>
                  <TableHead className="text-right text-[11px] font-bold text-muted-foreground">实测 $/卡·时</TableHead>
                  <TableHead className="text-right text-[11px] font-bold text-muted-foreground">单卡输出</TableHead>
                  <TableHead className="text-right text-[11px] font-bold text-muted-foreground">P90 交互</TableHead>
                  <TableHead className="text-right text-[11px] font-bold text-muted-foreground">TTFT P90</TableHead>
                  <TableHead className="text-right text-[11px] font-bold text-muted-foreground">缓存命中</TableHead>
                  <TableHead className="text-[11px] font-bold text-muted-foreground">并发 · 配置</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ranking.map((r) => {
                  const p = r.point;
                  const tierTone = r.hardwareTier === 'flagship' ? 'indigo' : r.hardwareTier === 'standard' ? 'blue' : 'slate';
                  return (
                    <TableRow
                      key={r.curveId}
                      onClick={() => onSelectModel(r.modelId)}
                      className="cursor-pointer border-border/50 hover:bg-primary/6"
                    >
                      <TableCell>
                        <ModelIdentity
                          name={r.model}
                          org={r.org}
                          secondary={`${r.org} · ${r.measuredDate}`}
                          badge={r.measuredDate >= '2026-12-01' ? <ToneBadge tone="emerald">12-02 新测</ToneBadge> : null}
                        />
                      </TableCell>
                      <TableCell><ToneBadge tone={tierTone}>{tiersById.get(r.hardwareTier)?.shortLabel ?? r.hardwareTier}</ToneBadge></TableCell>
                      <TableCell className="text-xs text-muted-foreground">{dataset.specLabels[r.specGroup] ?? r.specGroup}</TableCell>
                      <TableCell className="text-right font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">{fmtUsd(p.usdPerGpuHour, 2)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtNum(p.outputTpsPerGpu, 1)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtNum(p.p90Interactivity, 1)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtNum(p.ttftP90, 2)} s</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtPct(p.cacheHitRatio, 1)}</TableCell>
                      <TableCell>
                        <div className="font-semibold text-foreground">C{p.concurrency} · {p.layout}</div>
                        <div className="text-[10.5px] text-muted-foreground">{p.shape}</div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </ScrollArea>
        )}
      </Card>
    </section>
  );
}
