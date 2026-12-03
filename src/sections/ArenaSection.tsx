import { useMemo, useState } from 'react';
import type { ChartConfiguration } from 'chart.js';
import { ExternalLink } from 'lucide-react';
import { ChartCanvas } from '@/components/ChartCanvas';
import { FilterSelect } from '@/components/FilterSelect';
import { ModelIdentity, ToneBadge } from '@/components/ModelIdentity';
import { SearchInput } from '@/components/SearchInput';
import { SectionHeader } from '@/components/SectionHeader';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { classifyModelAccess, filterArenaModels } from '@/lib/arena-data';
import { CHART_THEME, barIconsPlugin, darkTooltip, preloadModelIcons } from '@/lib/chart-kit';
import { fmtDate, fmtInt, fmtNum } from '@/lib/data-model';
import type { AccessType, ArenaDataset } from '@/lib/types';

const ACCESS_COLORS: Record<AccessType, string> = {
  'open-weight': '#10d9a3',
  proprietary: '#8b6eff',
  unknown: '#697796',
};

const SELF_TESTED_TOKENS = ['kimi', 'deepseek', 'glm5', 'minimax', 'mimo', 'qwen3', 'mistral', 'step', 'ling', 'ernie'];

function matchesSelfTested(arenaName: string): boolean {
  const norm = arenaName.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return SELF_TESTED_TOKENS.some((tok) => norm.includes(tok));
}

export function ArenaSection({ payload }: { payload: ArenaDataset | null }) {
  const [query, setQuery] = useState('');
  const [access, setAccess] = useState('open-weight');
  const [limit, setLimit] = useState('30');

  const rows = useMemo(
    () => (payload ? filterArenaModels(payload.models, { query, access }) : []),
    [access, payload, query],
  );
  const top15 = useMemo(() => rows.slice(0, 15), [rows]);
  const visibleRows = useMemo(
    () => (limit === 'all' ? rows : rows.slice(0, Number(limit))),
    [limit, rows],
  );

  const chartConfig = useMemo<ChartConfiguration | null>(() => {
    if (top15.length === 0) return null;
    preloadModelIcons(top15.map((m) => ({ name: m.name, org: m.organization })));
    const colors = top15.map((m) => ACCESS_COLORS[classifyModelAccess(m)]);
    const min = Math.floor(Math.min(...top15.map((m) => m.ratingLower)) / 10) * 10 - 10;
    const max = Math.ceil(Math.max(...top15.map((m) => m.ratingUpper)) / 10) * 10 + 10;

    return {
      type: 'bar',
      data: {
        labels: top15.map((m) => `#${m.rank} ${m.name}`),
        datasets: [
          {
            data: top15.map((m) => [m.ratingLower, m.ratingUpper]),
            backgroundColor: colors,
            barThickness: 4.5,
            borderRadius: 3,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: darkTooltip({
            displayColors: false,
            callbacks: {
              title: ([it]) => top15[it.dataIndex].name,
              label: (it) => {
                const m = top15[it.dataIndex];
                return `评分 ${fmtNum(m.rating, 1)} · 95% 区间 ${fmtNum(m.ratingLower, 1)}–${fmtNum(m.ratingUpper, 1)} · ${fmtInt(m.votes)} 票`;
              },
            },
          }),
        },
        scales: {
          x: { type: 'linear', min, max, grid: { color: CHART_THEME.grid }, border: { display: false }, ticks: { color: CHART_THEME.tick, font: { size: 11 } } },
          y: { grid: { display: false }, border: { display: false }, ticks: { color: CHART_THEME.label, font: { size: 11 }, autoSkip: false, padding: 26 } },
        },
      },
      plugins: [
        barIconsPlugin('arenaBarIcons', (i) => {
          const m = top15[i];
          return m ? { name: m.name, org: m.organization, ring: colors[i] } : null;
        }, { radius: 8.5, offset: 13 }),
        {
          id: 'arenaDots',
          afterDatasetsDraw(inst) {
            const bars = inst.getDatasetMeta(0).data;
            const xScale = inst.scales.x;
            const ctx = inst.ctx;
            ctx.save();
            top15.forEach((m, i) => {
              ctx.beginPath();
              ctx.arc(xScale.getPixelForValue(m.rating), bars[i].y, 5, 0, Math.PI * 2);
              ctx.fillStyle = colors[i];
              ctx.fill();
              ctx.lineWidth = 2;
              ctx.strokeStyle = '#0c101d';
              ctx.stroke();
            });
            ctx.restore();
          },
        },
      ],
    };
  }, [top15]);

  const hasAccess = (kind: AccessType) => top15.some((m) => classifyModelAccess(m) === kind);

  return (
    <section id="arena" aria-labelledby="arena-title" className="mb-14 scroll-mt-[72px]">
      <SectionHeader
        index="05 / EXTERNAL REFERENCE"
        title="Arena 文本偏好参照"
        titleId="arena-title"
        description="来自 Arena 官方数据集的匿名人类偏好评分（Style Control），默认筛选开放权重条目并标注与本站自测重合的模型。"
      />

      <Card className="gap-0 overflow-hidden bg-gradient-to-b from-[#111727]/95 to-[#0d121f]/95 py-0">
        {payload ? (
          <>
            <div className="flex flex-wrap items-center gap-2.5 border-b border-border/70 bg-[#141b2d]/75 px-4 py-2.5">
              <SearchInput value={query} onChange={setQuery} placeholder="搜索模型或机构…" ariaLabel="搜索模型或机构" />
              <FilterSelect
                label="范围"
                value={access}
                onValueChange={setAccess}
                widthClass="min-w-[116px]"
                options={[
                  { value: 'open-weight', label: '开放权重' },
                  { value: 'proprietary', label: '闭源参照' },
                  { value: 'all', label: '全部条目' },
                ]}
              />
              <FilterSelect
                label="显示"
                value={limit}
                onValueChange={setLimit}
                widthClass="min-w-[92px]"
                options={[
                  { value: '30', label: '30 行' },
                  { value: '100', label: '100 行' },
                  { value: 'all', label: '全部' },
                ]}
              />
              <span className="ml-auto text-[11.5px] font-semibold tabular-nums text-slate-400">
                {visibleRows.length} / {rows.length} 条结果
              </span>
            </div>

            {rows.length > 0 ? (
              <>
                <div className="flex flex-wrap gap-x-4 gap-y-2 px-4 pt-3 text-[11px] text-slate-400">
                  {hasAccess('open-weight') ? (
                    <span className="inline-flex items-center gap-1.5"><i className="inline-block h-1.5 w-3 rounded bg-emerald-400" />开放权重</span>
                  ) : null}
                  {hasAccess('proprietary') ? (
                    <span className="inline-flex items-center gap-1.5"><i className="inline-block h-1.5 w-3 rounded bg-violet-400" />闭源参照</span>
                  ) : null}
                  {hasAccess('unknown') ? (
                    <span className="inline-flex items-center gap-1.5"><i className="inline-block h-1.5 w-3 rounded bg-slate-500" />许可待确认</span>
                  ) : null}
                  <span>圆点：评分 · 横条：95% 置信区间（展示前 15 条）</span>
                </div>
                <div className="p-4">
                  <ChartCanvas config={chartConfig} className="h-[430px]" ariaLabel="Arena 评分与 95% 置信区间" />
                </div>

                <ScrollArea className="h-[440px] w-full border-t border-border/60">
                  <Table>
                    <TableHeader className="sticky top-0 z-10 bg-[#131a2c]">
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead className="text-[11px] font-bold text-slate-400">总榜</TableHead>
                        <TableHead className="text-[11px] font-bold text-slate-400">模型 / 机构</TableHead>
                        <TableHead className="text-right text-[11px] font-bold text-slate-400">评分</TableHead>
                        <TableHead className="text-right text-[11px] font-bold text-slate-400">95% 区间</TableHead>
                        <TableHead className="text-right text-[11px] font-bold text-slate-400">投票数</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {visibleRows.map((model) => {
                        const accessType = classifyModelAccess(model);
                        const selfBadge = accessType === 'open-weight' && matchesSelfTested(model.name)
                          ? <ToneBadge tone="emerald">已自测族</ToneBadge>
                          : null;
                        const sub = [model.organization, model.license, accessType === 'unknown' ? '许可待确认' : ''].filter(Boolean).join(' · ');
                        return (
                          <TableRow key={model.rank} className="border-border/50 hover:bg-violet-500/8">
                            <TableCell className="font-extrabold tabular-nums text-violet-300">#{model.rank}</TableCell>
                            <TableCell><ModelIdentity name={model.name} org={model.organization} secondary={sub} badge={selfBadge} /></TableCell>
                            <TableCell className="text-right font-extrabold tabular-nums text-white">{fmtNum(model.rating, 1)}</TableCell>
                            <TableCell className="text-right tabular-nums text-slate-300">
                              {fmtNum(model.ratingLower, 1)}–{fmtNum(model.ratingUpper, 1)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-slate-300">{fmtInt(model.votes)}</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </>
            ) : (
              <p className="py-8 text-center text-xs text-slate-400">当前条件没有匹配的模型。</p>
            )}
          </>
        ) : (
          <p className="py-8 text-center text-xs text-slate-400">Arena 快照加载失败。</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-[#0a0e18]/75 px-4 py-2.5 text-[11.5px] text-slate-400">
          <span>
            {payload ? `Arena Text Arena · 更新 ${fmtDate(payload.source.publishedAt)} · CC BY 4.0` : 'Arena Text Arena · CC BY 4.0'}
          </span>
          <a
            href={payload?.source.datasetUrl ?? 'https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset'}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-bold text-violet-300 hover:underline"
          >
            原始数据集
            <ExternalLink className="size-3" />
          </a>
        </div>
      </Card>
    </section>
  );
}
