export const MODEL_PALETTE = [
  '#6338d8', '#0e9478', '#2268d1', '#d97706', '#d9485f',
  '#0891b2', '#7c3aed', '#4f46e5', '#ea580c', '#059669',
  '#b45309', '#be185d', '#334155', '#65a30d', '#2563eb', '#9333ea',
];

export const CAPABILITY_METRICS = {
  total: { label: '综合总分', short: '总分', desc: '四项主维度等权加权总分（0–100）' },
  agent: { label: 'Agent', short: 'Agent', desc: 'GitHub PR 隐藏测试与 CWE 安全修复 pass@1（单题限 30 分钟）' },
  code: { label: '代码', short: '代码', desc: 'AtCoder 竞赛样例评测（ABC / ARC / AGC 分档）' },
  long_context: { label: '长上下文', short: '长上下文', desc: 'RULER 8K–128K 检索、多跳与聚合综合分' },
  math: { label: '数学', short: '数学', desc: 'HMMT 与 ArXivMath 竞赛级数学推理' },
};

export const SERVING_Y_METRICS = {
  usdPerGpuHour: {
    label: '卡时费',
    unit: '$/卡·时',
    direction: '↑ 越高产出越强',
    format: (v) => `$${fmtNum(v, 2)}`,
  },
  outputTpsPerGpu: {
    label: '单卡输出吞吐',
    unit: 'tok/s/卡',
    direction: '↑ 越高越好',
    format: (v) => `${fmtNum(v, 1)}`,
  },
  ttftP90: {
    label: '首字延迟 TTFT P90',
    unit: '秒',
    direction: '↓ 越低越好',
    format: (v) => `${fmtNum(v, 2)} s`,
  },
};

export const SWEEP_METRICS = {
  throughput: { title: '总吞吐', unit: 'token/s', field: 'outputTps', ascending: false, format: (v) => `${fmtNum(v, 1)} tok/s` },
  ttft: { title: '首 Token 延迟', unit: '秒', field: 'ttftSeconds', ascending: true, format: (v) => `${fmtNum(v, 2)} s` },
  decode: { title: '单请求解码', unit: 'tok/s/请求', field: 'requestDecodeTps', ascending: false, format: (v) => `${fmtNum(v, 1)} tok/s` },
  e2e: { title: '端到端时间', unit: '秒', field: 'e2eSeconds', ascending: true, format: (v) => `${fmtNum(v, 2)} s` },
};

export function fmtNum(value, digits = 1) {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function fmtInt(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 }).format(value);
}

export function fmtCompact(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function fmtUsd(value, digits = 2) {
  if (value == null || !Number.isFinite(value)) return '—';
  return `$${value.toFixed(digits)}`;
}

export function fmtPct(ratio, digits = 1) {
  if (ratio == null || !Number.isFinite(ratio)) return '—';
  return `${(ratio * 100).toFixed(digits)}%`;
}

export function fmtDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso);
  return Number.isFinite(d.getTime())
    ? new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeZone: 'UTC' }).format(d)
    : iso;
}

export function capabilityMetricValue(model, metric = 'total') {
  if (metric === 'total') return model.total;
  return model.scores?.[metric] ?? null;
}

export function filterCapabilityModels(models, { query = '', scope = 'all', metric = 'total', sortBy = null, sortDir = 'desc' } = {}) {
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
      const av = key === 'cost' ? a.taskCost?.index : key === 'tokens' ? a.tokens?.index?.output : capabilityMetricValue(a, key);
      const bv = key === 'cost' ? b.taskCost?.index : key === 'tokens' ? b.tokens?.index?.output : capabilityMetricValue(b, key);
      if (av == null) return bv == null ? 0 : 1;
      if (bv == null) return -1;
      return (av - bv) * (sortDir === 'asc' ? 1 : -1) || a.name.localeCompare(b.name, 'en');
    });
}

/**
 * Compute non-dominated Pareto frontier for (lower cost, higher score).
 */
export function computeCostPareto(models, { includeTimeGate = true } = {}) {
  const pool = models
    .filter((m) => (includeTimeGate || m.rankStatus === 'ranked') && m.taskCost?.index > 0 && m.total != null)
    .sort((a, b) => a.taskCost.index - b.taskCost.index || b.total - a.total);
  const frontier = [];
  let bestScore = -Infinity;
  for (const model of pool) {
    if (model.total > bestScore) {
      frontier.push(model);
      bestScore = model.total;
    }
  }
  return frontier;
}

/**
 * Filter AgentX serving curves by hardware tier, engine, mode, specGroup, and query.
 */
export function filterServingCurves(curves, { hardwareTier = 'flagship', engine = 'all', mode = 'all', specGroup = 'all', query = '' } = {}) {
  const needle = query.trim().toLocaleLowerCase();
  return curves.filter((c) => (
    (hardwareTier === 'all' || c.hardwareTier === hardwareTier)
    && (engine === 'all' || c.engine === engine)
    && (mode === 'all' || c.mode === mode)
    && (specGroup === 'all' || c.specGroup === specGroup)
    && `${c.model} ${c.org} ${c.engine}`.toLocaleLowerCase().includes(needle)
  ));
}

/**
 * For each filtered curve, pick the highest measured usdPerGpuHour point with p90Interactivity >= slo.
 * Matches Grafana's strict measured-only SLO ranking (no cross-layout interpolation).
 */
export function computeSloRanking(curves, slo) {
  const rows = [];
  for (const curve of curves) {
    const eligible = curve.points.filter((p) => p.p90Interactivity >= slo && p.usdPerGpuHour != null);
    if (eligible.length === 0) continue;
    eligible.sort((a, b) => b.usdPerGpuHour - a.usdPerGpuHour || b.p90Interactivity - a.p90Interactivity);
    const best = eligible[0];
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
      point: best,
    });
  }
  return rows.sort((a, b) => b.point.usdPerGpuHour - a.point.usdPerGpuHour || a.model.localeCompare(b.model, 'en'));
}

export function isValidCapabilityDataset(payload) {
  if (!payload || !Array.isArray(payload.models) || payload.models.length === 0) return false;
  if (!Array.isArray(payload.dimensions) || payload.dimensions.length !== 4) return false;
  return payload.models.every((m) => (
    typeof m.id === 'string' && m.id.trim() !== ''
    && typeof m.name === 'string' && m.name.trim() !== ''
    && typeof m.total === 'number' && Number.isFinite(m.total)
    && m.scores && typeof m.scores === 'object'
    && m.taskCost && typeof m.taskCost.index === 'number'
    && m.tokens?.index && typeof m.tokens.index.output === 'number'
  ));
}

export function isValidServingDataset(payload) {
  if (!payload || !Array.isArray(payload.curves) || payload.curves.length === 0) return false;
  if (!Array.isArray(payload.hardwareTiers) || !Array.isArray(payload.sloLevels)) return false;
  const tierIds = new Set(payload.hardwareTiers.map((t) => t.id));
  return payload.curves.every((c) => (
    typeof c.id === 'string' && tierIds.has(c.hardwareTier)
    && typeof c.model === 'string' && typeof c.engine === 'string'
    && Array.isArray(c.points) && c.points.length > 0
    && c.points.every((p) => (
      Number.isInteger(p.concurrency) && p.concurrency > 0
      && typeof p.usdPerGpuHour === 'number' && Number.isFinite(p.usdPerGpuHour)
      && typeof p.p90Interactivity === 'number' && Number.isFinite(p.p90Interactivity)
    ))
  ));
}

export function buildSweepView(sweep, metric, query = '') {
  const rows = sweep?.results ?? [];
  const levels = [...new Set(rows.map((r) => r.concurrency))].sort((a, b) => a - b);
  const needle = query.trim().toLocaleLowerCase();
  const field = SWEEP_METRICS[metric].field;
  const groups = new Map();
  for (const row of rows) {
    if (!`${row.engine} ${row.config} ${row.model}`.toLocaleLowerCase().includes(needle)) continue;
    if (!groups.has(row.engine)) {
      groups.set(row.engine, { engine: row.engine, config: row.config, values: new Map() });
    }
    groups.get(row.engine).values.set(row.concurrency, row.metrics?.[field] ?? null);
  }
  const series = [...groups.values()].sort((a, b) => a.engine.localeCompare(b.engine, 'en'));
  return { levels, series };
}
