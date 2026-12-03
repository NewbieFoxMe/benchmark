import {
  CHART_THEME,
  darkTooltip,
  registerChartIconRedraw,
  scatterLogoPlugin,
} from './chart-kit.js';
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
} from './data-model.js';
import { badgeEl, el, iconEl } from './dom.js';

const LOG_TICKS = new Set([0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1]);

function buildPodiumCard(container, { role, badge, badgeVariant, model, org, sub, value, unit, pills, href, linkText }) {
  const top = el('div', 'podium-top');
  top.append(el('span', 'podium-role', role), badgeEl(badge, badgeVariant));

  const head = el('div', 'podium-head');
  const ic = iconEl(model, org, 42);
  if (ic) head.append(ic);
  const titleWrap = el('div', 'podium-model');
  titleWrap.append(el('h2', '', model), el('span', '', sub));
  const link = el('a', 'podium-link', linkText);
  link.href = href;
  head.append(titleWrap, link);

  const metric = el('div', 'podium-metric');
  metric.append(el('strong', '', value), el('small', '', unit));

  const pillRow = el('div', 'podium-pills');
  for (const [k, v] of pills) {
    const p = el('span', 'podium-pill');
    p.append(document.createTextNode(`${k} `), el('b', '', v));
    pillRow.append(p);
  }
  container.replaceChildren(top, head, metric, pillRow);
}

export function renderHeroOverview(cap, srv, Chart) {
  document.querySelector('#header-updated').textContent = `更新 ${fmtDate(srv.publishedAt)}`;

  const flagshipCurves = filterServingCurves(srv.curves, { hardwareTier: 'flagship' });
  const slo30 = computeSloRanking(flagshipCurves, 30);
  const uniqueModels = new Set([...cap.models.map((m) => m.id), ...srv.curves.map((c) => c.modelId)]);

  const strip = document.querySelector('#hero-strip');
  const newModels = [...new Map(srv.curves.filter((c) => c.measuredDate >= '2026-12-01').map((c) => [c.model, c])).values()];
  const covSummary = document.querySelector('#hero-cov-summary');
  covSummary.textContent = `${uniqueModels.size} 模型 · ${cap.models.length} 能力与鹈鹕 · ${srv.curves.length} 条曲线`;
  for (const c of newModels) {
    const chip = el('a', 'hero-new-chip');
    chip.href = '#serving';
    const ic = iconEl(c.model, c.org, 16);
    if (ic) chip.append(ic);
    chip.append(document.createTextNode(c.model));
    strip.insertBefore(chip, covSummary);
  }

  const topCap = cap.models.find((m) => m.rank === 1) ?? cap.models[0];
  buildPodiumCard(document.querySelector('#podium-cap'), {
    role: '🏆 综合能力榜首',
    badge: 'T1* · 排名池 #1',
    badgeVariant: 'indigo',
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
    linkText: '能力榜 ↘',
  });

  const topCost = slo30[0];
  const dsCap = cap.models.find((m) => m.id === topCost?.modelId) ?? cap.models[1];
  let peakTps = 0;
  for (const c of flagshipCurves) {
    for (const p of c.points) peakTps = Math.max(peakTps, p.outputTpsPerGpu ?? 0);
  }
  buildPodiumCard(document.querySelector('#podium-srv'), {
    role: '⚡ 自部署产出王 · 排名池最佳能效',
    badge: 'SLO ≥ 30 #1',
    badgeVariant: 'emerald',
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
    linkText: '卡时费 ↘',
  });

  const cheapest = cap.models.reduce((a, b) => (a.taskCost.index < b.taskCost.index ? a : b));
  const costRatio = Math.round(topCap.taskCost.index / cheapest.taskCost.index);
  buildPodiumCard(document.querySelector('#podium-val'), {
    role: '💎 极致成本前沿起点',
    badge: '时间门槛参照',
    badgeVariant: 'amber',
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
    linkText: '成本前沿 ↘',
  });

  const rankList = document.querySelector('#hero-rank-list');
  const frag = document.createDocumentFragment();
  for (const m of cap.models.slice(0, 8)) {
    const row = el('a', 'hero-rank-row');
    row.href = '#capability';
    const medalClass = m.rank === 1 ? 'r1' : m.rank === 2 ? 'r2' : m.rank === 3 ? 'r3' : m.rank == null ? 'rtg' : '';
    const medal = el('span', `rank-medal ${medalClass}`, m.rank != null ? `#${m.rank}` : '参照');
    const ic = iconEl(m.name, m.org, 24) ?? el('span', 'model-icon-fallback', m.name[0]);
    const name = el('div', 'hero-rank-name');
    name.append(el('strong', '', m.name), el('small', '', `${m.org} · ${fmtUsd(m.taskCost.index, 4)}/题`));
    const bar = el('div', `hero-rank-bar${m.rankStatus === 'time_gate' ? ' tg' : ''}`);
    const fill = el('i');
    fill.style.width = `${Math.max(12, Math.min(100, ((m.total - 60) / 22) * 100))}%`;
    bar.append(fill);
    row.append(medal, ic, name, bar, el('span', 'hero-rank-score', fmtNum(m.total, 2)));
    frag.append(row);
  }
  rankList.replaceChildren(frag);

  if (!Chart) return;
  let stageChart = null;
  const stageBtns = [...document.querySelectorAll('#hero-stage-tabs button')];
  const stageTitle = document.querySelector('#hero-stage-title');
  const stageSub = document.querySelector('#hero-stage-sub');
  const stageDot = document.querySelector('#hero-stage-dot');

  function renderStage(mode) {
    stageChart?.destroy();
    if (mode === 'pareto') {
      stageTitle.textContent = '能力总分 vs 每题成本 · 厂商全景图';
      stageSub.textContent = '越靠左上性价比越高 · 翡翠虚线为 Pareto 前沿 · 节点直接展示模型厂商图标';
      stageDot.style.background = '#10d9a3';
      stageDot.style.color = '#10d9a3';
      const frontier = computeCostPareto(cap.models, { includeTimeGate: true });
      const fIds = new Set(frontier.map((m) => m.id));
      stageChart = registerChartIconRedraw(new Chart(document.querySelector('#hero-stage-chart'), {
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
                title: ([it]) => it.raw?.m?.name ?? '',
                label: (it) => {
                  const m = it.raw?.m;
                  return m ? [`能力总分：${fmtNum(m.total, 2)}`, `每题成本：${fmtUsd(m.taskCost.index, 4)}`, `机构：${m.org}`] : '';
                },
              },
            }),
          },
          scales: {
            x: {
              type: 'logarithmic', min: 0.0075, max: 1.35,
              grid: { color: CHART_THEME.grid }, border: { display: false },
              ticks: { color: CHART_THEME.tick, font: { size: 10.5 }, callback: (v) => (LOG_TICKS.has(Number(v)) ? `$${v}` : '') },
            },
            y: {
              min: 65, max: 82.5,
              grid: { color: CHART_THEME.grid }, border: { display: false },
              ticks: { color: CHART_THEME.tick, font: { size: 10.5 }, stepSize: 5 },
            },
          },
        },
        plugins: [scatterLogoPlugin('heroParetoIcons', (ds, dsIdx, idx) => {
          if (dsIdx !== 1) return null;
          const m = ds.data[idx]?.m;
          if (!m) return null;
          return { name: m.name, org: m.org, frontier: fIds.has(m.id), ring: fIds.has(m.id) ? '#10d9a3' : m.rankStatus === 'time_gate' ? '#f59e0b' : '#8b6eff' };
        })],
      }));
      return;
    }

    stageTitle.textContent = '旗舰节点 · 卡时费 vs 交互速度 Top 6';
    stageSub.textContent = '纵轴 $/卡·时 · 横轴 P90 交互速度（对数刻度）· 悬停单条曲线自动高亮';
    stageDot.style.background = '#38bdf8';
    stageDot.style.color = '#38bdf8';
    const seen = new Set();
    const topCurves = [];
    for (const r of slo30) {
      if (seen.has(r.model)) continue;
      const c = flagshipCurves.find((x) => x.id === r.curveId);
      if (c && c.points.length >= 2) { seen.add(r.model); topCurves.push(c); }
      if (topCurves.length >= 6) break;
    }
    let focusedIdx = -1;
    stageChart = new Chart(document.querySelector('#hero-stage-chart'), {
      type: 'scatter',
      data: {
        datasets: topCurves.map((c, i) => {
          const col = MODEL_PALETTE[i % MODEL_PALETTE.length];
          return {
            label: c.model,
            baseColor: col,
            data: [...c.points].filter((p) => p.cacheHitRatio == null || p.cacheHitRatio >= 0.7)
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
          chart.data.datasets.forEach((ds, i) => {
            const dim = focusedIdx >= 0 && i !== focusedIdx;
            ds.borderColor = dim ? `${ds.baseColor}33` : ds.baseColor;
            ds.backgroundColor = dim ? `${ds.baseColor}33` : ds.baseColor;
            ds.borderWidth = i === focusedIdx ? 3.8 : 2.6;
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
            type: 'logarithmic', min: 15, max: 900,
            grid: { color: CHART_THEME.grid }, border: { display: false },
            ticks: { color: CHART_THEME.tick, font: { size: 10.5 }, callback: (v) => ([20, 30, 50, 100, 200, 500].includes(Number(v)) ? String(v) : '') },
          },
          y: {
            beginAtZero: true,
            grid: { color: CHART_THEME.grid }, border: { display: false },
            ticks: { color: CHART_THEME.tick, font: { size: 10.5 }, callback: (v) => `$${v}` },
          },
        },
      },
    });
  }

  stageBtns.forEach((btn) => btn.addEventListener('click', () => {
    stageBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    renderStage(btn.dataset.stage);
  }));
  renderStage('pareto');
}
