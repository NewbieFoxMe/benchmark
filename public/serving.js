import {
  CHART_THEME,
  barIconsPlugin,
  darkTooltip,
  registerChartIconRedraw,
} from './chart-kit.js';
import {
  MODEL_PALETTE,
  SERVING_Y_METRICS,
  computeSloRanking,
  filterServingCurves,
  fmtCompact,
  fmtNum,
  fmtPct,
  fmtUsd,
} from './data-model.js';
import { badgeEl, barCell, el, inlineValuePlugin, modelCell, numCell } from './dom.js';
import { initSweep } from './sweep.js';

const X_LOG_TICKS = new Set([20, 30, 50, 75, 100, 150, 200, 300, 500, 800]);

export function initServing(dataset, Chart) {
  const tiersById = new Map(dataset.hardwareTiers.map((t) => [t.id, t]));
  const specLabels = dataset.specLabels;
  const state = {
    tab: 'agentx',
    slo: 30,
    hardwareTier: 'flagship',
    engine: 'all',
    mode: 'all',
    specGroup: 'all',
    yMetric: 'usdPerGpuHour',
    xScale: 'logarithmic',
    curveLimit: 'top8',
    query: '',
  };

  const els = {
    tabs: [...document.querySelectorAll('[data-srv-tab]')],
    agentxPane: document.querySelector('#srv-agentx-pane'),
    sweepPane: document.querySelector('#srv-sweep-pane'),
    sloPills: document.querySelector('#srv-slo-pills'),
    search: document.querySelector('#srv-search'),
    tier: document.querySelector('#srv-tier'),
    engine: document.querySelector('#srv-engine'),
    mode: document.querySelector('#srv-mode'),
    spec: document.querySelector('#srv-spec'),
    yMetric: document.querySelector('#srv-y'),
    xScale: document.querySelector('#srv-x-scale'),
    curveLimit: document.querySelector('#srv-curve-limit'),
    count: document.querySelector('#srv-count'),
    curveTitle: document.querySelector('#srv-curve-title'),
    rankTitle: document.querySelector('#srv-rank-title'),
    curveCanvas: document.querySelector('#srv-curve-chart'),
    rankCanvas: document.querySelector('#srv-rank-chart'),
    tbody: document.querySelector('#srv-tbody'),
    empty: document.querySelector('#srv-empty'),
  };

  let curveChart = null;
  let rankChart = null;
  const sweepCtrl = initSweep(dataset.engineSweep, Chart);

  const modelColorIndex = new Map();
  [...new Set(dataset.curves.map((c) => c.model))].sort().forEach((name, idx) => modelColorIndex.set(name, idx));
  const colorOf = (model) => MODEL_PALETTE[(modelColorIndex.get(model) ?? 0) % MODEL_PALETTE.length];

  els.tier.replaceChildren(
    ...dataset.hardwareTiers.map((t) => new Option(t.label, t.id)),
    new Option('全部算力档位', 'all'),
  );
  els.tier.value = state.hardwareTier;

  for (const slo of dataset.sloLevels) {
    const btn = el('button', '', String(slo));
    btn.type = 'button';
    btn.setAttribute('aria-pressed', String(slo === state.slo));
    btn.addEventListener('click', () => {
      state.slo = slo;
      [...els.sloPills.children].forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      renderAgentx();
    });
    els.sloPills.append(btn);
  }

  function curveLabel(c) {
    const modeTag = c.mode === 'formal' ? '正式' : '快测';
    const tierTag = state.hardwareTier === 'all' ? ` · ${tiersById.get(c.hardwareTier)?.shortLabel ?? ''}` : '';
    return `${c.model} (${c.engine}·${modeTag}${tierTag})`;
  }

  function selectDisplayCurves(ordered) {
    if (state.curveLimit === 'all') return ordered;
    if (state.curveLimit === 'top8') {
      const seenModels = new Set();
      const picked = [];
      for (const c of ordered) {
        if (seenModels.has(c.model)) continue;
        seenModels.add(c.model);
        picked.push(c);
        if (picked.length >= 8) break;
      }
      for (const c of ordered) {
        if (c.measuredDate >= '2026-12-01' && !seenModels.has(c.model)) {
          seenModels.add(c.model);
          picked.push(c);
        }
      }
      return picked;
    }
    const shown = ordered.slice(0, Number(state.curveLimit));
    const shownIds = new Set(shown.map((c) => c.id));
    for (const c of ordered) {
      if (c.measuredDate >= '2026-12-01' && !shownIds.has(c.id)) shown.push(c);
    }
    return shown;
  }

  function renderCurveChart(curves, ranking) {
    if (!Chart || !els.curveCanvas) return;
    const yMeta = SERVING_Y_METRICS[state.yMetric];
    els.curveTitle.textContent = `${yMeta.label} vs P90 交互速度曲线`;

    const rankOrder = new Map(ranking.map((r, i) => [r.curveId, i]));
    const ordered = [...curves].sort((a, b) => (
      (rankOrder.get(a.id) ?? 999) - (rankOrder.get(b.id) ?? 999)
      || Math.max(...b.points.map((p) => p.usdPerGpuHour)) - Math.max(...a.points.map((p) => p.usdPerGpuHour))
    ));
    const shown = selectDisplayCurves(ordered);

    const datasets = shown.map((c) => {
      const col = colorOf(c.model);
      const pts = [...c.points]
        .filter((p) => p[state.yMetric] != null && (p.cacheHitRatio == null || p.cacheHitRatio >= 0.7 || state.yMetric === 'ttftP90'))
        .sort((a, b) => a.p90Interactivity - b.p90Interactivity)
        .map((p) => ({ x: p.p90Interactivity, y: p[state.yMetric], point: p, curve: c }));
      return {
        label: curveLabel(c),
        baseColor: col,
        baseWidth: c.mode === 'formal' ? 2.8 : 2.2,
        data: pts,
        showLine: pts.length > 1,
        borderColor: col,
        backgroundColor: col,
        borderWidth: c.mode === 'formal' ? 2.8 : 2.2,
        borderDash: c.engine === 'vLLM' ? [] : [5, 3],
        pointRadius: pts.map((pt) => (pt.point.rounds > 1 ? 5.5 : 4)),
        pointStyle: c.mode === 'formal' ? 'rectRot' : 'circle',
        pointHoverRadius: 7,
        tension: 0.16,
      };
    });

    const sloLinePlugin = {
      id: 'sloThresholdLine',
      beforeDatasetsDraw(chart) {
        const x = chart.scales.x.getPixelForValue(state.slo);
        const { left, right, top, bottom } = chart.chartArea;
        if (x < left || x > right) return;
        const ctx = chart.ctx;
        ctx.save();
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.78)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(139, 110, 255, 0.25)';
        ctx.fillRect(x + 4, top + 3, 56, 18);
        ctx.fillStyle = '#ddd6fe';
        ctx.font = '800 10.5px ui-monospace, monospace';
        ctx.fillText(`SLO ${state.slo}`, x + 9, top + 15);
        ctx.restore();
      },
    };

    const isLog = state.xScale === 'logarithmic';
    let focusedIdx = -1;
    curveChart?.destroy();
    curveChart = new Chart(els.curveCanvas, {
      type: 'scatter',
      data: { datasets },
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
            ds.borderWidth = i === focusedIdx ? 3.8 : ds.baseWidth;
          });
          chart.update('none');
        },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 10, padding: 9, font: { size: 10.5 }, color: CHART_THEME.label } },
          tooltip: darkTooltip({
            callbacks: {
              title: ([item]) => `${item.raw?.curve?.model ?? ''} · ${item.raw?.curve?.engine ?? ''}`,
              label: (item) => {
                const p = item.raw?.point;
                const c = item.raw?.curve;
                if (!p || !c) return '';
                return [
                  `并发 C${p.concurrency} (${p.shape}) · ${c.mode === 'formal' ? '正式测' : '快测'}${p.rounds > 1 ? ` × ${p.rounds} 轮` : ''}`,
                  `卡时费：${fmtUsd(p.usdPerGpuHour, 2)}/卡·时${p.usdRange ? ` (区间 $${p.usdRange[0]}–$${p.usdRange[1]})` : ''}`,
                  `P90 交互：${fmtNum(p.p90Interactivity, 1)} tok/s/用户 · 单卡输出：${fmtNum(p.outputTpsPerGpu, 1)} tok/s`,
                  `TTFT P90：${fmtNum(p.ttftP90, 2)} s · 缓存命中：${fmtPct(p.cacheHitRatio, 1)}`,
                ];
              },
            },
          }),
        },
        scales: {
          x: {
            type: state.xScale,
            min: isLog ? 14 : 0,
            max: isLog ? 1000 : undefined,
            title: { display: true, text: `P90 交互速度（tok/s/用户${isLog ? ' · 对数刻度' : ''}）`, color: CHART_THEME.muted, font: { size: 11, weight: '700' } },
            grid: { color: CHART_THEME.grid },
            border: { display: false },
            ticks: { color: CHART_THEME.tick, font: { size: 10.5 }, callback: (v) => (isLog ? (X_LOG_TICKS.has(Number(v)) ? String(v) : '') : String(v)) },
          },
          y: {
            beginAtZero: true,
            title: { display: true, text: `${yMeta.label}（${yMeta.unit}）`, color: CHART_THEME.muted, font: { size: 11, weight: '700' } },
            grid: { color: CHART_THEME.grid },
            border: { display: false },
            ticks: { color: CHART_THEME.tick, font: { size: 11 }, callback: (v) => (state.yMetric === 'usdPerGpuHour' ? `$${v}` : fmtCompact(v)) },
          },
        },
      },
      plugins: [sloLinePlugin],
    });
  }

  function renderRankChart(ranking) {
    if (!Chart || !els.rankCanvas) return;
    els.rankTitle.textContent = `SLO ≥ ${state.slo} 实测达标排行（前 14）`;
    const top = ranking.slice(0, 14);
    const iconsPlugin = barIconsPlugin('srvRankIcons', (i) => {
      const r = top[i];
      return r ? { name: r.model, org: r.org, ring: colorOf(r.model) } : null;
    }, { radius: 9, offset: 13 });

    rankChart?.destroy();
    rankChart = registerChartIconRedraw(new Chart(els.rankCanvas, {
      type: 'bar',
      data: {
        labels: top.map((r) => `${r.model} · ${r.engine}${r.mode === 'formal' ? '★' : ''}`),
        datasets: [{
          data: top.map((r) => r.point.usdPerGpuHour),
          backgroundColor: top.map((r) => `${colorOf(r.model)}dd`),
          borderColor: top.map((r) => colorOf(r.model)),
          borderWidth: 1,
          borderRadius: 5,
          barThickness: 17,
        }],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        layout: { padding: { right: 52 } },
        plugins: {
          legend: { display: false },
          tooltip: darkTooltip({
            displayColors: false,
            callbacks: {
              label: (item) => {
                const r = top[item.dataIndex];
                return `${fmtUsd(r.point.usdPerGpuHour, 2)}/卡·时 · P90 ${fmtNum(r.point.p90Interactivity, 1)} tok/s · C${r.point.concurrency} · ${r.mode === 'formal' ? '正式测' : '快测'}`;
              },
            },
          }),
        },
        scales: {
          x: { beginAtZero: true, grid: { color: CHART_THEME.grid }, border: { display: false }, ticks: { color: CHART_THEME.tick, font: { size: 11 }, callback: (v) => `$${v}` } },
          y: { grid: { display: false }, border: { display: false }, ticks: { color: CHART_THEME.label, font: { size: 11 }, autoSkip: false, padding: 26 } },
        },
      },
      plugins: [iconsPlugin, inlineValuePlugin('rankBarValues', (v) => fmtUsd(v, 2))],
    }));
  }

  function renderTable(ranking) {
    const maxUsd = ranking.length ? Math.max(...ranking.map((r) => r.point.usdPerGpuHour)) : 1;
    const frag = document.createDocumentFragment();
    for (const r of ranking) {
      const p = r.point;
      const tr = el('tr');
      const tierTd = el('td');
      tierTd.append(badgeEl(tiersById.get(r.hardwareTier)?.shortLabel ?? r.hardwareTier, r.hardwareTier === 'flagship' ? 'indigo' : r.hardwareTier === 'standard' ? 'blue' : 'slate'));

      const modeTd = el('td');
      const mText = r.mode === 'formal' ? (p.rounds > 1 ? `正式 ×${p.rounds}` : '正式') : '快测';
      const mTip = p.usdRange ? `${p.rounds} 轮区间：$${p.usdRange[0]}–$${p.usdRange[1]}/卡·时（取保守值）` : '';
      modeTd.append(badgeEl(mText, r.mode === 'formal' ? 'emerald' : 'slate', mTip));

      const newBadge = r.measuredDate >= '2026-12-01' ? badgeEl('12-02 新测', 'emerald') : null;
      tr.append(
        modelCell(r.model, `${r.org} · ${r.measuredDate}`, { icon: true, badge: newBadge }),
        tierTd,
        modelCell(r.engine, specLabels[r.specGroup] ?? r.specGroup),
        modeTd,
        barCell(fmtUsd(p.usdPerGpuHour, 2), p.usdPerGpuHour / maxUsd, 'blue'),
        numCell(fmtNum(p.outputTpsPerGpu, 1)),
        numCell(fmtNum(p.p90Interactivity, 1)),
        numCell(`${fmtNum(p.ttftP90, 2)} s`),
        numCell(fmtPct(p.cacheHitRatio, 1)),
        modelCell(`C${p.concurrency} · ${p.layout}`, p.shape),
      );
      frag.append(tr);
    }
    els.tbody.replaceChildren(frag);
    els.empty.hidden = ranking.length > 0;
  }

  function renderAgentx() {
    const curves = filterServingCurves(dataset.curves, state);
    const ranking = computeSloRanking(curves, state.slo);
    els.count.textContent = `${ranking.length} 组达标 / ${curves.length} 条曲线`;
    renderCurveChart(curves, ranking);
    renderRankChart(ranking);
    renderTable(ranking);
  }

  els.tabs.forEach((btn) => btn.addEventListener('click', () => {
    const tab = btn.dataset.srvTab;
    state.tab = tab;
    els.tabs.forEach((b) => {
      const sel = b.dataset.srvTab === tab;
      b.setAttribute('aria-selected', String(sel));
      b.tabIndex = sel ? 0 : -1;
    });
    els.agentxPane.hidden = tab !== 'agentx';
    els.sweepPane.hidden = tab !== 'sweep';
    if (tab === 'sweep') sweepCtrl.render();
  }));

  els.search.addEventListener('input', (e) => { state.query = e.target.value; renderAgentx(); });
  els.tier.addEventListener('change', (e) => { state.hardwareTier = e.target.value; renderAgentx(); });
  els.engine.addEventListener('change', (e) => { state.engine = e.target.value; renderAgentx(); });
  els.mode.addEventListener('change', (e) => { state.mode = e.target.value; renderAgentx(); });
  els.spec.addEventListener('change', (e) => { state.specGroup = e.target.value; renderAgentx(); });
  els.yMetric.addEventListener('change', (e) => { state.yMetric = e.target.value; renderAgentx(); });
  els.xScale.addEventListener('change', (e) => { state.xScale = e.target.value; renderAgentx(); });
  els.curveLimit.addEventListener('change', (e) => { state.curveLimit = e.target.value; renderAgentx(); });

  renderAgentx();
}
