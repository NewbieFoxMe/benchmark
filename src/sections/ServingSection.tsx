import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { ChartCanvas } from '@/components/ChartCanvas';
import { FilterSelect } from '@/components/FilterSelect';
import { MetricBar } from '@/components/MetricBar';
import { ModelIdentity, ToneBadge } from '@/components/ModelIdentity';
import { SearchInput } from '@/components/SearchInput';
import { SectionHeader } from '@/components/SectionHeader';
import { SegmentedToggle } from '@/components/SegmentedToggle';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { CHART_THEME, barIconsPlugin, darkTooltip, inlineValuePlugin } from '@/lib/chart-kit';
import {
  MODEL_PALETTE,
  SERVING_Y_METRICS,
  computeSloRanking,
  filterServingCurves,
  fmtCompact,
  fmtNum,
  fmtPct,
  fmtUsd,
} from '@/lib/data-model';
import type { ServingCurve, ServingDataset, ServingPoint, ServingYMetric } from '@/lib/types';
import { SweepPane } from './SweepPane';

const X_LOG_TICKS = new Set([20, 30, 50, 75, 100, 150, 200, 300, 500, 800]);

export function ServingSection({ dataset }: { dataset: ServingDataset }) {
  const [slo, setSlo] = useState(30);
  const [hardwareTier, setHardwareTier] = useState('flagship');
  const [engine, setEngine] = useState('all');
  const [mode, setMode] = useState('all');
  const [specGroup, setSpecGroup] = useState('all');
  const [yMetric, setYMetric] = useState<ServingYMetric>('usdPerGpuHour');
  const [xScale, setXScale] = useState<'logarithmic' | 'linear'>('logarithmic');
  const [curveLimit, setCurveLimit] = useState('top8');
  const [query, setQuery] = useState('');

  const tiersById = useMemo(() => new Map(dataset.hardwareTiers.map((t) => [t.id, t])), [dataset.hardwareTiers]);
  const modelColorIndex = useMemo(() => {
    const map = new Map<string, number>();
    [...new Set(dataset.curves.map((c) => c.model))].sort().forEach((name, idx) => map.set(name, idx));
    return map;
  }, [dataset.curves]);
  const colorOf = (model: string) => MODEL_PALETTE[(modelColorIndex.get(model) ?? 0) % MODEL_PALETTE.length];

  const curves = useMemo(
    () => filterServingCurves(dataset.curves, { hardwareTier, engine, mode, specGroup, query }),
    [dataset.curves, hardwareTier, engine, mode, specGroup, query],
  );
  const ranking = useMemo(() => computeSloRanking(curves, slo), [curves, slo]);
  const maxUsd = useMemo(() => (ranking.length ? Math.max(...ranking.map((r) => r.point.usdPerGpuHour)) : 1), [ranking]);

  const curveConfig = useMemo<ChartConfiguration>(() => {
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
    } else if (curveLimit === 'top8') {
      const seen = new Set<string>();
      shown = [];
      for (const c of ordered) {
        if (seen.has(c.model)) continue;
        seen.add(c.model);
        shown.push(c);
        if (shown.length >= 8) break;
      }
      for (const c of ordered) {
        if (c.measuredDate >= '2026-12-01' && !seen.has(c.model)) {
          seen.add(c.model);
          shown.push(c);
        }
      }
    } else {
      shown = ordered.slice(0, Number(curveLimit));
      const ids = new Set(shown.map((c) => c.id));
      for (const c of ordered) {
        if (c.measuredDate >= '2026-12-01' && !ids.has(c.id)) shown.push(c);
      }
    }

    const baseColors = shown.map((c) => colorOf(c.model));
    const baseWidths = shown.map((c) => (c.mode === 'formal' ? 2.8 : 2.2));
    const isLog = xScale === 'logarithmic';
    let focusedIdx = -1;

    return {
      type: 'scatter',
      data: {
        datasets: shown.map((c, idx) => {
          const col = baseColors[idx];
          const modeTag = c.mode === 'formal' ? '正式' : '快测';
          const tierTag = hardwareTier === 'all' ? ` · ${tiersById.get(c.hardwareTier)?.shortLabel ?? ''}` : '';
          const pts = [...c.points]
            .filter((p) => p[yMetric] != null && (p.cacheHitRatio == null || p.cacheHitRatio >= 0.7 || yMetric === 'ttftP90'))
            .sort((a, b) => a.p90Interactivity - b.p90Interactivity)
            .map((p) => ({ x: p.p90Interactivity, y: p[yMetric], point: p, curve: c }));
          return {
            label: `${c.model} (${c.engine}·${modeTag}${tierTag})`,
            data: pts,
            showLine: pts.length > 1,
            borderColor: col,
            backgroundColor: col,
            borderWidth: baseWidths[idx],
            borderDash: c.engine === 'vLLM' ? [] : [5, 3],
            pointRadius: pts.map((pt) => (pt.point.rounds > 1 ? 5.5 : 4)),
            pointStyle: c.mode === 'formal' ? 'rectRot' : 'circle',
            pointHoverRadius: 7,
            tension: 0.16,
          };
        }),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        onHover: (_e, active, chart) => {
          const next = active.length ? active[0].datasetIndex : -1;
          if (next === focusedIdx) return;
          focusedIdx = next;
          chart.data.datasets.forEach((ds, i) => {
            const dim = focusedIdx >= 0 && i !== focusedIdx;
            ds.borderColor = dim ? `${baseColors[i]}33` : baseColors[i];
            ds.backgroundColor = dim ? `${baseColors[i]}33` : baseColors[i];
            ds.borderWidth = i === focusedIdx ? 3.8 : baseWidths[i];
          });
          chart.update('none');
        },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 10, padding: 9, font: { size: 10.5 }, color: CHART_THEME.label } },
          tooltip: darkTooltip({
            callbacks: {
              title: ([it]) => {
                const raw = it.raw as { curve?: ServingCurve };
                return `${raw?.curve?.model ?? ''} · ${raw?.curve?.engine ?? ''}`;
              },
              label: (it) => {
                const raw = it.raw as { point?: ServingPoint; curve?: ServingCurve };
                const p = raw?.point;
                const c = raw?.curve;
                if (!p || !c) return '';
                return [
                  `并发 C${p.concurrency} (${p.shape}) · ${c.mode === 'formal' ? '正式测' : '快测'}${p.rounds > 1 ? ` × ${p.rounds} 轮` : ''}`,
                  `卡时费：${fmtUsd(p.usdPerGpuHour, 2)}/卡·时${p.usdRange ? ` (区间 $${p.usdRange[0]}–$${p.usdRange[1]})` : ''}`,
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
            title: { display: true, text: `P90 交互速度（tok/s/用户${isLog ? ' · 对数刻度' : ''}）`, color: CHART_THEME.muted, font: { size: 11, weight: 'bold' } },
            grid: { color: CHART_THEME.grid },
            border: { display: false },
            ticks: { color: CHART_THEME.tick, font: { size: 10.5 }, callback: (v) => (isLog ? (X_LOG_TICKS.has(Number(v)) ? String(v) : '') : String(v)) },
          },
          y: {
            beginAtZero: true,
            title: { display: true, text: `${yMeta.label}（${yMeta.unit}）`, color: CHART_THEME.muted, font: { size: 11, weight: 'bold' } },
            grid: { color: CHART_THEME.grid },
            border: { display: false },
            ticks: { color: CHART_THEME.tick, font: { size: 11 }, callback: (v) => (yMetric === 'usdPerGpuHour' ? `$${v}` : fmtCompact(Number(v))) },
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
            ctx.strokeStyle = 'rgba(167, 139, 250, 0.78)';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(x, top);
            ctx.lineTo(x, bottom);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(139, 110, 255, 0.25)';
            ctx.fillRect(x + 4, top + 3, 56, 18);
            ctx.fillStyle = '#ddd6fe';
            ctx.font = '800 10.5px ui-monospace, monospace';
            ctx.fillText(`SLO ${slo}`, x + 9, top + 15);
            ctx.restore();
          },
        },
      ],
    };
  }, [curveLimit, curves, hardwareTier, ranking, slo, tiersById, xScale, yMetric]);

  const rankConfig = useMemo<ChartConfiguration>(() => {
    const top = ranking.slice(0, 14);
    return {
      type: 'bar',
      data: {
        labels: top.map((r) => `${r.model} · ${r.engine}${r.mode === 'formal' ? '★' : ''}`),
        datasets: [
          {
            data: top.map((r) => r.point.usdPerGpuHour),
            backgroundColor: top.map((r) => `${colorOf(r.model)}dd`),
            borderColor: top.map((r) => colorOf(r.model)),
            borderWidth: 1,
            borderRadius: 5,
            barThickness: 17,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        layout: { padding: { right: 52 } },
        plugins: {
          legend: { display: false },
          tooltip: darkTooltip({
            displayColors: false,
            callbacks: {
              label: (it) => {
                const r = top[it.dataIndex];
                return `${fmtUsd(r.point.usdPerGpuHour, 2)}/卡·时 · P90 ${fmtNum(r.point.p90Interactivity, 1)} tok/s · C${r.point.concurrency} · ${r.mode === 'formal' ? '正式测' : '快测'}`;
              },
            },
          }),
        },
        scales: {
          x: { beginAtZero: true, grid: { color: CHART_THEME.grid }, border: { display: false }, ticks: { color: CHART_THEME.tick, font: { size: 11 }, callback: (v) => `$${v}` } },
          y: { grid: { display: false }, border: { display: false }, ticks: { color: CHART_THEME.label, font: { size: 11 }, autoSkip: false, padding: 26 } },
        },
      },
      plugins: [
        barIconsPlugin('srvRankIcons', (i) => {
          const r = top[i];
          return r ? { name: r.model, org: r.org, ring: colorOf(r.model) } : null;
        }, { radius: 9, offset: 13 }),
        inlineValuePlugin('rankBarValues', (v) => fmtUsd(v, 2)),
      ],
    };
  }, [ranking]);

  return (
    <section id="serving" aria-labelledby="serving-title" className="mb-14 scroll-mt-[72px]">
      <SectionHeader
        index="03 / SELF-HOSTED SERVING"
        title="自部署吞吐与卡时费实测"
        titleId="serving-title"
        description="16 个开放权重模型在多档自部署算力环境下的 AgentX 实测曲线，按 P90 交互速度 SLO 门槛筛选真实达标测点，同时保留同负载多引擎并发对比。"
      />

      <Card className="gap-0 overflow-hidden bg-gradient-to-b from-[#111727]/95 to-[#0d121f]/95 py-0">
        <Tabs defaultValue="agentx" className="gap-0">
          <div className="border-b border-border bg-[#0c101d]/90 px-4 pt-1.5">
            <TabsList variant="line" className="h-10 gap-2">
              <TabsTrigger value="agentx" className="px-3 text-xs font-bold after:bg-gradient-to-r after:from-violet-500 after:to-emerald-400">
                AgentX 卡时费与吞吐曲线（16 模型）
              </TabsTrigger>
              <TabsTrigger value="sweep" className="px-3 text-xs font-bold after:bg-gradient-to-r after:from-violet-500 after:to-emerald-400">
                多引擎同负载并发对比（DeepInfer · SGLang · vLLM）
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="agentx" className="m-0">
            <div className="flex flex-wrap items-center gap-2.5 border-b border-border/60 bg-violet-500/8 px-4 py-2.5">
              <span className="text-xs font-extrabold whitespace-nowrap text-violet-300">SLO 门槛 · P90 交互速度 ≥</span>
              <SegmentedToggle
                value={String(slo)}
                onValueChange={(v) => setSlo(Number(v))}
                ariaLabel="选择 P90 交互速度 SLO"
                options={dataset.sloLevels.map((lv) => ({ value: String(lv), label: String(lv) }))}
              />
              <span className="ml-auto text-[11px] text-slate-400">tok/s/用户（按实测达标测点排行）</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-b border-border/70 bg-[#141b2d]/75 px-4 py-2.5">
              <SearchInput value={query} onChange={setQuery} placeholder="搜索模型、机构或引擎…" ariaLabel="搜索模型或引擎" />
              <FilterSelect
                label="算力档位"
                value={hardwareTier}
                onValueChange={setHardwareTier}
                widthClass="min-w-[138px]"
                options={[...dataset.hardwareTiers.map((t) => ({ value: t.id, label: t.label })), { value: 'all', label: '全部算力档位' }]}
              />
              <FilterSelect
                label="引擎"
                value={engine}
                onValueChange={setEngine}
                widthClass="min-w-[104px]"
                options={[
                  { value: 'all', label: '全部引擎' },
                  { value: 'vLLM', label: 'vLLM' },
                  { value: 'SGLang', label: 'SGLang' },
                ]}
              />
              <FilterSelect
                label="模式"
                value={mode}
                onValueChange={setMode}
                widthClass="min-w-[112px]"
                options={[
                  { value: 'all', label: '正式 + 快测' },
                  { value: 'formal', label: '仅正式测' },
                  { value: 'fast', label: '仅快测' },
                ]}
              />
              <FilterSelect
                label="投机"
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
                widthClass="min-w-[98px]"
                options={[
                  { value: 'logarithmic', label: '对数刻度' },
                  { value: 'linear', label: '线性刻度' },
                ]}
              />
              <FilterSelect
                label="曲线"
                value={curveLimit}
                onValueChange={setCurveLimit}
                widthClass="min-w-[188px]"
                options={[
                  { value: 'top8', label: '精选 8 模型（各最优 + 12-02）' },
                  { value: '14', label: '前 14 条曲线' },
                  { value: 'all', label: '全部曲线' },
                ]}
              />
              <span className="ml-auto text-[11.5px] font-semibold tabular-nums text-slate-400">
                {ranking.length} 组达标 / {curves.length} 条曲线
              </span>
            </div>

            <div className="grid grid-cols-1 divide-y divide-border/60 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:divide-x lg:divide-y-0">
              <div className="p-4">
                <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-white">{SERVING_Y_METRICS[yMetric].label} vs P90 交互速度曲线</h3>
                  <span className="text-[11px] text-slate-400">悬停单条曲线自动高亮 · 垂直虚线为当前 SLO 门槛</span>
                </div>
                <ChartCanvas config={curveConfig} className="h-[430px]" ariaLabel="自部署卡时费与交互速度曲线" />
              </div>
              <div className="p-4">
                <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-white">SLO ≥ {slo} 实测达标排行（前 14）</h3>
                  <span className="text-[11px] text-slate-400">按最高实测 $/卡·时 降序</span>
                </div>
                <ChartCanvas config={rankConfig} className="h-[430px]" ariaLabel="SLO 达标实测卡时费条形图" />
              </div>
            </div>

            {ranking.length > 0 ? (
              <ScrollArea className="h-[440px] w-full border-t border-border/60">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-[#131a2c]">
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="text-[11px] font-bold text-slate-400">模型 / 机构</TableHead>
                      <TableHead className="text-[11px] font-bold text-slate-400">算力档位</TableHead>
                      <TableHead className="text-[11px] font-bold text-slate-400">引擎 · 投机</TableHead>
                      <TableHead className="text-[11px] font-bold text-slate-400">计量</TableHead>
                      <TableHead className="text-right text-[11px] font-bold text-slate-400">实测 $/卡·时</TableHead>
                      <TableHead className="text-right text-[11px] font-bold text-slate-400">单卡输出</TableHead>
                      <TableHead className="text-right text-[11px] font-bold text-slate-400">P90 交互</TableHead>
                      <TableHead className="text-right text-[11px] font-bold text-slate-400">TTFT P90</TableHead>
                      <TableHead className="text-right text-[11px] font-bold text-slate-400">缓存命中</TableHead>
                      <TableHead className="text-[11px] font-bold text-slate-400">并发 · 并行配置</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ranking.map((r) => {
                      const p = r.point;
                      const mText = r.mode === 'formal' ? (p.rounds > 1 ? `正式 ×${p.rounds}` : '正式') : '快测';
                      const tierTone = r.hardwareTier === 'flagship' ? 'indigo' : r.hardwareTier === 'standard' ? 'blue' : 'slate';
                      return (
                        <TableRow key={r.curveId} className="border-border/50 hover:bg-violet-500/8">
                          <TableCell>
                            <ModelIdentity
                              name={r.model}
                              org={r.org}
                              secondary={`${r.org} · ${r.measuredDate}`}
                              badge={r.measuredDate >= '2026-12-01' ? <ToneBadge tone="emerald">12-02 新测</ToneBadge> : null}
                            />
                          </TableCell>
                          <TableCell><ToneBadge tone={tierTone}>{tiersById.get(r.hardwareTier)?.shortLabel ?? r.hardwareTier}</ToneBadge></TableCell>
                          <TableCell>
                            <div className="font-semibold text-slate-200">{r.engine}</div>
                            <div className="text-[10.5px] text-slate-400">{dataset.specLabels[r.specGroup] ?? r.specGroup}</div>
                          </TableCell>
                          <TableCell>
                            {p.usdRange ? (
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <span className="inline-block cursor-help"><ToneBadge tone={r.mode === 'formal' ? 'emerald' : 'slate'}>{mText}</ToneBadge></span>
                                </TooltipTrigger>
                                <TooltipContent>{p.rounds} 轮区间：${p.usdRange[0]}–${p.usdRange[1]}/卡·时（取保守值）</TooltipContent>
                              </Tooltip>
                            ) : (
                              <ToneBadge tone={r.mode === 'formal' ? 'emerald' : 'slate'}>{mText}</ToneBadge>
                            )}
                          </TableCell>
                          <TableCell className="text-right"><MetricBar value={fmtUsd(p.usdPerGpuHour, 2)} ratio={p.usdPerGpuHour / maxUsd} tone="blue" /></TableCell>
                          <TableCell className="text-right tabular-nums">{fmtNum(p.outputTpsPerGpu, 1)}</TableCell>
                          <TableCell className="text-right tabular-nums">{fmtNum(p.p90Interactivity, 1)}</TableCell>
                          <TableCell className="text-right tabular-nums">{fmtNum(p.ttftP90, 2)} s</TableCell>
                          <TableCell className="text-right tabular-nums">{fmtPct(p.cacheHitRatio, 1)}</TableCell>
                          <TableCell>
                            <div className="font-semibold text-slate-200">C{p.concurrency} · {p.layout}</div>
                            <div className="text-[10.5px] text-slate-400">{p.shape}</div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </ScrollArea>
            ) : (
              <p className="py-8 text-center text-xs text-slate-400">当前筛选与 SLO 条件下没有实测达标点，请调低 SLO 门槛或放宽筛选条件。</p>
            )}
          </TabsContent>

          <TabsContent value="sweep" className="m-0">
            <SweepPane sweep={dataset.engineSweep} />
          </TabsContent>
        </Tabs>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-[#0a0e18]/75 px-4 py-2.5 text-[11.5px] text-slate-400">
          <span>卡时费按各模型官方 API 标价折算单卡每小时 Token 产出价值</span>
          <a href="#pelican" className="font-bold text-violet-300 hover:underline">查看鹈鹕画廊 ↓</a>
        </div>
      </Card>
    </section>
  );
}
