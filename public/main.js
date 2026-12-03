import { initArena } from './arena.js';
import { initCapability } from './capability.js';
import {
  MODEL_PALETTE,
  computeCostPareto,
  computeSloRanking,
  filterServingCurves,
  fmtDate,
  fmtInt,
  fmtNum,
  fmtPct,
  fmtUsd,
  isValidCapabilityDataset,
  isValidServingDataset,
} from './data-model.js';
import { inlineValuePlugin } from './dom.js';
import { initEconomics } from './economics.js';
import { initFun } from './fun.js';
import { initServing } from './serving.js';

const Chart = window.Chart;

function setupScrollSpy() {
  const navLinks = [...document.querySelectorAll('.site-nav a')];
  const sections = navLinks
    .map((a) => document.querySelector(a.getAttribute('href')))
    .filter(Boolean);
  if (!('IntersectionObserver' in window) || sections.length === 0) return;

  const observer = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((e) => e.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      const id = `#${visible.target.id}`;
      navLinks.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === id));
    },
    { rootMargin: '-20% 0px -65% 0px', threshold: [0.05, 0.25, 0.5] },
  );
  sections.forEach((s) => observer.observe(s));
}

function renderOverview(cap, srv) {
  document.querySelector('#header-updated').textContent = `更新 ${fmtDate(srv.publishedAt)}`;

  // KPI 1: Top capability model
  const topCap = cap.models.find((m) => m.rank === 1) ?? cap.models[0];
  document.querySelector('#kpi-cap-val').textContent = fmtNum(topCap.total, 2);
  document.querySelector('#kpi-cap-name').textContent = topCap.name;
  document.querySelector('#kpi-cap-note').textContent = `95% CI ${fmtNum(topCap.ciLow, 1)}–${fmtNum(topCap.ciHigh, 1)} · 排名池 ${cap.models.filter((m) => m.rankStatus === 'ranked').length} / 全部 ${cap.models.length}`;

  // KPI 2: Best value ranked model (highest score/cost in ranked pool, i.e. DeepSeek V4.1 Flash)
  const rankedFrontier = computeCostPareto(cap.models, { includeTimeGate: false });
  const bestVal = rankedFrontier.find((m) => m.total >= 78) ?? rankedFrontier[0];
  document.querySelector('#kpi-value-val').textContent = `${fmtUsd(bestVal.taskCost.index, 4)}`;
  document.querySelector('#kpi-value-name').textContent = bestVal.name;
  document.querySelector('#kpi-value-note').textContent = `总分 ${fmtNum(bestVal.total, 2)} · 每题成本最低参照 ${cap.models.reduce((a, b) => (a.taskCost.index < b.taskCost.index ? a : b)).name}`;

  // KPI 3: Top GPU-hour revenue at SLO 30 on flagship tier
  const flagshipCurves = filterServingCurves(srv.curves, { hardwareTier: 'flagship' });
  const slo30 = computeSloRanking(flagshipCurves, 30);
  const topCost = slo30[0];
  if (topCost) {
    document.querySelector('#kpi-cost-val').textContent = `${fmtUsd(topCost.point.usdPerGpuHour, 2)} / 卡·时`;
    document.querySelector('#kpi-cost-name').textContent = `${topCost.model} (${topCost.engine})`;
    document.querySelector('#kpi-cost-note').textContent = `旗舰节点 · P90 ${fmtNum(topCost.point.p90Interactivity, 1)} tok/s · C${topCost.point.concurrency}`;
  }

  // KPI 4: Peak per-GPU output throughput across all flagship points
  let peakPt = null;
  let peakCurve = null;
  for (const c of flagshipCurves) {
    for (const p of c.points) {
      if (!peakPt || (p.outputTpsPerGpu ?? 0) > (peakPt.outputTpsPerGpu ?? 0)) {
        peakPt = p;
        peakCurve = c;
      }
    }
  }
  if (peakPt) {
    document.querySelector('#kpi-tps-val').textContent = `${fmtInt(peakPt.outputTpsPerGpu)} tok/s`;
    document.querySelector('#kpi-tps-name').textContent = `${peakCurve.model} (${peakCurve.engine})`;
    document.querySelector('#kpi-tps-note').textContent = `单卡输出 · 缓存命中 ${fmtPct(peakPt.cacheHitRatio, 1)} · C${peakPt.concurrency}`;
  }

  // KPI 5: Coverage summary
  const uniqueModels = new Set([...cap.models.map((m) => m.id), ...srv.curves.map((c) => c.modelId)]);
  const totalPts = srv.curves.reduce((sum, c) => sum + c.points.length, 0);
  document.querySelector('#kpi-cov-val').textContent = `${uniqueModels.size} 模型`;
  document.querySelector('#kpi-cov-name').textContent = `${cap.models.length} 能力评测 · ${srv.curves.length} 条曲线`;
  document.querySelector('#kpi-cov-note').textContent = `${totalPts} 个有效测点 · ${srv.hardwareTiers.length} 档算力 · ${cap.funQuestions.length} 道检测题`;

  if (!Chart) return;
  renderMiniPareto(cap);
  renderMiniServing(flagshipCurves, slo30);
  renderMiniCapability(cap);
}

function renderMiniPareto(cap) {
  const frontier = computeCostPareto(cap.models, { includeTimeGate: true });
  const fIds = new Set(frontier.map((m) => m.id));
  new Chart(document.querySelector('#mini-pareto'), {
    type: 'scatter',
    data: {
      datasets: [
        {
          label: '前沿',
          data: frontier.map((m) => ({ x: m.taskCost.index, y: m.total })),
          showLine: true,
          borderColor: '#0e9478',
          borderWidth: 1.8,
          borderDash: [4, 3],
          pointRadius: 0,
        },
        {
          label: '模型',
          data: cap.models.map((m) => ({ x: m.taskCost.index, y: m.total, m })),
          backgroundColor: cap.models.map((m) => (fIds.has(m.id) ? '#0e9478' : m.rankStatus === 'time_gate' ? '#d97706' : '#6338d8')),
          borderColor: '#fff',
          borderWidth: 1.2,
          pointRadius: cap.models.map((m) => (fIds.has(m.id) ? 5.5 : 4)),
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          displayColors: false,
          callbacks: {
            label: (it) => {
              const m = it.raw?.m;
              return m ? `${m.name}: ${fmtNum(m.total, 1)} 分 · ${fmtUsd(m.taskCost.index, 4)}/题` : '';
            },
          },
        },
      },
      scales: {
        x: { type: 'logarithmic', min: 0.008, max: 1.2, grid: { color: '#eef0f6' }, border: { display: false }, ticks: { color: '#7d8597', font: { size: 9.5 }, callback: (v) => ([0.01, 0.05, 0.1, 0.5, 1].includes(v) ? `$${v}` : '') } },
        y: { min: 65, max: 82, grid: { color: '#eef0f6' }, border: { display: false }, ticks: { color: '#7d8597', font: { size: 9.5 }, stepSize: 5 } },
      },
    },
  });
}

function renderMiniServing(flagshipCurves, slo30) {
  const seenModels = new Set();
  const topCurves = [];
  for (const r of slo30) {
    if (seenModels.has(r.model)) continue;
    const c = flagshipCurves.find((x) => x.id === r.curveId);
    if (c && c.points.length >= 2) {
      seenModels.add(r.model);
      topCurves.push(c);
    }
    if (topCurves.length >= 6) break;
  }

  new Chart(document.querySelector('#mini-serving'), {
    type: 'scatter',
    data: {
      datasets: topCurves.map((c, idx) => ({
        label: c.model,
        data: [...c.points]
          .filter((p) => p.cacheHitRatio == null || p.cacheHitRatio >= 0.7)
          .sort((a, b) => a.p90Interactivity - b.p90Interactivity)
          .map((p) => ({ x: p.p90Interactivity, y: p.usdPerGpuHour })),
        showLine: true,
        borderColor: MODEL_PALETTE[idx % MODEL_PALETTE.length],
        backgroundColor: MODEL_PALETTE[idx % MODEL_PALETTE.length],
        borderWidth: 2,
        pointRadius: 2.5,
        tension: 0.2,
      })),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, padding: 6, font: { size: 9.5 }, color: '#485063' } },
      },
      scales: {
        x: { type: 'logarithmic', min: 15, max: 900, grid: { color: '#eef0f6' }, border: { display: false }, ticks: { color: '#7d8597', font: { size: 9.5 }, callback: (v) => ([20, 30, 50, 100, 200, 500].includes(Number(v)) ? String(v) : '') } },
        y: { beginAtZero: true, grid: { color: '#eef0f6' }, border: { display: false }, ticks: { color: '#7d8597', font: { size: 9.5 }, callback: (v) => `$${v}` } },
      },
    },
  });
}

function renderMiniCapability(cap) {
  const top = cap.models.slice(0, 8);
  new Chart(document.querySelector('#mini-capability'), {
    type: 'bar',
    data: {
      labels: top.map((m) => m.name),
      datasets: [{
        data: top.map((m) => m.total),
        backgroundColor: top.map((m) => (m.rankStatus === 'time_gate' ? '#d97706cc' : '#6338d8cc')),
        borderRadius: 3,
        barThickness: 13,
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      layout: { padding: { right: 34 } },
      plugins: { legend: { display: false } },
      scales: {
        x: { min: 60, max: 85, grid: { color: '#eef0f6' }, border: { display: false }, ticks: { color: '#7d8597', font: { size: 9.5 } } },
        y: { grid: { display: false }, border: { display: false }, ticks: { color: '#1e2230', font: { size: 9.5 }, autoSkip: false } },
      },
    },
    plugins: [inlineValuePlugin('miniCapVals', (v) => fmtNum(v, 1))],
  });
}

async function fetchJson(url) {
  const resp = await fetch(url, { cache: 'no-store' });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${url}`);
  return resp.json();
}

setupScrollSpy();

const [capRes, srvRes, arenaRes] = await Promise.allSettled([
  fetchJson('/data/capability.json'),
  fetchJson('/data/serving.json'),
  fetchJson('/data/arena-text.json'),
]);

const capData = capRes.status === 'fulfilled' && isValidCapabilityDataset(capRes.value) ? capRes.value : null;
const srvData = srvRes.status === 'fulfilled' && isValidServingDataset(srvRes.value) ? srvRes.value : null;

if (capData && srvData) {
  renderOverview(capData, srvData);
} else {
  document.querySelector('#header-updated').textContent = '数据加载异常';
}
if (capData) {
  initCapability(capData, Chart);
  initEconomics(capData, Chart);
  initFun(capData);
}
if (srvData) {
  initServing(srvData, Chart);
}
if (arenaRes.status === 'fulfilled') {
  const selfTokens = ['kimi', 'deepseek', 'glm5', 'minimax', 'mimo', 'qwen3', 'mistral', 'step', 'ling', 'ernie'];
  initArena(arenaRes.value, Chart, selfTokens);
} else {
  document.querySelector('#arena-empty').textContent = 'Arena 快照加载失败。';
}
