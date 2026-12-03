import {
  computeCostPareto,
  fmtCompact,
  fmtInt,
  fmtNum,
  fmtPct,
  fmtUsd,
} from './data-model.js';
import { barCell, el, modelCell, numCell } from './dom.js';

const LOG_TICKS = new Set([0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1]);

function placeLabels(ctx, items, area) {
  const placed = items.map((it) => ({ x1: it.x - 6, x2: it.x + 6, y1: it.y - 6, y2: it.y + 6 }));
  const overlaps = (box) =>
    placed.some((b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2));

  for (const item of items) {
    ctx.font = item.bold ? '700 11px Inter, system-ui, sans-serif' : '500 10.5px Inter, system-ui, sans-serif';
    const w = ctx.measureText(item.text).width + 6;
    const h = 14;
    const candidates = [
      { dx: 9, dy: item.bold ? -10 : 0, align: 'left' },
      { dx: -9, dy: 0, align: 'right' },
      { dx: 9, dy: -15, align: 'left' },
      { dx: 9, dy: 15, align: 'left' },
      { dx: -9, dy: -15, align: 'right' },
      { dx: -9, dy: 15, align: 'right' },
      { dx: 0, dy: -18, align: 'center' },
      { dx: 0, dy: 18, align: 'center' },
    ];
    let chosen = candidates[0];
    for (const c of candidates) {
      const tx = item.x + c.dx;
      const ty = item.y + c.dy;
      const x1 = c.align === 'left' ? tx : c.align === 'right' ? tx - w : tx - w / 2;
      const box = { x1, x2: x1 + w, y1: ty - h / 2, y2: ty + h / 2 };
      if (box.x1 >= area.left && box.x2 <= area.right && box.y1 >= area.top - 12 && box.y2 <= area.bottom && !overlaps(box)) {
        chosen = c;
        placed.push(box);
        break;
      }
    }
    ctx.fillStyle = item.bold ? '#161822' : '#596175';
    ctx.textAlign = chosen.align;
    ctx.fillText(item.text, item.x + chosen.dx, item.y + chosen.dy);
  }
}

export function initEconomics(dataset, Chart) {
  const models = dataset.models;
  const state = { tab: 'cost', xScale: 'logarithmic', scope: 'all' };

  const els = {
    tabs: [...document.querySelectorAll('[data-econ-tab]')],
    costPane: document.querySelector('#econ-cost-pane'),
    tokensPane: document.querySelector('#econ-tokens-pane'),
    scaleBtns: [...document.querySelectorAll('#econ-scale-pills button')],
    scope: document.querySelector('#econ-scope'),
    frontierNote: document.querySelector('#econ-frontier-note'),
    scatterCanvas: document.querySelector('#econ-scatter-chart'),
    tokensCanvas: document.querySelector('#econ-tokens-chart'),
    costTbody: document.querySelector('#econ-cost-tbody'),
    tokensTbody: document.querySelector('#econ-tokens-tbody'),
  };

  let scatterChart = null;
  let tokensChart = null;

  function renderScatter() {
    if (!Chart || !els.scatterCanvas) return;
    const includeTG = state.scope === 'all';
    const pool = models.filter((m) => includeTG || m.rankStatus === 'ranked');
    const frontier = computeCostPareto(models, { includeTimeGate: includeTG });
    const fIds = new Set(frontier.map((m) => m.id));
    els.frontierNote.textContent = `Pareto 前沿：${frontier.map((m) => m.name).join(' · ')}`;

    const rankedPts = pool.filter((m) => m.rankStatus === 'ranked').map((m) => ({ x: m.taskCost.index, y: m.total, model: m }));
    const tgPts = pool.filter((m) => m.rankStatus === 'time_gate').map((m) => ({ x: m.taskCost.index, y: m.total, model: m }));

    const labelPlugin = {
      id: 'costPointLabels',
      afterDatasetsDraw(chart) {
        const ctx = chart.ctx;
        ctx.save();
        ctx.textBaseline = 'middle';
        const items = [];
        [1, 2].forEach((dsIdx) => {
          const meta = chart.getDatasetMeta(dsIdx);
          if (!meta || meta.hidden) return;
          const ds = chart.data.datasets[dsIdx];
          meta.data.forEach((pt, idx) => {
            const m = ds.data[idx]?.model;
            if (m) items.push({ x: pt.x, y: pt.y, text: m.name, bold: fIds.has(m.id) });
          });
        });
        items.sort((a, b) => Number(b.bold) - Number(a.bold) || a.x - b.x);
        placeLabels(ctx, items, chart.chartArea);
        ctx.restore();
      },
    };

    scatterChart?.destroy();
    scatterChart = new Chart(els.scatterCanvas, {
      type: 'scatter',
      data: {
        datasets: [
          {
            label: 'Pareto 前沿',
            data: frontier.map((m) => ({ x: m.taskCost.index, y: m.total, model: m })),
            showLine: true,
            borderColor: '#0e9478',
            borderWidth: 2,
            borderDash: [5, 4],
            pointRadius: 0,
            pointStyle: 'line',
          },
          {
            label: '正式排名池',
            data: rankedPts,
            backgroundColor: rankedPts.map((p) => (fIds.has(p.model.id) ? '#0e9478' : '#6338d8')),
            borderColor: '#fff',
            borderWidth: 1.5,
            pointRadius: rankedPts.map((p) => (fIds.has(p.model.id) ? 7 : 5.5)),
            pointHoverRadius: 9,
          },
          {
            label: '时间门槛参照',
            data: tgPts,
            backgroundColor: '#d97706',
            borderColor: '#fff',
            borderWidth: 1.5,
            pointStyle: 'rectRot',
            pointRadius: 6.5,
            pointHoverRadius: 9,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        layout: { padding: { top: 20, right: 24 } },
        plugins: {
          legend: { position: 'bottom', labels: { usePointStyle: true, padding: 14, font: { size: 11 }, color: '#485063' } },
          tooltip: {
            displayColors: false,
            callbacks: {
              title: ([item]) => item.raw?.model?.name ?? '',
              label: (item) => {
                const m = item.raw?.model;
                if (!m) return '';
                return [
                  `能力总分：${fmtNum(m.total, 2)}`,
                  `每题综合成本：${fmtUsd(m.taskCost.index, 4)}`,
                  `Agent ${fmtUsd(m.taskCost.agent, 3)} · 代码 ${fmtUsd(m.taskCost.code, 3)} · 数学 ${fmtUsd(m.taskCost.math, 3)}`,
                  `标价 ($/1M)：输入 ${m.pricing.uncachedInput} / 命中 ${m.pricing.cachedInput} / 输出 ${m.pricing.output}`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            type: state.xScale,
            min: state.xScale === 'logarithmic' ? 0.008 : 0,
            max: state.xScale === 'logarithmic' ? 1.2 : 0.95,
            title: { display: true, text: `每题平均成本 · USD${state.xScale === 'logarithmic' ? '（对数刻度，越靠左越便宜）' : '（越靠左越便宜）'}`, color: '#586073', font: { size: 11, weight: '700' } },
            grid: { color: '#eceff5' },
            border: { display: false },
            ticks: {
              color: '#7d8597',
              font: { size: 10.5 },
              callback: (v) => {
                const n = Number(v);
                if (state.xScale === 'logarithmic') return LOG_TICKS.has(n) ? `$${n}` : '';
                return `$${n.toFixed(1)}`;
              },
            },
          },
          y: {
            min: 64,
            max: 83,
            title: { display: true, text: '能力总分（越高越好）', color: '#586073', font: { size: 11, weight: '700' } },
            grid: { color: '#eceff5' },
            border: { display: false },
            ticks: { color: '#7d8597', font: { size: 11 } },
          },
        },
      },
      plugins: [labelPlugin],
    });
  }

  function renderCostTable() {
    const sorted = [...models].sort((a, b) => a.taskCost.index - b.taskCost.index);
    const maxCost = Math.max(...sorted.map((m) => m.taskCost.index));
    const frag = document.createDocumentFragment();
    for (const m of sorted) {
      const tr = el('tr');
      const pr = m.pricing;
      const noteTd = el('td', 'note-cell', pr.note || '—');
      noteTd.title = pr.note || '';
      tr.append(
        modelCell(m.name, m.org, { icon: true }),
        barCell(fmtUsd(m.taskCost.index, 4), m.taskCost.index / maxCost, 'amber'),
        numCell(fmtNum(m.total, 2), { bold: true }),
        numCell(fmtUsd(m.taskCost.agent, 3)),
        numCell(fmtUsd(m.taskCost.code, 3)),
        numCell(fmtUsd(m.taskCost.long_context, 4)),
        numCell(fmtUsd(m.taskCost.math, 3)),
        numCell(fmtPct(m.agentMeta.cacheHitRatio, 1)),
        numCell(`${pr.uncachedInput} / ${pr.cachedInput} / ${pr.output}`),
        noteTd,
      );
      frag.append(tr);
    }
    els.costTbody.replaceChildren(frag);
  }

  function renderTokens() {
    const sorted = [...models].sort((a, b) => b.tokens.index.output - a.tokens.index.output);
    if (Chart && els.tokensCanvas) {
      tokensChart?.destroy();
      tokensChart = new Chart(els.tokensCanvas, {
        type: 'bar',
        data: {
          labels: sorted.map((m) => m.name),
          datasets: [
            { label: '推理 Token', data: sorted.map((m) => m.tokens.index.reasoning), backgroundColor: '#7c4dff', borderRadius: 2, barThickness: 19 },
            { label: '答案 / 代码 / 工具调用', data: sorted.map((m) => m.tokens.index.answer), backgroundColor: '#2268d1', borderRadius: 2, barThickness: 19 },
          ],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: {
            legend: { position: 'bottom', labels: { boxWidth: 12, font: { size: 11 }, color: '#485063' } },
            tooltip: {
              callbacks: {
                afterBody: ([item]) => {
                  const t = sorted[item.dataIndex].tokens.index;
                  return `总计：${fmtInt(t.output)} tok（推理占比 ${fmtPct(t.reasoning / t.output, 1)}）`;
                },
              },
            },
          },
          scales: {
            x: { stacked: true, grid: { color: '#eceff5' }, border: { display: false }, ticks: { color: '#7d8597', font: { size: 11 }, callback: (v) => fmtCompact(v) } },
            y: { stacked: true, grid: { display: false }, border: { display: false }, ticks: { color: '#1e2230', font: { size: 11.5, weight: '600' }, autoSkip: false } },
          },
        },
      });
    }

    const frag = document.createDocumentFragment();
    for (const m of sorted) {
      const tr = el('tr');
      const t = m.tokens.index;
      const mkTier = (k) => {
        const d = m.tokens.byTier?.[k];
        if (!d?.output) return numCell('—');
        return numCell(`${fmtCompact(d.output)} (${Math.round((d.reasoning / d.output) * 100)}%)`, {
          title: `总输出 ${fmtInt(d.output)} · 推理 ${fmtInt(d.reasoning)} · 答案 ${fmtInt(d.answer)}`,
        });
      };
      tr.append(
        modelCell(m.name, '', { icon: true }),
        numCell(fmtInt(t.output), { bold: true }),
        numCell(fmtPct(t.output > 0 ? t.reasoning / t.output : 0, 1)),
        mkTier('pr'),
        mkTier('cwe'),
        mkTier('code'),
        mkTier('hmmt'),
        mkTier('arxivmath'),
        mkTier('long_context'),
      );
      frag.append(tr);
    }
    els.tokensTbody.replaceChildren(frag);
  }

  els.tabs.forEach((btn) => btn.addEventListener('click', () => {
    const tab = btn.dataset.econTab;
    state.tab = tab;
    els.tabs.forEach((b) => {
      const sel = b.dataset.econTab === tab;
      b.setAttribute('aria-selected', String(sel));
      b.tabIndex = sel ? 0 : -1;
    });
    els.costPane.hidden = tab !== 'cost';
    els.tokensPane.hidden = tab !== 'tokens';
    if (tab === 'tokens' && !tokensChart) renderTokens();
  }));

  els.scaleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.xScale = btn.dataset.scale;
      els.scaleBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      renderScatter();
    });
  });
  els.scope.addEventListener('change', (e) => { state.scope = e.target.value; renderScatter(); });

  renderScatter();
  renderCostTable();
}
