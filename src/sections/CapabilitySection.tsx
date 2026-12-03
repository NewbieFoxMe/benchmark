import { useMemo, useState } from 'react';
import type { ChartConfiguration, ScriptableContext } from 'chart.js';
import { cn } from 'cn';
import { ChartCanvas } from '@/components/ChartCanvas';
import { FilterSelect } from '@/components/FilterSelect';
import { MetricBar } from '@/components/MetricBar';
import { ModelIcon, ModelIdentity, ToneBadge } from '@/components/ModelIdentity';
import { SearchInput } from '@/components/SearchInput';
import { SectionHeader } from '@/components/SectionHeader';
import { SegmentedToggle } from '@/components/SegmentedToggle';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CHART_THEME, barIconsPlugin, darkTooltip, horizontalGradient } from '@/lib/chart-kit';
import {
  CAPABILITY_METRICS,
  MODEL_PALETTE,
  capabilityMetricValue,
  filterCapabilityModels,
  fmtNum,
} from '@/lib/data-model';
import type { CapabilityDataset, CapabilityDim } from '@/lib/types';

export function CapabilitySection({ dataset }: { dataset: CapabilityDataset }) {
  const models = dataset.models;
  const [dim, setDim] = useState<CapabilityDim>('total');
  const [scope, setScope] = useState('all');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<string>('total');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [compareIds, setCompareIds] = useState<string[]>(() =>
    models.filter((m) => m.rankStatus === 'ranked').slice(0, 4).map((m) => m.id),
  );

  const colorFor = (modelId: string) => MODEL_PALETTE[Math.max(0, models.findIndex((m) => m.id === modelId)) % MODEL_PALETTE.length];

  const toggleCompare = (modelId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(modelId)) return prev.length > 1 ? prev.filter((id) => id !== modelId) : prev;
      return [...prev.slice(prev.length >= 5 ? 1 : 0), modelId];
    });
  };

  const rows = useMemo(
    () => filterCapabilityModels(models, { query, scope, metric: dim, sortBy, sortDir }),
    [models, query, scope, dim, sortBy, sortDir],
  );

  const barConfig = useMemo<ChartConfiguration>(() => {
    const isTotal = dim === 'total';
    const meta = CAPABILITY_METRICS[dim];
    const chartRows = [...rows].sort((a, b) => (capabilityMetricValue(b, dim) ?? 0) - (capabilityMetricValue(a, dim) ?? 0));
    const values = chartRows.map((m) => capabilityMetricValue(m, dim) ?? 0);

    return {
      type: 'bar',
      data: {
        labels: chartRows.map((m) => (m.rank ? `#${m.rank} ${m.name}` : `参照 ${m.name}`)),
        datasets: [
          {
            data: values,
            backgroundColor: (ctx: ScriptableContext<'bar'>) => {
              const m = chartRows[ctx.dataIndex];
              return m?.rankStatus === 'time_gate'
                ? horizontalGradient(ctx.chart.ctx, ctx.chart.chartArea, 'rgba(217,119,6,0.85)', 'rgba(251,191,36,0.95)')
                : horizontalGradient(ctx.chart.ctx, ctx.chart.chartArea, 'rgba(124,92,255,0.82)', 'rgba(56,189,248,0.92)');
            },
            borderRadius: 5,
            barThickness: 18,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        layout: { padding: { right: 48 } },
        plugins: {
          legend: { display: false },
          tooltip: darkTooltip({
            displayColors: false,
            callbacks: {
              title: ([it]) => chartRows[it.dataIndex].name,
              label: (it) => {
                const m = chartRows[it.dataIndex];
                if (isTotal && m.ciLow != null) {
                  return `总分 ${fmtNum(m.total, 2)}（95% CI ${fmtNum(m.ciLow, 1)}–${fmtNum(m.ciHigh, 1)} · 名次 ${m.rankLow}–${m.rankHigh}）`;
                }
                return `${meta.label}：${fmtNum(values[it.dataIndex], 2)}${m.rankStatus === 'time_gate' ? '（时间门槛仅参考）' : ''}`;
              },
            },
          }),
        },
        scales: {
          x: { min: 0, max: 105, grid: { color: CHART_THEME.grid }, border: { display: false }, ticks: { color: CHART_THEME.tick, font: { size: 11 }, stepSize: 20 } },
          y: { grid: { display: false }, border: { display: false }, ticks: { color: CHART_THEME.label, font: { size: 11.5, weight: 'bold' }, autoSkip: false, padding: 28 } },
        },
      },
      plugins: [
        barIconsPlugin('capBarIcons', (i) => {
          const m = chartRows[i];
          return m ? { name: m.name, org: m.org, ring: m.rankStatus === 'time_gate' ? '#f59e0b' : '#8b6eff' } : null;
        }, { radius: 9.5, offset: 14 }),
        {
          id: 'capCiWhiskers',
          afterDatasetsDraw(chart) {
            const bars = chart.getDatasetMeta(0).data;
            const xScale = chart.scales.x;
            const ctx = chart.ctx;
            ctx.save();
            ctx.font = '800 11px Inter, system-ui, sans-serif';
            ctx.textBaseline = 'middle';
            chartRows.forEach((m, i) => {
              const bar = bars[i];
              if (!bar) return;
              ctx.fillStyle = '#f1f5ff';
              if (isTotal && m.ciLow != null && m.ciHigh != null) {
                const x1 = xScale.getPixelForValue(m.ciLow);
                const x2 = xScale.getPixelForValue(m.ciHigh);
                ctx.strokeStyle = 'rgba(241, 245, 255, 0.85)';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(x1, bar.y);
                ctx.lineTo(x2, bar.y);
                ctx.moveTo(x1, bar.y - 4);
                ctx.lineTo(x1, bar.y + 4);
                ctx.moveTo(x2, bar.y - 4);
                ctx.lineTo(x2, bar.y + 4);
                ctx.stroke();
                ctx.fillText(fmtNum(values[i], 1), x2 + 7, bar.y);
              } else {
                ctx.fillText(fmtNum(values[i], 1), bar.x + 7, bar.y);
              }
            });
            ctx.restore();
          },
        },
      ],
    };
  }, [dim, rows]);

  const radarConfig = useMemo<ChartConfiguration>(() => {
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
            backgroundColor: `${c}26`,
            borderWidth: 2.2,
            pointRadius: 3.5,
            pointBackgroundColor: c,
            pointBorderColor: '#0c101d',
            pointBorderWidth: 1.5,
          };
        }),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { position: 'bottom', labels: { boxWidth: 10, padding: 10, font: { size: 11 }, color: CHART_THEME.label } },
          tooltip: darkTooltip(),
        },
        scales: {
          r: {
            min: 30,
            max: 100,
            ticks: { stepSize: 20, backdropColor: 'transparent', color: CHART_THEME.tick, font: { size: 10 } },
            grid: { color: CHART_THEME.gridStrong },
            angleLines: { color: CHART_THEME.gridStrong },
            pointLabels: { color: '#f1f5ff', font: { size: 12, weight: 'bold' } },
          },
        },
      },
    };
  }, [compareIds, dataset.dimensions, models]);

  const handleSort = (key: string) => {
    if (sortBy === key) setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    else {
      setSortBy(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const sortHeadClass = (key: string) =>
    cn('cursor-pointer select-none hover:text-violet-300', sortBy === key && 'text-violet-300');

  return (
    <section id="capability" aria-labelledby="cap-title" className="mb-14 scroll-mt-[72px]">
      <SectionHeader
        index="01 / CAPABILITY LEADERBOARD"
        title="综合能力榜"
        titleId="cap-title"
        description="13 个开放权重模型在 Agent、代码、长上下文、数学四个维度的综合得分与 95% 置信区间。"
      />

      <Card className="gap-0 overflow-hidden bg-gradient-to-b from-[#111727]/95 to-[#0d121f]/95 py-0">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-border/70 bg-[#141b2d]/75 px-4 py-2.5">
          <SearchInput value={query} onChange={setQuery} placeholder="搜索模型、机构或精度…" ariaLabel="搜索模型或机构" />
          <SegmentedToggle
            value={dim}
            onValueChange={(next) => {
              setDim(next);
              setSortBy(next);
              setSortDir('desc');
            }}
            ariaLabel="维度选择"
            options={[
              { value: 'total', label: '总分' },
              { value: 'agent', label: 'Agent' },
              { value: 'code', label: '代码' },
              { value: 'long_context', label: '长上下文' },
              { value: 'math', label: '数学' },
            ]}
          />
          <FilterSelect
            label="范围"
            value={scope}
            onValueChange={setScope}
            widthClass="min-w-[146px]"
            options={[
              { value: 'all', label: '全部模型（13）' },
              { value: 'ranked', label: '正式排名池（10）' },
              { value: 'time_gate', label: '时间门槛参照（3）' },
            ]}
          />
          <span className="ml-auto text-[11.5px] font-semibold tabular-nums text-slate-400">
            {rows.length} / {models.length} 模型
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-border/60 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:divide-x lg:divide-y-0">
          <div className="p-4">
            <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white">
                {dim === 'total' ? '综合总分与 95% 置信区间' : `${CAPABILITY_METRICS[dim].label} · 专项得分对比`}
              </h3>
              <span className="text-[11px] text-slate-400">
                {dim === 'total' ? '紫蓝渐变：正式排名池 · 琥珀流金：时间门槛参照 · 横须为 95% CI' : CAPABILITY_METRICS[dim].desc}
              </span>
            </div>
            <ChartCanvas config={barConfig} className="h-[430px]" ariaLabel="能力榜评分分布图" />
          </div>

          <div className="p-4">
            <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-extrabold text-white">四维能力雷达对比</h3>
              <span className="text-[11px] text-slate-400">点击下方标签或表格行切换对比（最多 5 个）</span>
            </div>
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {models.map((m) => {
                const active = compareIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleCompare(m.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-1 text-[11px] font-semibold transition',
                      active
                        ? 'border-violet-400/70 bg-violet-500/22 text-white shadow-[0_0_12px_rgba(139,110,255,0.25)]'
                        : 'border-border bg-[#070911]/65 text-slate-400 hover:border-slate-400/40 hover:text-white',
                    )}
                  >
                    <ModelIcon name={m.name} org={m.org} size="xs" />
                    <span>{m.name}</span>
                  </button>
                );
              })}
            </div>
            <ChartCanvas config={radarConfig} className="h-[340px]" ariaLabel="多模型四维能力雷达对比" />
          </div>
        </div>

        <ScrollArea className="w-full border-t border-border/60">
          <Table>
            <TableHeader className="bg-[#131a2c]">
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="text-right text-[11px] font-bold text-slate-400">名次 / 区间</TableHead>
                <TableHead className={cn('text-[11px] font-bold text-slate-400', sortHeadClass('name'))} onClick={() => handleSort('name')}>模型 / 机构</TableHead>
                <TableHead className="text-[11px] font-bold text-slate-400">推理配置</TableHead>
                <TableHead className={cn('text-right text-[11px] font-bold text-slate-400', sortHeadClass('total'))} onClick={() => handleSort('total')}>综合总分</TableHead>
                <TableHead className={cn('text-right text-[11px] font-bold text-slate-400', sortHeadClass('agent'))} onClick={() => handleSort('agent')}>Agent</TableHead>
                <TableHead className={cn('text-right text-[11px] font-bold text-slate-400', sortHeadClass('code'))} onClick={() => handleSort('code')}>代码</TableHead>
                <TableHead className={cn('text-right text-[11px] font-bold text-slate-400', sortHeadClass('long_context'))} onClick={() => handleSort('long_context')}>长上下文</TableHead>
                <TableHead className={cn('text-right text-[11px] font-bold text-slate-400', sortHeadClass('math'))} onClick={() => handleSort('math')}>数学</TableHead>
                <TableHead className="text-[11px] font-bold text-slate-400">状态</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((m) => {
                const selected = compareIds.includes(m.id);
                return (
                  <TableRow
                    key={m.id}
                    onClick={() => toggleCompare(m.id)}
                    data-state={selected ? 'selected' : undefined}
                    title="点击切换雷达图对比"
                    className="cursor-pointer border-border/50 hover:bg-violet-500/8 data-[state=selected]:bg-violet-500/14"
                  >
                    <TableCell className="text-right tabular-nums">
                      {m.rank != null ? (
                        <div>
                          <strong className={cn(m.rank === 1 ? 'text-amber-400' : m.rank === 2 ? 'text-slate-200' : m.rank === 3 ? 'text-orange-400' : 'text-violet-300')}>
                            #{m.rank}
                          </strong>
                          {m.rankLow != null ? <span className="block text-[10.5px] text-slate-400">区间 {m.rankLow}–{m.rankHigh}</span> : null}
                        </div>
                      ) : (
                        <ToneBadge tone="amber">参照</ToneBadge>
                      )}
                    </TableCell>
                    <TableCell><ModelIdentity name={m.name} org={m.org} secondary={m.org} /></TableCell>
                    <TableCell>
                      <div className="font-semibold text-slate-200">{m.engine} · {m.precision}</div>
                      <div className="text-[10.5px] text-slate-400">{m.thinking || '默认思考'}</div>
                    </TableCell>
                    <TableCell className="text-right">
                      <MetricBar
                        value={fmtNum(m.total, 2)}
                        ratio={m.total / 100}
                        tone={m.rankStatus === 'time_gate' ? 'amber' : 'violet'}
                        subText={m.ciLow != null ? `95% CI ${fmtNum(m.ciLow, 1)}–${fmtNum(m.ciHigh, 1)}` : undefined}
                      />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{fmtNum(m.scores.agent, 2)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtNum(m.scores.code, 2)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtNum(m.scores.long_context, 2)}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmtNum(m.scores.math, 2)}</TableCell>
                    <TableCell>
                      <ToneBadge tone={m.rankStatus === 'time_gate' ? 'amber' : 'indigo'}>
                        {m.rankStatus === 'time_gate' ? '时间门槛 · 仅参考' : `${m.tier} · 排名池`}
                      </ToneBadge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </ScrollArea>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-[#0a0e18]/75 px-4 py-2.5 text-[11.5px] text-slate-400">
          <span>批次 {dataset.release} · 时间门槛参照模型单独标注</span>
          <span>
            12-02 新增的 ERNIE-5.5-Flash-Preview / Qwen3.8-Flash-Next / Amazon Ergo 已实测吞吐与卡时费，
            <a href="#serving" className="font-bold text-violet-300 hover:underline">见 03 自部署区 ↓</a>
          </span>
        </div>
      </Card>
    </section>
  );
}
