import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { ChartCanvas } from '@/components/ChartCanvas';
import { FilterSelect } from '@/components/FilterSelect';
import { SegmentedToggle } from '@/components/SegmentedToggle';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CHART_THEME, darkTooltip } from '@/lib/chart-kit';
import { SWEEP_METRICS, buildSweepView } from '@/lib/data-model';
import type { EngineSweep, SweepMetric } from '@/lib/types';

const SWEEP_COLORS = ['#8b6eff', '#38bdf8', '#f59e0b'];

export function SweepPane({ sweep }: { sweep: EngineSweep }) {
  const [metric, setMetric] = useState<SweepMetric>('throughput');
  const [concurrency, setConcurrency] = useState(32);

  const levels = useMemo(
    () => [...new Set(sweep.results.map((r) => r.concurrency))].sort((a, b) => a - b),
    [sweep.results],
  );

  const meta = SWEEP_METRICS[metric];
  const view = useMemo(() => buildSweepView(sweep, metric), [sweep, metric]);

  const barConfig = useMemo<ChartConfiguration>(() => {
    const items = view.series
      .map((s, i) => ({ label: s.engine, value: s.values.get(concurrency) ?? 0, color: SWEEP_COLORS[i % SWEEP_COLORS.length] }))
      .sort((a, b) => (a.value - b.value) * (meta.ascending ? 1 : -1));
    return {
      type: 'bar',
      data: {
        labels: items.map((x) => x.label),
        datasets: [{ data: items.map((x) => x.value), backgroundColor: items.map((x) => x.color), borderRadius: 5, barThickness: 28 }],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: { legend: { display: false }, tooltip: darkTooltip({ callbacks: { label: (it) => meta.format(Number(it.parsed.x)) } }) },
        scales: {
          x: { beginAtZero: true, grid: { color: CHART_THEME.grid }, border: { display: false }, ticks: { color: CHART_THEME.tick } },
          y: { grid: { display: false }, border: { display: false }, ticks: { color: CHART_THEME.label, font: { weight: 'bold' } } },
        },
      },
    };
  }, [concurrency, meta, view.series]);

  const lineConfig = useMemo<ChartConfiguration>(() => ({
    type: 'line',
    data: {
      labels: view.levels.map((lv) => `C${lv}`),
      datasets: view.series.map((s, i) => ({
        label: s.engine,
        data: view.levels.map((lv) => s.values.get(lv) ?? null),
        borderColor: SWEEP_COLORS[i % SWEEP_COLORS.length],
        backgroundColor: SWEEP_COLORS[i % SWEEP_COLORS.length],
        borderWidth: 2.4,
        pointRadius: view.levels.map((lv) => (lv === concurrency ? 6 : 3.5)),
        tension: 0.2,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', intersect: false },
      onClick: (_e, pts) => {
        if (pts.length) setConcurrency(view.levels[pts[0].index]);
      },
      plugins: {
        legend: { position: 'bottom', labels: { color: CHART_THEME.label } },
        tooltip: darkTooltip({ callbacks: { label: (it) => `${it.dataset.label}: ${meta.format(Number(it.parsed.y))}` } }),
      },
      scales: {
        y: { beginAtZero: true, grid: { color: CHART_THEME.grid }, border: { display: false }, ticks: { color: CHART_THEME.tick } },
        x: { grid: { color: CHART_THEME.grid }, border: { display: false }, ticks: { color: CHART_THEME.tick } },
      },
    },
  }), [concurrency, meta, view.levels, view.series]);

  const rows = useMemo(
    () =>
      sweep.results
        .filter((r) => r.concurrency === concurrency)
        .sort((a, b) => (a.metrics[meta.field] - b.metrics[meta.field]) * (meta.ascending ? 1 : -1)),
    [concurrency, meta.ascending, meta.field, sweep.results],
  );

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2.5 border-b border-border/70 bg-[#141b2d]/75 px-4 py-2.5">
        <SegmentedToggle
          value={metric}
          onValueChange={setMetric}
          ariaLabel="选择并发压测指标"
          options={[
            { value: 'throughput', label: '总吞吐' },
            { value: 'ttft', label: '首 Token 延迟' },
            { value: 'decode', label: '单请求解码' },
            { value: 'e2e', label: '端到端时间' },
          ]}
        />
        <FilterSelect
          label="并发档位"
          value={String(concurrency)}
          onValueChange={(v) => setConcurrency(Number(v))}
          widthClass="min-w-[88px]"
          options={levels.map((lv) => ({ value: String(lv), label: `C${lv}` }))}
        />
        <span className="ml-auto text-[11.5px] font-semibold text-slate-400">
          {sweep.workload.model} · {sweep.workload.hardwareLabel} · {sweep.workload.label}
        </span>
      </div>

      <div className="grid grid-cols-1 divide-y divide-border/60 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <div className="p-4">
          <div className="mb-2.5 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-extrabold text-white">{meta.title} · C{concurrency} 引擎对比</h3>
            <span className="text-[11px] text-slate-400">{meta.unit}</span>
          </div>
          <ChartCanvas config={barConfig} className="h-[295px]" ariaLabel="同并发多引擎条形对比图" />
        </div>
        <div className="p-4">
          <div className="mb-2.5 flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-extrabold text-white">{meta.title} · 并发扩展趋势</h3>
            <span className="text-[11px] text-slate-400">点击数据点切换并发档位</span>
          </div>
          <ChartCanvas config={lineConfig} className="h-[295px]" ariaLabel="多引擎并发扩展趋势图" />
        </div>
      </div>

      <ScrollArea className="w-full border-t border-border/60">
        <Table>
          <TableHeader className="bg-[#131a2c]">
            <TableRow className="border-border hover:bg-transparent">
              <TableHead className="text-[11px] font-bold text-slate-400">引擎 / 配置</TableHead>
              <TableHead className="text-right text-[11px] font-bold text-slate-400">总吞吐</TableHead>
              <TableHead className="text-right text-[11px] font-bold text-slate-400">首 Token 延迟</TableHead>
              <TableHead className="text-right text-[11px] font-bold text-slate-400">单请求解码</TableHead>
              <TableHead className="text-right text-[11px] font-bold text-slate-400">端到端时间</TableHead>
              <TableHead className="text-right text-[11px] font-bold text-slate-400">并发</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={`${r.engine}-${r.concurrency}`} className="border-border/50 hover:bg-violet-500/8">
                <TableCell>
                  <div className="font-bold text-slate-100">{r.engine}</div>
                  <div className="text-[10.5px] text-slate-400">{r.config}</div>
                </TableCell>
                <TableCell className="text-right tabular-nums">{SWEEP_METRICS.throughput.format(r.metrics.outputTps)}</TableCell>
                <TableCell className="text-right tabular-nums">{SWEEP_METRICS.ttft.format(r.metrics.ttftSeconds)}</TableCell>
                <TableCell className="text-right tabular-nums">{SWEEP_METRICS.decode.format(r.metrics.requestDecodeTps)}</TableCell>
                <TableCell className="text-right tabular-nums">{SWEEP_METRICS.e2e.format(r.metrics.e2eSeconds)}</TableCell>
                <TableCell className="text-right tabular-nums">C{r.concurrency}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </ScrollArea>
    </div>
  );
}
