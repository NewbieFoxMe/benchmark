import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { ChartCanvas } from '@/components/ChartCanvas';
import { FilterSelect } from '@/components/FilterSelect';
import { MetricBar } from '@/components/MetricBar';
import { ModelIdentity } from '@/components/ModelIdentity';
import { SectionHeader } from '@/components/SectionHeader';
import { SegmentedToggle } from '@/components/SegmentedToggle';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { CHART_THEME, barIconsPlugin, darkTooltip, scatterLogoPlugin } from '@/lib/chart-kit';
import { computeCostPareto, fmtCompact, fmtInt, fmtNum, fmtPct, fmtUsd } from '@/lib/data-model';
import type { CapabilityDataset, CapabilityModel } from '@/lib/types';

const LOG_TICKS = new Set([0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1]);

export function EconomicsSection({ dataset }: { dataset: CapabilityDataset }) {
  const models = dataset.models;
  const [xScale, setXScale] = useState<'logarithmic' | 'linear'>('logarithmic');
  const [scope, setScope] = useState('all');

  const frontier = useMemo(() => computeCostPareto(models, { includeTimeGate: scope === 'all' }), [models, scope]);
  const costSorted = useMemo(() => [...models].sort((a, b) => a.taskCost.index - b.taskCost.index), [models]);
  const tokenSorted = useMemo(() => [...models].sort((a, b) => b.tokens.index.output - a.tokens.index.output), [models]);
  const maxCost = useMemo(() => Math.max(...costSorted.map((m) => m.taskCost.index)), [costSorted]);

  const scatterConfig = useMemo<ChartConfiguration>(() => {
    const includeTG = scope === 'all';
    const pool = models.filter((m) => includeTG || m.rankStatus === 'ranked');
    const fIds = new Set(frontier.map((m) => m.id));
    const rankedPts = pool.filter((m) => m.rankStatus === 'ranked').map((m) => ({ x: m.taskCost.index, y: m.total, model: m }));
    const tgPts = pool.filter((m) => m.rankStatus === 'time_gate').map((m) => ({ x: m.taskCost.index, y: m.total, model: m }));

    return {
      type: 'scatter',
      data: {
        datasets: [
          {
            label: 'Pareto 前沿',
            data: frontier.map((m) => ({ x: m.taskCost.index, y: m.total, model: m })),
            showLine: true,
            borderColor: '#10d9a3',
            borderWidth: 2.2,
            borderDash: [6, 4],
            pointRadius: 0,
            pointStyle: 'line',
          },
          {
            label: '正式排名池',
            data: rankedPts,
            backgroundColor: 'transparent',
            borderColor: '#8b6eff',
            pointRadius: rankedPts.map((p) => (fIds.has(p.model.id) ? 15 : 12)),
            pointHoverRadius: 17,
          },
          {
            label: '时间门槛参照',
            data: tgPts,
            backgroundColor: 'transparent',
            borderColor: '#f59e0b',
            pointRadius: tgPts.map((p) => (fIds.has(p.model.id) ? 15 : 12)),
            pointHoverRadius: 17,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        layout: { padding: { top: 24, right: 32 } },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, padding: 14, font: { size: 11 }, color: CHART_THEME.label } },
          tooltip: darkTooltip({
            displayColors: false,
            callbacks: {
              title: ([it]) => (it.raw as { model?: CapabilityModel })?.model?.name ?? '',
              label: (it) => {
                const m = (it.raw as { model?: CapabilityModel })?.model;
                if (!m) return '';
                return [
                  `能力总分：${fmtNum(m.total, 2)}`,
                  `每题综合成本：${fmtUsd(m.taskCost.index, 4)}`,
                  `Agent ${fmtUsd(m.taskCost.agent, 3)} · 代码 ${fmtUsd(m.taskCost.code, 3)} · 数学 ${fmtUsd(m.taskCost.math, 3)}`,
                  `标价 ($/1M)：输入 ${m.pricing.uncachedInput} / 命中 ${m.pricing.cachedInput} / 输出 ${m.pricing.output}`,
                ];
              },
            },
          }),
        },
        scales: {
          x: {
            type: xScale,
            min: xScale === 'logarithmic' ? 0.0075 : 0,
            max: xScale === 'logarithmic' ? 1.3 : 0.95,
            title: { display: true, text: `每题平均成本 · USD${xScale === 'logarithmic' ? '（对数刻度，越靠左越便宜）' : '（越靠左越便宜）'}`, color: CHART_THEME.muted, font: { size: 11, weight: 'bold' } },
            grid: { color: CHART_THEME.grid },
            border: { display: false },
            ticks: {
              color: CHART_THEME.tick,
              font: { size: 10.5 },
              callback: (v) => (xScale === 'logarithmic' ? (LOG_TICKS.has(Number(v)) ? `$${v}` : '') : `$${Number(v).toFixed(1)}`),
            },
          },
          y: {
            min: 64,
            max: 83,
            title: { display: true, text: '能力总分（越高越好）', color: CHART_THEME.muted, font: { size: 11, weight: 'bold' } },
            grid: { color: CHART_THEME.grid },
            border: { display: false },
            ticks: { color: CHART_THEME.tick, font: { size: 11 } },
          },
        },
      },
      plugins: [
        scatterLogoPlugin('econLogoScatter', (ds, dsIdx, idx) => {
          if (dsIdx === 0) return null;
          const m = (ds.data[idx] as { model?: CapabilityModel })?.model;
          if (!m) return null;
          return {
            name: m.name,
            org: m.org,
            frontier: fIds.has(m.id),
            ring: fIds.has(m.id) ? '#10d9a3' : m.rankStatus === 'time_gate' ? '#f59e0b' : '#8b6eff',
          };
        }),
      ],
    };
  }, [frontier, models, scope, xScale]);

  const tokensConfig = useMemo<ChartConfiguration>(() => ({
    type: 'bar',
    data: {
      labels: tokenSorted.map((m) => m.name),
      datasets: [
        { label: '推理 Token', data: tokenSorted.map((m) => m.tokens.index.reasoning), backgroundColor: '#8b6eff', borderRadius: 3, barThickness: 18 },
        { label: '答案 / 代码 / 工具调用', data: tokenSorted.map((m) => m.tokens.index.answer), backgroundColor: '#38bdf8', borderRadius: 3, barThickness: 18 },
      ],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 }, color: CHART_THEME.label } },
        tooltip: darkTooltip({
          callbacks: {
            afterBody: ([it]) => {
              const t = tokenSorted[it.dataIndex].tokens.index;
              return `总计：${fmtInt(t.output)} tok（推理占比 ${fmtPct(t.reasoning / t.output, 1)}）`;
            },
          },
        }),
      },
      scales: {
        x: { stacked: true, grid: { color: CHART_THEME.grid }, border: { display: false }, ticks: { color: CHART_THEME.tick, font: { size: 11 }, callback: (v) => fmtCompact(Number(v)) } },
        y: { stacked: true, grid: { display: false }, border: { display: false }, ticks: { color: CHART_THEME.label, font: { size: 11.5, weight: 'bold' }, autoSkip: false, padding: 28 } },
      },
    },
    plugins: [
      barIconsPlugin('tokensBarIcons', (i) => {
        const m = tokenSorted[i];
        return m ? { name: m.name, org: m.org, ring: '#8b6eff' } : null;
      }, { radius: 9.5, offset: 14 }),
    ],
  }), [tokenSorted]);

  const renderDimCell = (m: CapabilityModel, key: string) => {
    const d = m.tokens.byDim?.[key];
    if (!d?.output) return <TableCell className="text-right tabular-nums text-slate-500">—</TableCell>;
    return (
      <TableCell className="text-right tabular-nums">
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="cursor-help border-b border-dotted border-slate-600">
              {fmtCompact(d.output)} ({Math.round((d.reasoning / d.output) * 100)}%)
            </span>
          </TooltipTrigger>
          <TooltipContent>
            总输出 {fmtInt(d.output)} · 推理 {fmtInt(d.reasoning)} · 答案 {fmtInt(d.answer)}
          </TooltipContent>
        </Tooltip>
      </TableCell>
    );
  };

  return (
    <section id="economics" aria-labelledby="econ-title" className="mb-14 scroll-mt-[72px]">
      <SectionHeader
        index="02 / COST & TOKEN EFFICIENCY"
        title="任务成本与 Token 效率"
        titleId="econ-title"
        description="按各厂商国际站官方 API 标价折算每道计分题的实际成本，同步拆解推理思考与最终答案的 Token 消耗结构。"
      />

      <Card className="gap-0 overflow-hidden bg-gradient-to-b from-[#111727]/95 to-[#0d121f]/95 py-0">
        <Tabs defaultValue="cost" className="gap-0">
          <div className="border-b border-border bg-[#0c101d]/90 px-4 pt-1.5">
            <TabsList variant="line" className="h-10 gap-2">
              <TabsTrigger value="cost" className="px-3 text-xs font-bold after:bg-gradient-to-r after:from-violet-500 after:to-emerald-400">
                能力 vs 每题成本（Pareto 前沿）
              </TabsTrigger>
              <TabsTrigger value="tokens" className="px-3 text-xs font-bold after:bg-gradient-to-r after:from-violet-500 after:to-emerald-400">
                每任务输出 Token（推理 vs 答案）
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="cost" className="m-0">
            <div className="flex flex-wrap items-center gap-2.5 border-b border-border/70 bg-[#141b2d]/75 px-4 py-2.5">
              <SegmentedToggle
                value={xScale}
                onValueChange={setXScale}
                ariaLabel="成本坐标轴刻度"
                options={[
                  { value: 'logarithmic', label: '对数横轴（推荐）' },
                  { value: 'linear', label: '线性横轴' },
                ]}
              />
              <FilterSelect
                label="前沿范围"
                value={scope}
                onValueChange={setScope}
                widthClass="min-w-[162px]"
                options={[
                  { value: 'all', label: '含时间门槛参照（13）' },
                  { value: 'ranked', label: '仅正式排名池（10）' },
                ]}
              />
              <span className="ml-auto text-[11.5px] font-semibold text-emerald-300/90">
                Pareto 前沿：{frontier.map((m) => m.name).join(' · ')}
              </span>
            </div>

            <div className="p-4">
              <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-extrabold text-white">能力总分 vs 单题 API 成本（USD）</h3>
                <span className="text-[11px] text-slate-400">左上方代表高分且低成本 · 悬停查看分项价格与备注</span>
              </div>
              <ChartCanvas config={scatterConfig} className="h-[360px]" ariaLabel="能力总分与每题成本散点图" />
            </div>

            <ScrollArea className="w-full border-t border-border/60">
              <Table>
                <TableHeader className="bg-[#131a2c]">
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-[11px] font-bold text-slate-400">模型</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">每题成本 (USD)</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">能力总分</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">Agent</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">代码</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">长上下文</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">数学</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">Agent 缓存命中</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">输入 / 命中 / 输出 ($/1M)</TableHead>
                    <TableHead className="text-[11px] font-bold text-slate-400">价格备注</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {costSorted.map((m) => (
                    <TableRow key={m.id} className="border-border/50 hover:bg-violet-500/8">
                      <TableCell><ModelIdentity name={m.name} org={m.org} secondary={m.org} /></TableCell>
                      <TableCell className="text-right">
                        <MetricBar value={fmtUsd(m.taskCost.index, 4)} ratio={m.taskCost.index / maxCost} tone="amber" />
                      </TableCell>
                      <TableCell className="text-right font-bold tabular-nums text-white">{fmtNum(m.total, 2)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtUsd(m.taskCost.agent, 3)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtUsd(m.taskCost.code, 3)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtUsd(m.taskCost.long_context, 4)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtUsd(m.taskCost.math, 3)}</TableCell>
                      <TableCell className="text-right tabular-nums">{fmtPct(m.agentMeta.cacheHitRatio, 1)}</TableCell>
                      <TableCell className="text-right tabular-nums text-slate-300">
                        {m.pricing.uncachedInput} / {m.pricing.cachedInput} / {m.pricing.output}
                      </TableCell>
                      <TableCell className="max-w-[300px] truncate text-[11px] text-slate-400" title={m.pricing.note || ''}>
                        {m.pricing.note || '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </TabsContent>

          <TabsContent value="tokens" className="m-0">
            <div className="p-4">
              <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-extrabold text-white">每任务平均输出 Token 构成（按总量降序）</h3>
                <span className="text-[11px] text-slate-400">紫色：推理思考 Token · 蓝色：可见答案 / 代码 / 工具调用</span>
              </div>
              <ChartCanvas config={tokensConfig} className="h-[430px]" ariaLabel="每任务输出 Token 推理与答案堆叠图" />
            </div>

            <ScrollArea className="w-full border-t border-border/60">
              <Table>
                <TableHeader className="bg-[#131a2c]">
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-[11px] font-bold text-slate-400">模型</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">综合输出</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">推理占比</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">Agent (推理%)</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">代码 (推理%)</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">长上下文 (推理%)</TableHead>
                    <TableHead className="text-right text-[11px] font-bold text-slate-400">数学 (推理%)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tokenSorted.map((m) => (
                    <TableRow key={m.id} className="border-border/50 hover:bg-violet-500/8">
                      <TableCell><ModelIdentity name={m.name} org={m.org} secondary={m.org} /></TableCell>
                      <TableCell className="text-right font-bold tabular-nums text-white">{fmtInt(m.tokens.index.output)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {fmtPct(m.tokens.index.output > 0 ? m.tokens.index.reasoning / m.tokens.index.output : 0, 1)}
                      </TableCell>
                      {renderDimCell(m, 'agent')}
                      {renderDimCell(m, 'code')}
                      {renderDimCell(m, 'long_context')}
                      {renderDimCell(m, 'math')}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </TabsContent>
        </Tabs>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-[#0a0e18]/75 px-4 py-2.5 text-[11.5px] text-slate-400">
          <span>折算单价均取自各厂商国际站官方 API 标价（美元 / 百万 token）</span>
          <a href="#serving" className="font-bold text-violet-300 hover:underline">查看自部署卡时费 ↓</a>
        </div>
      </Card>
    </section>
  );
}
