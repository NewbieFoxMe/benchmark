import { useMemo } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { cn } from 'cn';
import { ChartCanvas } from '@/components/ChartCanvas';
import { ModelIcon } from '@/components/ModelIdentity';
import { SectionHeader } from '@/components/SectionHeader';
import { Card } from '@/components/ui/card';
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

function costPillTone(usd: number) {
  if (usd <= 0.08) return 'bg-emerald-500/16 text-emerald-700 dark:text-emerald-300';
  if (usd <= 0.2) return 'bg-sky-500/14 text-sky-700 dark:text-sky-300';
  if (usd <= 0.4) return 'bg-amber-500/16 text-amber-800 dark:text-amber-300';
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

  const bubbleConfig = useMemo<ChartConfiguration>(() => {
    const t = getChartTheme(isDark);
    const pts = models.map((m) => {
      const out = m.tokens.index.output;
      const ratio = out > 0 ? (m.tokens.index.reasoning / out) * 100 : 0;
      return { x: out, y: ratio, model: m };
    });

    const minC = Math.log10(Math.min(...models.map((m) => m.taskCost.index)));
    const maxC = Math.log10(Math.max(...models.map((m) => m.taskCost.index)));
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
                  `每题输出 ${fmtInt(tkn.output)} tok · 推理占比 ${fmtPct(tkn.reasoning / tkn.output, 1)}`,
                  `每题成本 ${fmtUsd(m.taskCost.index, 4)} · 总分 ${fmtNum(m.total, 1)}`,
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
            title: { display: true, text: '每任务平均输出 Token（越靠左越精炼）', color: t.muted, font: { size: 11, weight: 'bold' } },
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
  }, [isDark, models, onSelectModel]);

  return (
    <section id="economics" aria-labelledby="econ-title" className="mb-14 scroll-mt-[72px]">
      <SectionHeader
        index="03 / COST & REASONING"
        title="思考效率与单题成本"
        titleId="econ-title"
        description="左侧气泡大小映射单题 API 成本；右侧按单题总价升序排列，点击任意模型查看四维成本明细与标价。"
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="flex flex-col gap-2 bg-card/95 p-4 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-extrabold text-foreground">思考占比 vs 输出总量 · 厂商气泡图</h3>
            <span className="text-[11px] text-muted-foreground">气泡越大越贵 · 绿环为低成本梯队</span>
          </div>
          <ChartCanvas config={bubbleConfig} className="min-h-[385px] flex-1" ariaLabel="推理思考占比与输出总量气泡图" />
        </Card>

        <Card className="flex flex-col gap-2 bg-card/95 p-4 shadow-sm lg:col-span-5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-extrabold text-foreground">单题 API 成本榜（USD）</h3>
            <span className="text-[11px] text-muted-foreground">悬停看标价 · 点击看四维拆解</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {costSorted.map((m) => (
              <Tooltip key={m.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => onSelectModel(m.id)}
                    className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-background/55 px-3 py-1.5 text-left transition hover:border-primary/45 hover:bg-card"
                  >
                    <ModelIcon name={m.name} org={m.org} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-xs font-bold text-foreground">{m.name}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {fmtCompact(m.tokens.index.output)} tok
                    </span>
                    <span className={cn('min-w-[66px] rounded-md px-2 py-0.5 text-center font-mono text-xs font-extrabold tabular-nums', costPillTone(m.taskCost.index))}>
                      {fmtUsd(m.taskCost.index, 4)}
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  标价 ($/1M)：输入 {m.pricing.uncachedInput} / 命中 {m.pricing.cachedInput} / 输出 {m.pricing.output} · 缓存命中 {fmtPct(m.agentMeta.cacheHitRatio, 0)}
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
        </Card>
      </div>
    </section>
  );
}
