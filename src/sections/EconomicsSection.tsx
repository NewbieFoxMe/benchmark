import { useMemo } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { cn } from 'cn';
import { ChartCanvas } from '@/components/ChartCanvas';
import { ModelIcon } from '@/components/ModelIdentity';
import { SectionHeader } from '@/components/SectionHeader';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  CHART_ANIM,
  chartTooltip,
  crosshairPlugin,
  getChartTheme,
  scatterLogoPlugin,
  sweetSpotZonePlugin,
} from '@/lib/chart-kit';
import { fmtCompact, fmtInt, fmtNum, fmtPct, fmtUsd } from '@/lib/data-model';
import { useTheme } from '@/lib/theme';
import type { CapabilityDataset, CapabilityModel } from '@/lib/types';

function costTone(usd: number, min: number, max: number) {
  const ratio = (Math.log10(Math.max(usd, 0.001)) - Math.log10(Math.max(min, 0.001)))
    / Math.max(0.01, Math.log10(Math.max(max, 0.002)) - Math.log10(Math.max(min, 0.001)));
  if (ratio <= 0.3) return 'bg-emerald-500/18 text-emerald-800 dark:text-emerald-300';
  if (ratio <= 0.62) return 'bg-sky-500/12 text-sky-800 dark:text-sky-300';
  if (ratio <= 0.82) return 'bg-amber-500/16 text-amber-800 dark:text-amber-300';
  return 'bg-rose-500/16 text-rose-700 dark:text-rose-300';
}

export function EconomicsSection({
  dataset,
  onSelectModel,
}: {
  dataset: CapabilityDataset;
  onSelectModel: (modelId: string) => void;
}) {
  const { isDark } = useTheme();
  const models = dataset.models;

  const costSorted = useMemo(() => [...models].sort((a, b) => a.taskCost.index - b.taskCost.index), [models]);
  const costBounds = useMemo(() => {
    const pick = (fn: (m: CapabilityModel) => number) => {
      const vals = models.map(fn).filter((v) => v > 0);
      return { min: Math.min(...vals), max: Math.max(...vals) };
    };
    return {
      index: pick((m) => m.taskCost.index),
      agent: pick((m) => m.taskCost.agent),
      code: pick((m) => m.taskCost.code),
      long_context: pick((m) => m.taskCost.long_context),
      math: pick((m) => m.taskCost.math),
    };
  }, [models]);

  const bubbleConfig = useMemo<ChartConfiguration>(() => {
    const t = getChartTheme(isDark);
    const pts = models.map((m) => {
      const out = m.tokens.index.output;
      const ratio = out > 0 ? (m.tokens.index.reasoning / out) * 100 : 0;
      return { x: out, y: ratio, model: m };
    });

    const minC = Math.log10(costBounds.index.min);
    const maxC = Math.log10(costBounds.index.max);
    const radiusOf = (m: CapabilityModel) => {
      const norm = (Math.log10(Math.max(m.taskCost.index, 0.005)) - minC) / Math.max(0.01, maxC - minC);
      return Math.round(10 + norm * 8);
    };

    return {
      type: 'scatter',
      data: {
        datasets: [
          {
            label: 'Token 思考结构',
            data: pts,
            backgroundColor: 'transparent',
            borderColor: 'transparent',
            pointRadius: pts.map((p) => radiusOf(p.model)),
            pointHoverRadius: 20,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: CHART_ANIM,
        layout: { padding: { top: 24, right: 26, bottom: 8, left: 8 } },
        onClick: (_e, active, chart) => {
          if (!active.length) return;
          const m = (chart.data.datasets[0].data[active[0].index] as { model?: CapabilityModel })?.model;
          if (m) onSelectModel(m.id);
        },
        onHover: (e, active) => {
          const el = e.native?.target as HTMLElement | null;
          if (el) el.style.cursor = active.length ? 'pointer' : 'default';
        },
        plugins: {
          legend: { display: false },
          tooltip: chartTooltip(isDark, {
            displayColors: false,
            callbacks: {
              title: ([it]) => (it.raw as { model?: CapabilityModel })?.model?.name ?? '',
              label: (it) => {
                const m = (it.raw as { model?: CapabilityModel })?.model;
                if (!m) return '';
                const tkn = m.tokens.index;
                return [
                  `每题总输出：${fmtInt(tkn.output)} tok（推理 ${fmtPct(tkn.reasoning / tkn.output, 1)}）`,
                  `推理 ${fmtInt(tkn.reasoning)} · 答案 ${fmtInt(tkn.answer)}`,
                  `每题成本：${fmtUsd(m.taskCost.index, 4)} · 能力总分 ${fmtNum(m.total, 2)}`,
                ];
              },
            },
          }),
        },
        scales: {
          x: {
            type: 'logarithmic',
            min: 18000,
            max: 165000,
            title: { display: true, text: '每任务平均输出 Token（对数刻度 · 越靠左越精炼）', color: t.muted, font: { size: 11, weight: 'bold' } },
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: t.tick,
              font: { size: 10.5 },
              callback: (v) => ([20000, 30000, 40000, 60000, 80000, 120000, 150000].includes(Number(v)) ? fmtCompact(Number(v)) : ''),
            },
          },
          y: {
            min: 84,
            max: 99,
            title: { display: true, text: '推理思考 Token 占比（%）', color: t.muted, font: { size: 11, weight: 'bold' } },
            grid: { color: t.grid, tickLength: 0 },
            border: { display: false, dash: [3, 4] },
            ticks: { color: t.tick, font: { size: 10.5 }, stepSize: 3, padding: 8, callback: (v) => `${v}%` },
          },
        },
      },
      plugins: [
        sweetSpotZonePlugin('tokenSweetZone', isDark, '高思考密度 / 精简输出'),
        crosshairPlugin('tokenCrosshair', isDark, (v) => fmtCompact(v), (v) => `${v.toFixed(0)}%`),
        scatterLogoPlugin('tokenLogoBubbles', isDark, (ds, _dsIdx, idx) => {
          const m = (ds.data[idx] as { model?: CapabilityModel })?.model;
          if (!m) return null;
          return {
            name: m.name,
            org: m.org,
            frontier: m.taskCost.index <= 0.07,
            ring: m.taskCost.index <= 0.07 ? '#10d9a3' : m.taskCost.index >= 0.3 ? '#f59e0b' : '#8b6eff',
            radius: radiusOf(m),
          };
        }),
      ],
    };
  }, [costBounds.index.max, costBounds.index.min, isDark, models, onSelectModel]);

  return (
    <section id="economics" aria-labelledby="econ-title" className="mb-14 scroll-mt-[72px]">
      <SectionHeader
        index="03 / COST & REASONING EFFICIENCY"
        title="思考效率气泡图与分项成本热力矩阵"
        titleId="econ-title"
        description="左侧气泡大小映射单题 API 成本，直观分辨精简高效派与长思考派；右侧色阶矩阵按四维拆解单题花费与缓存命中率。"
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left 6 Cols: Logo-Node Reasoning Bubble Map */}
        <Card className="flex flex-col gap-2 bg-card/95 p-4 shadow-sm lg:col-span-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-extrabold text-foreground">思考占比 vs 输出总量 · 厂商气泡图</h3>
            <span className="text-[11px] text-muted-foreground">气泡越大单题越贵 · 绿环为低成本梯队</span>
          </div>
          <ChartCanvas config={bubbleConfig} className="min-h-[395px] flex-1" ariaLabel="推理思考占比与输出总量气泡图" />
        </Card>

        {/* Right 6 Cols: Cost Breakdown Heatmap Matrix */}
        <Card className="gap-0 overflow-hidden bg-card/95 py-0 shadow-sm lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2.5">
            <h3 className="text-sm font-extrabold text-foreground">分项单题成本热力矩阵（USD · 按成本升序）</h3>
            <span className="text-[11px] text-muted-foreground">悬停模型看官方 $/1M 标价</span>
          </div>

          <ScrollArea className="w-full">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-[10.5px] font-bold text-muted-foreground">
                  <th className="px-3 py-2 text-left">模型</th>
                  <th className="px-1.5 py-2 text-center">综合</th>
                  <th className="px-1.5 py-2 text-center">Agent</th>
                  <th className="px-1.5 py-2 text-center">代码</th>
                  <th className="px-1.5 py-2 text-center">长文</th>
                  <th className="px-1.5 py-2 text-center">数学</th>
                  <th className="px-2 py-2 text-right">缓存</th>
                </tr>
              </thead>
              <tbody>
                {costSorted.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => onSelectModel(m.id)}
                    className="cursor-pointer border-b border-border/50 transition hover:bg-primary/6"
                  >
                    <td className="px-3 py-1.5 whitespace-nowrap">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <div className="inline-flex items-center gap-2">
                            <ModelIcon name={m.name} org={m.org} size="sm" />
                            <strong className="text-foreground">{m.name}</strong>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent>
                          输入 ${m.pricing.uncachedInput} / 命中 ${m.pricing.cachedInput} / 输出 ${m.pricing.output} (每百万 token)
                          {m.pricing.note ? ` · ${m.pricing.note}` : ''}
                        </TooltipContent>
                      </Tooltip>
                    </td>
                    <td className="px-1 py-1 text-center">
                      <span className={cn('inline-block min-w-[56px] rounded-md px-1.5 py-1 font-mono text-[11px] font-black tabular-nums', costTone(m.taskCost.index, costBounds.index.min, costBounds.index.max))}>
                        {fmtUsd(m.taskCost.index, 4)}
                      </span>
                    </td>
                    <td className="px-1 py-1 text-center">
                      <span className={cn('inline-block min-w-[48px] rounded-md px-1 py-1 font-mono text-[10.5px] font-bold tabular-nums', costTone(m.taskCost.agent, costBounds.agent.min, costBounds.agent.max))}>
                        {fmtUsd(m.taskCost.agent, 3)}
                      </span>
                    </td>
                    <td className="px-1 py-1 text-center">
                      <span className={cn('inline-block min-w-[48px] rounded-md px-1 py-1 font-mono text-[10.5px] font-bold tabular-nums', costTone(m.taskCost.code, costBounds.code.min, costBounds.code.max))}>
                        {fmtUsd(m.taskCost.code, 3)}
                      </span>
                    </td>
                    <td className="px-1 py-1 text-center">
                      <span className={cn('inline-block min-w-[52px] rounded-md px-1 py-1 font-mono text-[10.5px] font-bold tabular-nums', costTone(m.taskCost.long_context, costBounds.long_context.min, costBounds.long_context.max))}>
                        {fmtUsd(m.taskCost.long_context, 4)}
                      </span>
                    </td>
                    <td className="px-1 py-1 text-center">
                      <span className={cn('inline-block min-w-[48px] rounded-md px-1 py-1 font-mono text-[10.5px] font-bold tabular-nums', costTone(m.taskCost.math, costBounds.math.min, costBounds.math.max))}>
                        {fmtUsd(m.taskCost.math, 3)}
                      </span>
                    </td>
                    <td className="px-2 py-1 text-right font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
                      {fmtPct(m.agentMeta.cacheHitRatio, 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArea>
        </Card>
      </div>
    </section>
  );
}
