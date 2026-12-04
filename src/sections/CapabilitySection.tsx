import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { ArrowUpDown, Crown, Info } from 'lucide-react';
import { cn } from 'cn';
import { ChartCanvas } from '@/components/ChartCanvas';
import { FilterSelect } from '@/components/FilterSelect';
import { ModelIcon, ToneBadge } from '@/components/ModelIdentity';
import { SearchInput } from '@/components/SearchInput';
import { SectionHeader } from '@/components/SectionHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { chartTooltip, getChartTheme } from '@/lib/chart-kit';
import { MODEL_PALETTE, filterCapabilityModels, fmtNum } from '@/lib/data-model';
import { useTheme } from '@/lib/theme';
import type { CapabilityDataset, CapabilityDim } from '@/lib/types';

function heatTone(score: number) {
  if (score >= 88) return 'bg-emerald-500/22 text-emerald-800 ring-1 ring-emerald-500/35 dark:bg-emerald-500/22 dark:text-emerald-300';
  if (score >= 76) return 'bg-sky-500/16 text-sky-800 ring-1 ring-sky-500/25 dark:bg-sky-500/18 dark:text-sky-300';
  if (score >= 66) return 'bg-violet-500/14 text-violet-800 ring-1 ring-violet-500/20 dark:bg-violet-500/16 dark:text-violet-200';
  return 'bg-muted/75 text-muted-foreground';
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
  const [scope, setScope] = useState('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<string>('total');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    models.filter((m) => m.rankStatus === 'ranked').slice(0, 4).map((m) => m.id),
  );

  const colorFor = (modelId: string) =>
    MODEL_PALETTE[Math.max(0, models.findIndex((m) => m.id === modelId)) % MODEL_PALETTE.length];

  const toggleCompare = (modelId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(modelId)) return prev.length > 1 ? prev.filter((id) => id !== modelId) : prev;
      return [...prev.slice(prev.length >= 4 ? 1 : 0), modelId];
    });
  };

  const rows = useMemo(
    () => filterCapabilityModels(models, { query, scope, sortBy, sortDir }),
    [models, query, scope, sortBy, sortDir],
  );

  const dimLeaders = useMemo(
    () =>
      dataset.dimensions.map((d) => {
        const best = [...models].sort((a, b) => (b.scores[d.id] ?? 0) - (a.scores[d.id] ?? 0))[0];
        return { ...d, model: best, score: best.scores[d.id] };
      }),
    [dataset.dimensions, models],
  );

  const radarConfig = useMemo<ChartConfiguration>(() => {
    const t = getChartTheme(isDark);
    const selected = compareIds.map((id) => models.find((m) => m.id === id)).filter(Boolean) as CapabilityDataset['models'];
    return {
      type: 'radar',
      data: {
        labels: dataset.dimensions.map((d) => d.label),
        datasets: selected.map((m) => {
          const c = colorFor(m.id);
          return {
            label: m.name,
            data: dataset.dimensions.map((d) => m.scores[d.id] ?? 0),
            borderColor: c,
            backgroundColor: `${c}24`,
            borderWidth: 2.3,
            pointRadius: 3.5,
            pointBackgroundColor: c,
            pointBorderColor: t.pointBorder,
            pointBorderWidth: 1.5,
          };
        }),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, padding: 10, font: { size: 11 }, color: t.label } },
          tooltip: chartTooltip(isDark),
        },
        scales: {
          r: {
            min: 30,
            max: 100,
            ticks: { stepSize: 20, backdropColor: 'transparent', color: t.tick, font: { size: 10 } },
            grid: { color: t.gridStrong },
            angleLines: { color: t.gridStrong },
            pointLabels: { color: t.label, font: { size: 12, weight: 'bold' } },
          },
        },
      },
    };
  }, [compareIds, dataset.dimensions, isDark, models]);

  const handleSort = (key: CapabilityDim | 'name') => {
    if (sortBy === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortBy(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  return (
    <section id="capability" aria-labelledby="cap-title" className="mb-14 scroll-mt-[72px]">
      <SectionHeader
        index="01 / CAPABILITY MATRIX"
        title="四维能力热力矩阵与雷达对战"
        titleId="cap-title"
        description="色块深浅直观映射单项强弱：绿为顶尖梯队、蓝为高分梯队、紫为中坚梯队。点击任意行切换右侧雷达对战，点右侧档案图标看全维度数据。"
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left 7 Cols: Color-Coded Heatmap Matrix (ZERO progress bars!) */}
        <Card className="gap-0 overflow-hidden bg-card/95 py-0 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-border bg-muted/45 px-4 py-2.5">
            <SearchInput value={query} onChange={setQuery} placeholder="搜索模型或机构…" ariaLabel="搜索模型或机构" />
            <FilterSelect
              label="范围"
              value={scope}
              onValueChange={setScope}
              widthClass="min-w-[144px]"
              options={[
                { value: 'all', label: '全部模型（13）' },
                { value: 'ranked', label: '正式排名池（10）' },
                { value: 'time_gate', label: '时间门槛参照（3）' },
              ]}
            />
            <span className="ml-auto text-[11.5px] font-semibold tabular-nums text-muted-foreground">
              {rows.length} / {models.length} 模型
            </span>
          </div>

          <ScrollArea className="w-full">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/35 text-[11px] font-bold text-muted-foreground">
                  <th className="px-3 py-2.5 text-left">
                    <button type="button" onClick={() => handleSort('name')} className="inline-flex items-center gap-1 hover:text-primary">
                      模型
                      <ArrowUpDown className="size-3" />
                    </button>
                  </th>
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
                        onClick={() => handleSort(k)}
                        className={cn('inline-flex items-center gap-0.5 hover:text-primary', sortBy === k && 'text-primary')}
                      >
                        {lbl}
                      </button>
                    </th>
                  ))}
                  <th className="px-2 py-2.5 text-center">趣味</th>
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
                      <td className="px-3 py-2 whitespace-nowrap">
                        <div className="flex items-center gap-2">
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
                          <div className="min-w-0">
                            <div className="truncate font-bold text-foreground">{m.name}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {m.org} · {m.precision}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-1.5 py-1.5 text-center">
                        <div className="inline-flex min-w-[54px] flex-col rounded-md border border-primary/25 bg-primary/10 px-2 py-1 font-black tabular-nums text-foreground">
                          <span>{fmtNum(m.total, 1)}</span>
                          {m.ciLow != null ? (
                            <span className="text-[9px] font-semibold text-muted-foreground">
                              {fmtNum(m.ciLow, 0)}–{fmtNum(m.ciHigh, 0)}
                            </span>
                          ) : null}
                        </div>
                      </td>

                      {(['agent', 'code', 'long_context', 'math'] as const).map((dimKey) => (
                        <td key={dimKey} className="px-1 py-1.5 text-center">
                          <span className={cn('inline-block min-w-[46px] rounded-md px-1.5 py-1.5 text-[11.5px] font-extrabold tabular-nums', heatTone(m.scores[dimKey]))}>
                            {fmtNum(m.scores[dimKey], 1)}
                          </span>
                        </td>
                      ))}

                      <td className="px-1.5 py-1.5 text-center font-mono text-[11px] font-bold tabular-nums text-muted-foreground">
                        {m.fun.correctCount}/{m.fun.totalCount}
                      </td>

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

        {/* Right 5 Cols: Dimension Crowns + Radar Versus Studio */}
        <div className="flex flex-col gap-3.5 lg:col-span-5">
          <div className="grid grid-cols-2 gap-2.5">
            {dimLeaders.map((item) => (
              <Card
                key={item.id}
                onClick={() => onSelectModel(item.model.id)}
                className="cursor-pointer gap-1.5 bg-card/95 p-3 shadow-xs transition hover:-translate-y-0.5 hover:border-primary/50"
              >
                <div className="flex items-center justify-between text-[10.5px] font-extrabold text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Crown className="size-3 text-amber-500" />{item.label}领跑
                  </span>
                  <span className="font-mono text-xs font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                    {fmtNum(item.score, 1)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <ModelIcon name={item.model.name} org={item.model.org} size="sm" />
                  <span className="truncate text-xs font-bold text-foreground">{item.model.name}</span>
                </div>
              </Card>
            ))}
          </div>

          <Card className="flex flex-1 flex-col gap-2.5 bg-card/95 p-4 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-foreground">多模型雷达对战台</h3>
              <ToneBadge tone="indigo">已选 {compareIds.length} / 4</ToneBadge>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {models.map((m) => {
                const active = compareIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleCompare(m.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-1 text-[11px] font-semibold transition',
                      active
                        ? 'border-primary/60 bg-primary/15 text-foreground shadow-xs'
                        : 'border-border bg-muted/50 text-muted-foreground hover:border-primary/35 hover:text-foreground',
                    )}
                  >
                    <ModelIcon name={m.name} org={m.org} size="xs" />
                    <span>{m.name}</span>
                  </button>
                );
              })}
            </div>
            <ChartCanvas config={radarConfig} className="min-h-[300px] flex-1" ariaLabel="多模型四维能力雷达对战" />
          </Card>
        </div>
      </div>
    </section>
  );
}
