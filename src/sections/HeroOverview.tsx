import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { ArrowDownRight, ArrowUpRight, Gem, Trophy, Zap } from 'lucide-react';
import { cn } from 'cn';
import { ChartCanvas } from '@/components/ChartCanvas';
import { ModelIcon, ToneBadge } from '@/components/ModelIdentity';
import { SegmentedToggle } from '@/components/SegmentedToggle';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { CHART_THEME, darkTooltip, scatterLogoPlugin } from '@/lib/chart-kit';
import {
  MODEL_PALETTE,
  computeCostPareto,
  computeSloRanking,
  filterServingCurves,
  fmtInt,
  fmtNum,
  fmtPct,
  fmtUsd,
} from '@/lib/data-model';
import type { CapabilityDataset, ServingDataset } from '@/lib/types';

const LOG_TICKS = new Set([0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1]);

interface PodiumItem {
  id: string;
  role: string;
  icon: typeof Trophy;
  badge: string;
  tone: 'indigo' | 'emerald' | 'amber';
  featured?: boolean;
  model: string;
  org: string;
  sub: string;
  value: string;
  unit: string;
  pills: Array<[string, string]>;
  href: string;
  linkText: string;
}

const PODIUM_STYLES = {
  indigo: {
    bar: 'from-violet-500 to-fuchsia-400',
    val: 'from-white to-violet-300',
    border: 'hover:border-violet-400/55',
  },
  emerald: {
    bar: 'from-emerald-400 to-sky-400',
    val: 'from-white to-emerald-300',
    border: 'border-emerald-400/35 shadow-[0_0_36px_rgba(16,217,163,0.12)] hover:border-emerald-400/60',
  },
  amber: {
    bar: 'from-amber-500 to-orange-400',
    val: 'from-white to-amber-300',
    border: 'hover:border-amber-400/55',
  },
};

export function HeroOverview({ cap, srv }: { cap: CapabilityDataset; srv: ServingDataset }) {
  const [stage, setStage] = useState<'pareto' | 'serving'>('pareto');

  const flagshipCurves = useMemo(() => filterServingCurves(srv.curves, { hardwareTier: 'flagship' }), [srv.curves]);
  const slo30 = useMemo(() => computeSloRanking(flagshipCurves, 30), [flagshipCurves]);

  const newModels = useMemo(
    () => [...new Map(srv.curves.filter((c) => c.measuredDate >= '2026-12-01').map((c) => [c.model, c])).values()],
    [srv.curves],
  );
  const uniqueModelCount = useMemo(
    () => new Set([...cap.models.map((m) => m.id), ...srv.curves.map((c) => c.modelId)]).size,
    [cap.models, srv.curves],
  );

  const podiumItems = useMemo<PodiumItem[]>(() => {
    const topCap = cap.models.find((m) => m.rank === 1) ?? cap.models[0];
    const topCost = slo30[0];
    const dsCap = cap.models.find((m) => m.id === topCost?.modelId) ?? cap.models[1];
    let peakTps = 0;
    for (const c of flagshipCurves) {
      for (const p of c.points) peakTps = Math.max(peakTps, p.outputTpsPerGpu ?? 0);
    }
    const cheapest = cap.models.reduce((a, b) => (a.taskCost.index < b.taskCost.index ? a : b));
    const costRatio = Math.round(topCap.taskCost.index / cheapest.taskCost.index);

    return [
      {
        id: 'cap',
        role: '综合能力榜首',
        icon: Trophy,
        badge: 'T1* · 排名池 #1',
        tone: 'indigo',
        model: topCap.name,
        org: topCap.org,
        sub: `${topCap.org} · ${topCap.engine} ${topCap.precision}`,
        value: fmtNum(topCap.total, 2),
        unit: `95% CI ${fmtNum(topCap.ciLow, 1)}–${fmtNum(topCap.ciHigh, 1)}`,
        pills: [
          ['代码', fmtNum(topCap.scores.code, 1)],
          ['长文', fmtNum(topCap.scores.long_context, 1)],
          ['Agent', fmtNum(topCap.scores.agent, 1)],
          ['数学', fmtNum(topCap.scores.math, 1)],
        ],
        href: '#capability',
        linkText: '能力榜',
      },
      {
        id: 'srv',
        role: '自部署产出王 · 排名池最佳能效',
        icon: Zap,
        badge: 'SLO ≥ 30 #1',
        tone: 'emerald',
        featured: true,
        model: topCost.model,
        org: topCost.org,
        sub: `${topCost.org} · ${topCost.engine} · 旗舰节点 C${topCost.point.concurrency}`,
        value: fmtUsd(topCost.point.usdPerGpuHour, 2),
        unit: '/ 卡·时 · 实测',
        pills: [
          ['能力', `#2 · ${fmtNum(dsCap?.total, 1)}`],
          ['每题成本', fmtUsd(dsCap?.taskCost.index, 4)],
          ['单卡峰值', `${fmtInt(peakTps)} tok/s`],
        ],
        href: '#serving',
        linkText: '卡时费',
      },
      {
        id: 'val',
        role: '极致成本前沿起点',
        icon: Gem,
        badge: '时间门槛参照',
        tone: 'amber',
        model: cheapest.name,
        org: cheapest.org,
        sub: `${cheapest.org} · 仅为榜首单题成本 1/${costRatio}`,
        value: fmtUsd(cheapest.taskCost.index, 4),
        unit: '/ 题 · 官方 API 折算',
        pills: [
          ['总分', fmtNum(cheapest.total, 2)],
          ['缓存命中', fmtPct(cheapest.agentMeta.cacheHitRatio, 1)],
          ['代码', fmtNum(cheapest.scores.code, 1)],
        ],
        href: '#economics',
        linkText: '成本前沿',
      },
    ];
  }, [cap.models, flagshipCurves, slo30]);

  const stageConfig = useMemo<ChartConfiguration>(() => {
    if (stage === 'pareto') {
      const frontier = computeCostPareto(cap.models, { includeTimeGate: true });
      const fIds = new Set(frontier.map((m) => m.id));
      return {
        type: 'scatter',
        data: {
          datasets: [
            {
              label: 'Pareto 前沿',
              data: frontier.map((m) => ({ x: m.taskCost.index, y: m.total })),
              showLine: true,
              borderColor: '#10d9a3',
              borderWidth: 2.2,
              borderDash: [6, 4],
              pointRadius: 0,
            },
            {
              label: '模型',
              data: cap.models.map((m) => ({ x: m.taskCost.index, y: m.total, m })),
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              pointRadius: cap.models.map((m) => (fIds.has(m.id) ? 15 : 12)),
              pointHoverRadius: 17,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          layout: { padding: { top: 22, right: 28, bottom: 4, left: 6 } },
          plugins: {
            legend: { display: false },
            tooltip: darkTooltip({
              displayColors: false,
              callbacks: {
                title: ([it]) => (it.raw as { m?: CapabilityDataset['models'][number] })?.m?.name ?? '',
                label: (it) => {
                  const m = (it.raw as { m?: CapabilityDataset['models'][number] })?.m;
                  return m ? [`能力总分：${fmtNum(m.total, 2)}`, `每题成本：${fmtUsd(m.taskCost.index, 4)}`, `机构：${m.org}`] : '';
                },
              },
            }),
          },
          scales: {
            x: {
              type: 'logarithmic',
              min: 0.0075,
              max: 1.35,
              grid: { color: CHART_THEME.grid },
              border: { display: false },
              ticks: { color: CHART_THEME.tick, font: { size: 10.5 }, callback: (v) => (LOG_TICKS.has(Number(v)) ? `$${v}` : '') },
            },
            y: {
              min: 65,
              max: 82.5,
              grid: { color: CHART_THEME.grid },
              border: { display: false },
              ticks: { color: CHART_THEME.tick, font: { size: 10.5 }, stepSize: 5 },
            },
          },
        },
        plugins: [
          scatterLogoPlugin('heroParetoIcons', (ds, dsIdx, idx) => {
            if (dsIdx !== 1) return null;
            const m = (ds.data[idx] as { m?: CapabilityDataset['models'][number] })?.m;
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
    }

    const seen = new Set<string>();
    const topCurves = [];
    for (const r of slo30) {
      if (seen.has(r.model)) continue;
      const c = flagshipCurves.find((x) => x.id === r.curveId);
      if (c && c.points.length >= 2) {
        seen.add(r.model);
        topCurves.push(c);
      }
      if (topCurves.length >= 6) break;
    }

    let focusedIdx = -1;
    return {
      type: 'scatter',
      data: {
        datasets: topCurves.map((c, i) => {
          const col = MODEL_PALETTE[i % MODEL_PALETTE.length];
          return {
            label: c.model,
            data: [...c.points]
              .filter((p) => p.cacheHitRatio == null || p.cacheHitRatio >= 0.7)
              .sort((a, b) => a.p90Interactivity - b.p90Interactivity)
              .map((p) => ({ x: p.p90Interactivity, y: p.usdPerGpuHour })),
            showLine: true,
            borderColor: col,
            backgroundColor: col,
            borderWidth: 2.6,
            pointRadius: 4,
            pointHoverRadius: 6,
            tension: 0.2,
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
          chart.data.datasets.forEach((ds, idx) => {
            const base = MODEL_PALETTE[idx % MODEL_PALETTE.length];
            const dim = focusedIdx >= 0 && idx !== focusedIdx;
            ds.borderColor = dim ? `${base}33` : base;
            ds.backgroundColor = dim ? `${base}33` : base;
            ds.borderWidth = idx === focusedIdx ? 3.8 : 2.6;
          });
          chart.update('none');
        },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 9, padding: 12, font: { size: 11 }, color: CHART_THEME.label } },
          tooltip: darkTooltip({
            callbacks: { label: (it) => `${it.dataset.label}: $${fmtNum(it.parsed.y, 2)}/卡·时 @ ${fmtNum(it.parsed.x, 1)} tok/s` },
          }),
        },
        scales: {
          x: {
            type: 'logarithmic',
            min: 15,
            max: 900,
            grid: { color: CHART_THEME.grid },
            border: { display: false },
            ticks: { color: CHART_THEME.tick, font: { size: 10.5 }, callback: (v) => ([20, 30, 50, 100, 200, 500].includes(Number(v)) ? String(v) : '') },
          },
          y: {
            beginAtZero: true,
            grid: { color: CHART_THEME.grid },
            border: { display: false },
            ticks: { color: CHART_THEME.tick, font: { size: 10.5 }, callback: (v) => `$${v}` },
          },
        },
      },
    };
  }, [cap.models, flagshipCurves, slo30, stage]);

  return (
    <section id="overview" aria-labelledby="page-title" className="hero-grid-bg border-b border-border py-5">
      <div className="mx-auto w-[min(100%-32px,1480px)]">
        <div className="mb-3.5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="font-mono text-[10.5px] font-extrabold tracking-[0.12em] text-violet-400 uppercase">
              OPEN-WEIGHT MODEL BENCHMARK · TELEMETRY
            </p>
            <h1
              id="page-title"
              className="mt-1 mb-1.5 bg-gradient-to-r from-white via-violet-200 to-emerald-300 bg-clip-text text-[clamp(24px,2.4vw,33px)] leading-tight font-extrabold tracking-tight text-transparent"
            >
              开放权重模型评测与自部署基准
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="#serving"
                className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-2.5 py-1 text-[11px] font-extrabold text-emerald-300 hover:border-emerald-400"
              >
                12-02 新测
                <ArrowUpRight className="size-3" />
              </a>
              {newModels.map((c) => (
                <a
                  key={c.model}
                  href="#serving"
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-400/25 bg-[#101524]/90 py-0.5 pr-2.5 pl-1 text-[11.5px] font-bold text-slate-100 transition hover:-translate-y-px hover:border-emerald-400/60"
                >
                  <ModelIcon name={c.model} org={c.org} size="xs" />
                  <span>{c.model}</span>
                </a>
              ))}
              <span className="pl-1 text-[11.5px] font-semibold text-slate-400">
                {uniqueModelCount} 模型 · {cap.models.length} 能力与鹈鹕 · {srv.curves.length} 条曲线
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              asChild
              size="sm"
              className="h-9 bg-gradient-to-r from-violet-500 to-emerald-400 px-3.5 text-xs font-extrabold text-[#060912] shadow-[0_4px_20px_rgba(124,92,255,0.35)] hover:opacity-95"
            >
              <a href="#serving">
                自部署卡时费曲线
                <ArrowUpRight className="size-3.5" />
              </a>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-9 border-slate-400/25 bg-[#101524]/85 text-xs font-bold">
              <a href="#pelican">鹈鹕同步画廊</a>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3" aria-label="核心榜首领奖台">
          {podiumItems.map((item) => {
            const Icon = item.icon;
            const st = PODIUM_STYLES[item.tone];
            return (
              <Card
                key={item.id}
                className={cn(
                  'relative gap-2 overflow-hidden bg-gradient-to-b from-[#141b2e]/95 to-[#0d121f]/95 px-4 pt-3.5 pb-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition hover:-translate-y-0.5',
                  st.border,
                )}
              >
                <span className={cn('absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r', st.bar)} />
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-slate-300">
                    <Icon className="size-3.5 text-violet-300" />
                    {item.role}
                  </span>
                  <ToneBadge tone={item.tone}>{item.badge}</ToneBadge>
                </div>

                <div className="flex items-center gap-3">
                  <ModelIcon name={item.model} org={item.org} size="lg" />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-[17px] font-extrabold tracking-tight text-white">{item.model}</h2>
                    <span className="block truncate text-[11.5px] text-slate-400">{item.sub}</span>
                  </div>
                  <a href={item.href} className="inline-flex shrink-0 items-center gap-0.5 text-[11.5px] font-bold text-violet-300 hover:underline">
                    {item.linkText}
                    <ArrowDownRight className="size-3.5" />
                  </a>
                </div>

                <div className="flex flex-wrap items-baseline gap-2.5">
                  <strong className={cn('bg-gradient-to-r bg-clip-text text-[clamp(26px,2.2vw,32px)] leading-none font-black tracking-tight tabular-nums text-transparent', st.val)}>
                    {item.value}
                  </strong>
                  <small className="text-[11.5px] font-semibold text-slate-400">{item.unit}</small>
                </div>

                <div className="mt-auto flex flex-wrap gap-1.5 pt-0.5">
                  {item.pills.map(([k, v]) => (
                    <span key={k} className="rounded-md border border-border bg-[#070911]/55 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-400">
                      {k} <b className="font-extrabold text-slate-100">{v}</b>
                    </span>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]" aria-label="核心焦点视图">
          <Card className="gap-1.5 bg-gradient-to-b from-[#111727]/95 to-[#0b0f1b]/95 px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'size-2.5 rounded-full',
                    stage === 'pareto' ? 'bg-emerald-400 shadow-[0_0_10px_#10d9a3]' : 'bg-sky-400 shadow-[0_0_10px_#38bdf8]',
                  )}
                />
                <h2 className="text-[14.5px] font-extrabold text-white">
                  {stage === 'pareto' ? '能力总分 vs 每题成本 · 厂商全景图' : '旗舰节点 · 卡时费 vs 交互速度 Top 6'}
                </h2>
              </div>
              <SegmentedToggle
                value={stage}
                onValueChange={setStage}
                ariaLabel="切换焦点主图"
                options={[
                  { value: 'pareto', label: 'Pareto 性价比全景' },
                  { value: 'serving', label: '旗舰卡时费 Top 6' },
                ]}
              />
            </div>
            <p className="text-[11.5px] text-slate-400">
              {stage === 'pareto'
                ? '越靠左上性价比越高 · 翡翠虚线为 Pareto 前沿 · 节点直接展示模型厂商图标'
                : '纵轴 $/卡·时 · 横轴 P90 交互速度（对数刻度）· 悬停单条曲线自动高亮'}
            </p>
            <ChartCanvas config={stageConfig} className="h-[352px] flex-1" ariaLabel="核心焦点图表" />
          </Card>

          <Card className="gap-1.5 bg-gradient-to-b from-[#111727]/95 to-[#0b0f1b]/95 px-4 py-3.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-violet-400 shadow-[0_0_10px_#8b6eff]" />
                <h2 className="text-[14.5px] font-extrabold text-white">综合能力榜 · Top 8</h2>
              </div>
              <a href="#capability" className="inline-flex items-center gap-0.5 text-[11.5px] font-bold text-violet-300 hover:underline">
                完整 {cap.models.length} 模型
                <ArrowUpRight className="size-3.5" />
              </a>
            </div>
            <p className="text-[11.5px] text-slate-400">Agent · 代码 · 长上下文 · 数学四维等权 · 点击跳转详情</p>
            <div className="mt-1 flex flex-col gap-1.5">
              {cap.models.slice(0, 8).map((m) => (
                <a
                  key={m.id}
                  href="#capability"
                  className="grid grid-cols-[32px_24px_minmax(0,1fr)_74px_50px] items-center gap-2 rounded-lg border border-slate-400/10 bg-[#070911]/50 px-2.5 py-1.5 transition hover:translate-x-0.5 hover:border-violet-400/50 hover:bg-violet-500/10"
                >
                  <span
                    className={cn(
                      'rounded py-0.5 text-center text-[11px] font-black tabular-nums',
                      m.rank === 1 && 'bg-gradient-to-br from-amber-400 to-amber-500 text-[#090b12]',
                      m.rank === 2 && 'bg-gradient-to-br from-slate-200 to-slate-400 text-[#090b12]',
                      m.rank === 3 && 'bg-gradient-to-br from-orange-400 to-orange-700 text-white',
                      m.rank == null && 'bg-amber-500/15 text-[10px] text-amber-300',
                      m.rank != null && m.rank > 3 && 'bg-slate-400/12 text-slate-300',
                    )}
                  >
                    {m.rank != null ? `#${m.rank}` : '参照'}
                  </span>
                  <ModelIcon name={m.name} org={m.org} size="md" />
                  <div className="min-w-0">
                    <strong className="block truncate text-xs font-bold text-white">{m.name}</strong>
                    <small className="block truncate text-[10px] text-slate-400">
                      {m.org} · {fmtUsd(m.taskCost.index, 4)}/题
                    </small>
                  </div>
                  <span className="h-1.5 overflow-hidden rounded-full bg-slate-400/15">
                    <span
                      className={cn(
                        'block h-full rounded-full bg-gradient-to-r',
                        m.rankStatus === 'time_gate' ? 'from-amber-600 to-amber-400' : 'from-violet-500 to-sky-400',
                      )}
                      style={{ width: `${Math.max(12, Math.min(100, ((m.total - 60) / 22) * 100))}%` }}
                    />
                  </span>
                  <span className="text-right text-[13px] font-black tabular-nums text-white">{fmtNum(m.total, 2)}</span>
                </a>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}
