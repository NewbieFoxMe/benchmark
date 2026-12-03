import type {
  CapabilityDataset,
  CapabilityDim,
  CapabilityModel,
  EngineSweep,
  ServingCurve,
  ServingDataset,
  ServingYMetric,
  SloRankingRow,
  SweepMetric,
} from './types.ts';

export const MODEL_PALETTE = [
  '#8b6eff', '#10d9a3', '#38bdf8', '#f59e0b', '#fb587a',
  '#2dd4bf', '#a78bfa', '#60a5fa', '#fb923c', '#34d399',
  '#facc15', '#f472b6', '#818cf8', '#a3e635', '#e879f9', '#f87171',
];

export const CAPABILITY_METRICS: Record<CapabilityDim, { label: string; short: string; desc: string }> = {
  total: { label: '综合总分', short: '总分', desc: '四项主维度综合得分（0–100）' },
  agent: { label: 'Agent', short: 'Agent', desc: '复杂多轮工具调用与工程任务表现' },
  code: { label: '代码', short: '代码', desc: '算法与程序代码生成求解表现' },
  long_context: { label: '长上下文', short: '长上下文', desc: '长文本检索、理解与多跳聚合表现' },
  math: { label: '数学', short: '数学', desc: '高难度数学推理求解表现' },
};

export const SERVING_Y_METRICS: Record<
  ServingYMetric,
  { label: string; unit: string; direction: string; format: (v: number) => string }
> = {
  usdPerGpuHour: { label: '卡时费', unit: '$/卡·时', direction: '↑ 越高产出越强', format: (v) => `$${fmtNum(v, 2)}` },
  outputTpsPerGpu: { label: '单卡输出吞吐', unit: 'tok/s/卡', direction: '↑ 越高越好', format: (v) => fmtNum(v, 1) },
  ttftP90: { label: '首字延迟 TTFT P90', unit: '秒', direction: '↓ 越低越好', format: (v) => `${fmtNum(v, 2)} s` },
};

export const SWEEP_METRICS: Record<
  SweepMetric,
  { title: string; unit: string; field: keyof EngineSweep['results'][number]['metrics']; ascending: boolean; format: (v: number) => string }
> = {
  throughput: { title: '总吞吐', unit: 'token/s', field: 'outputTps', ascending: false, format: (v) => `${fmtNum(v, 1)} tok/s` },
  ttft: { title: '首 Token 延迟', unit: '秒', field: 'ttftSeconds', ascending: true, format: (v) => `${fmtNum(v, 2)} s` },
  decode: { title: '单请求解码', unit: 'tok/s/请求', field: 'requestDecodeTps', ascending: false, format: (v) => `${fmtNum(v, 1)} tok/s` },
  e2e: { title: '端到端时间', unit: '秒', field: 'e2eSeconds', ascending: true, format: (v) => `${fmtNum(v, 2)} s` },
};

export function fmtNum(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

export function fmtInt(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 }).format(value);
}

export function fmtCompact(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function fmtUsd(value: number | null | undefined, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `$${value.toFixed(digits)}`;
}

export function fmtPct(ratio: number | null | undefined, digits = 1): string {
  if (ratio == null || !Number.isFinite(ratio)) return '—';
  return `${(ratio * 100).toFixed(digits)}%`;
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return Number.isFinite(d.getTime())
    ? new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeZone: 'UTC' }).format(d)
    : iso;
}

export function capabilityMetricValue(model: CapabilityModel, metric: CapabilityDim = 'total'): number | null {
  if (metric === 'total') return model.total;
  return model.scores?.[metric] ?? null;
}

export function filterCapabilityModels(
  models: CapabilityModel[],
  {
    query = '',
    scope = 'all',
    metric = 'total' as CapabilityDim,
    sortBy = null as string | null,
    sortDir = 'desc' as 'asc' | 'desc',
  } = {},
): CapabilityModel[] {
  const needle = query.trim().toLocaleLowerCase();
  const key = sortBy ?? metric;
  return models
    .filter((m) => (
      (scope === 'all' || (scope === 'ranked' && m.rankStatus === 'ranked') || (scope === 'time_gate' && m.rankStatus === 'time_gate'))
      && `${m.name} ${m.org} ${m.engine} ${m.precision}`.toLocaleLowerCase().includes(needle)
    ))
    .sort((a, b) => {
      if (key === 'name') {
        return a.name.localeCompare(b.name, 'en') * (sortDir === 'asc' ? 1 : -1);
      }
      const av = key === 'cost' ? a.taskCost?.index : key === 'tokens' ? a.tokens?.index?.output : capabilityMetricValue(a, key as CapabilityDim);
      const bv = key === 'cost' ? b.taskCost?.index : key === 'tokens' ? b.tokens?.index?.output : capabilityMetricValue(b, key as CapabilityDim);
      if (av == null) return bv == null ? 0 : 1;
      if (bv == null) return -1;
      return (av - bv) * (sortDir === 'asc' ? 1 : -1) || a.name.localeCompare(b.name, 'en');
    });
}

export function computeCostPareto(models: CapabilityModel[], { includeTimeGate = true } = {}): CapabilityModel[] {
  const pool = models
    .filter((m) => (includeTimeGate || m.rankStatus === 'ranked') && m.taskCost?.index > 0 && m.total != null)
    .sort((a, b) => a.taskCost.index - b.taskCost.index || b.total - a.total);
  const frontier: CapabilityModel[] = [];
  let bestScore = -Infinity;
  for (const model of pool) {
    if (model.total > bestScore) {
      frontier.push(model);
      bestScore = model.total;
    }
  }
  return frontier;
}

export function filterServingCurves(
  curves: ServingCurve[],
  { hardwareTier = 'flagship', engine = 'all', mode = 'all', specGroup = 'all', query = '' } = {},
): ServingCurve[] {
  const needle = query.trim().toLocaleLowerCase();
  return curves.filter((c) => (
    (hardwareTier === 'all' || c.hardwareTier === hardwareTier)
    && (engine === 'all' || c.engine === engine)
    && (mode === 'all' || c.mode === mode)
    && (specGroup === 'all' || c.specGroup === specGroup)
    && `${c.model} ${c.org} ${c.engine}`.toLocaleLowerCase().includes(needle)
  ));
}

export function computeSloRanking(curves: ServingCurve[], slo: number): SloRankingRow[] {
  const rows: SloRankingRow[] = [];
  for (const curve of curves) {
    const eligible = curve.points.filter((p) => p.p90Interactivity >= slo && p.usdPerGpuHour != null);
    if (eligible.length === 0) continue;
    eligible.sort((a, b) => b.usdPerGpuHour - a.usdPerGpuHour || b.p90Interactivity - a.p90Interactivity);
    rows.push({
      curveId: curve.id,
      modelId: curve.modelId,
      model: curve.model,
      org: curve.org,
      hardwareTier: curve.hardwareTier,
      engine: curve.engine,
      mode: curve.mode,
      specGroup: curve.specGroup,
      measuredDate: curve.measuredDate,
      priceAsOf: curve.priceAsOf,
      point: eligible[0],
    });
  }
  return rows.sort((a, b) => b.point.usdPerGpuHour - a.point.usdPerGpuHour || a.model.localeCompare(b.model, 'en'));
}

export function isValidCapabilityDataset(payload: unknown): payload is CapabilityDataset {
  const p = payload as CapabilityDataset | null;
  if (!p || !Array.isArray(p.models) || p.models.length === 0) return false;
  if (!Array.isArray(p.dimensions) || p.dimensions.length !== 4) return false;
  return p.models.every((m) => (
    typeof m.id === 'string' && m.id.trim() !== ''
    && typeof m.name === 'string' && m.name.trim() !== ''
    && typeof m.total === 'number' && Number.isFinite(m.total)
    && m.scores && typeof m.scores === 'object'
    && m.taskCost && typeof m.taskCost.index === 'number'
    && m.tokens?.index && typeof m.tokens.index.output === 'number'
  ));
}

export function isValidServingDataset(payload: unknown): payload is ServingDataset {
  const p = payload as ServingDataset | null;
  if (!p || !Array.isArray(p.curves) || p.curves.length === 0) return false;
  if (!Array.isArray(p.hardwareTiers) || !Array.isArray(p.sloLevels)) return false;
  const tierIds = new Set(p.hardwareTiers.map((t) => t.id));
  return p.curves.every((c) => (
    typeof c.id === 'string' && tierIds.has(c.hardwareTier)
    && typeof c.model === 'string' && typeof c.engine === 'string'
    && Array.isArray(c.points) && c.points.length > 0
    && c.points.every((pt) => (
      Number.isInteger(pt.concurrency) && pt.concurrency > 0
      && typeof pt.usdPerGpuHour === 'number' && Number.isFinite(pt.usdPerGpuHour)
      && typeof pt.p90Interactivity === 'number' && Number.isFinite(pt.p90Interactivity)
    ))
  ));
}

export function buildSweepView(sweep: EngineSweep, metric: SweepMetric, query = '') {
  const rows = sweep?.results ?? [];
  const levels = [...new Set(rows.map((r) => r.concurrency))].sort((a, b) => a - b);
  const needle = query.trim().toLocaleLowerCase();
  const field = SWEEP_METRICS[metric].field;
  const groups = new Map<string, { engine: string; config: string; values: Map<number, number | null> }>();
  for (const row of rows) {
    if (!`${row.engine} ${row.config} ${row.model}`.toLocaleLowerCase().includes(needle)) continue;
    if (!groups.has(row.engine)) {
      groups.set(row.engine, { engine: row.engine, config: row.config, values: new Map() });
    }
    groups.get(row.engine)!.values.set(row.concurrency, row.metrics?.[field] ?? null);
  }
  const series = [...groups.values()].sort((a, b) => a.engine.localeCompare(b.engine, 'en'));
  return { levels, series };
}
