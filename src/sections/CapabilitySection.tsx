import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { Info } from 'lucide-react';
import { cn } from 'cn';
import { ChartCanvas } from '@/components/ChartCanvas';
import { ModelIcon, ToneBadge } from '@/components/ModelIdentity';
import { SectionHeader } from '@/components/SectionHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { CHART_ANIM, chartTooltip, getChartTheme } from '@/lib/chart-kit';
import { MODEL_PALETTE, filterCapabilityModels, fmtNum } from '@/lib/data-model';
import { useTheme } from '@/lib/theme';
import type { CapabilityDataset, CapabilityDim } from '@/lib/types';

function heatTone(score: number) {
  if (score >= 88) return 'bg-emerald-500/20 text-emerald-800 ring-1 ring-emerald-500/30 dark:text-emerald-300';
  if (score >= 76) return 'bg-sky-500/15 text-sky-800 ring-1 ring-sky-500/25 dark:text-sky-300';
  if (score >= 66) return 'bg-violet-500/14 text-violet-800 ring-1 ring-violet-500/20 dark:text-violet-200';
  return 'bg-muted/70 text-muted-foreground';
}

export function CapabilitySection({
  dataset,
  onSelectModel,
}: {
  dataset: CapabilityDataset;
  onSelectModel: (modelId: string) => void;
}) {
  const { isDark } = useTheme();
  const models = dataset.models;
  const [sortBy, setSortBy] = useState<CapabilityDim>('total');
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    models.filter((m) => m.rankStatus === 'ranked').slice(0, 4).map((m) => m.id),
  );

  const colorFor = (modelId: string) =>
    MODEL_PALETTE[Math.max(0, models.findIndex((m) => m.id === modelId)) % MODEL_PALETTE.length];

  const toggleCompare = (modelId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(modelId)) return prev.length > 1 ? prev.filter((id) => id !== modelId) : prev;
      return [...prev, modelId];
    });
  };

  const rows = useMemo(
    () => filterCapabilityModels(models, { sortBy, sortDir: 'desc' }),
    [models, sortBy],
  );

  const selectedModels = useMemo(
    () => compareIds.map((id) => models.find((m) => m.id === id)).filter(Boolean) as CapabilityDataset['models'],
    [compareIds, models],
  );

  const radarConfig = useMemo<ChartConfiguration>(() => {
    const t = getChartTheme(isDark);
    return {
      type: 'radar',
      data: {
        labels: dataset.dimensions.map((d) => d.label),
        datasets: selectedModels.map((m) => {
          const c = colorFor(m.id);
          return {
            label: m.name,
            data: dataset.dimensions.map((d) => m.scores[d.id] ?? 0),
            borderColor: c,
            backgroundColor: `${c}${selectedModels.length > 5 ? '14' : '24'}`,
            borderWidth: selectedModels.length > 6 ? 1.8 : 2.4,
            pointRadius: selectedModels.length > 6 ? 2.5 : 3.5,
            pointBackgroundColor: c,
            pointBorderColor: t.pointBorder,
            pointBorderWidth: 1.5,
          };
        }),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: CHART_ANIM,
        plugins: {
          legend: { display: false },
          tooltip: chartTooltip(isDark),
        },
        scales: {
          r: {
            min: 30,
            max: 100,
            ticks: { stepSize: 20, backdropColor: 'transparent', color: t.tick, font: { size: 10 } },
            grid: { color: t.gridStrong },
            angleLines: { color: t.gridStrong },
            pointLabels: { color: t.label, font: { size: 12.5, weight: 'bold' } },
          },
        },
      },
    };
  }, [dataset.dimensions, isDark, selectedModels]);

  return (
    <section id="capability" aria-labelledby="cap-title" className="mb-14 scroll-mt-[72px]">
      <SectionHeader
        index="01 / CAPABILITY MATRIX"
        title="四维能力热力与雷达对比"
        titleId="cap-title"
        description="色块一眼区分强弱梯队；点击列头排序，点击任意模型行增减右侧雷达对比。"
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="gap-0 overflow-hidden bg-card/95 py-0 shadow-sm lg:col-span-7">
          <ScrollArea className="w-full">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-[11px] font-bold text-muted-foreground">
                  <th className="px-3.5 py-2.5 text-left">模型</th>
                  {([
                    ['total', '总分'],
                    ['agent', 'Agent'],
                    ['code', '代码'],
                    ['long_context', '长文'],
                    ['math', '数学'],
                  ] as Array<[CapabilityDim, string]>).map(([k, lbl]) => (
                    <th key={k} className="px-1.5 py-2.5 text-center">
                      <button
                        type="button"
                        onClick={() => setSortBy(k)}
                        className={cn(
                          'rounded px-1.5 py-0.5 transition hover:text-primary',
                          sortBy === k && 'bg-primary/12 text-primary',
                        )}
                      >
                        {lbl}
                      </button>
                    </th>
                  ))}
                  <th className="w-9 px-2 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => {
                  const selected = compareIds.includes(m.id);
                  return (
                    <tr
                      key={m.id}
                      onClick={() => toggleCompare(m.id)}
                      className={cn(
                        'cursor-pointer border-b border-border/50 transition-colors hover:bg-primary/6',
                        selected && 'bg-primary/10',
                      )}
                    >
                      <td className="px-3.5 py-2 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              'w-7 shrink-0 rounded py-0.5 text-center text-[10.5px] font-black tabular-nums',
                              m.rank === 1 && 'bg-amber-400 text-slate-950',
                              m.rank === 2 && 'bg-slate-300 text-slate-950',
                              m.rank === 3 && 'bg-orange-500 text-white',
                              m.rank == null && 'bg-amber-500/15 text-[9.5px] text-amber-700 dark:text-amber-300',
                              m.rank != null && m.rank > 3 && 'bg-muted text-muted-foreground',
                            )}
                          >
                            {m.rank != null ? `#${m.rank}` : '参照'}
                          </span>
                          <ModelIcon name={m.name} org={m.org} size="sm" />
                          <span className="font-bold text-foreground">{m.name}</span>
                        </div>
                      </td>

                      <td className="px-1.5 py-1.5 text-center">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="inline-block min-w-[46px] rounded-md border border-primary/25 bg-primary/10 px-2 py-1 font-black tabular-nums text-foreground">
                              {fmtNum(m.total, 1)}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent>
                            总分 {fmtNum(m.total, 2)}
                            {m.ciLow != null ? ` · 95% CI ${fmtNum(m.ciLow, 1)}–${fmtNum(m.ciHigh, 1)}` : ' · 时间门槛参照'}
                          </TooltipContent>
                        </Tooltip>
                      </td>

                      {(['agent', 'code', 'long_context', 'math'] as const).map((dimKey) => (
                        <td key={dimKey} className="px-1 py-1.5 text-center">
                          <span className={cn('inline-block min-w-[40px] rounded-md px-1.5 py-1 text-[11.5px] font-extrabold tabular-nums', heatTone(m.scores[dimKey]))}>
                            {Math.round(m.scores[dimKey])}
                          </span>
                        </td>
                      ))}

                      <td className="px-2 py-1.5 text-right">
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          aria-label={`查看 ${m.name} 完整档案`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectModel(m.id);
                          }}
                          className="text-muted-foreground hover:text-primary"
                        >
                          <Info className="size-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollArea>
        </Card>

        <Card className="flex flex-col gap-3 bg-card/95 p-4 shadow-sm lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-foreground">雷达对比</h3>
            <ToneBadge tone="indigo">已选 {selectedModels.length} 个</ToneBadge>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {selectedModels.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => toggleCompare(m.id)}
                title="点击移除对比"
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 py-0.5 pr-2.5 pl-1.5 text-[11px] font-bold text-foreground transition hover:border-primary/50"
              >
                <span className="size-2 rounded-full" style={{ background: colorFor(m.id) }} />
                <ModelIcon name={m.name} org={m.org} size="xs" />
                <span>{m.name}</span>
              </button>
            ))}
          </div>
          <ChartCanvas config={radarConfig} className="min-h-[340px] flex-1" ariaLabel="多模型四维能力雷达对比" />
          <p className="text-center text-[11px] text-muted-foreground">点击左侧任意模型行即可增减对比</p>
        </Card>
      </div>
    </section>
  );
}
