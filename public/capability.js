import {
  CAPABILITY_METRICS,
  MODEL_PALETTE,
  capabilityMetricValue,
  filterCapabilityModels,
  fmtNum,
  fmtPct,
} from './data-model.js';
import { badgeEl, barCell, el, iconEl, modelCell, numCell } from './dom.js';

export function initCapability(dataset, Chart) {
  const models = dataset.models;
  const state = {
    dim: 'total',
    scope: 'all',
    query: '',
    sortBy: 'total',
    sortDir: 'desc',
    compareIds: models.filter((m) => m.rankStatus === 'ranked').slice(0, 4).map((m) => m.id),
  };

  const els = {
    search: document.querySelector('#cap-search'),
    scope: document.querySelector('#cap-scope'),
    dimButtons: [...document.querySelectorAll('#cap-dim-pills button')],
    sortHeaders: [...document.querySelectorAll('#cap-table th.sortable')],
    count: document.querySelector('#cap-count'),
    barTitle: document.querySelector('#cap-bar-title'),
    barSub: document.querySelector('#cap-bar-sub'),
    barCanvas: document.querySelector('#cap-bar-chart'),
    radarCanvas: document.querySelector('#cap-radar-chart'),
    radarChips: document.querySelector('#cap-radar-chips'),
    tbody: document.querySelector('#cap-tbody'),
  };

  let barChart = null;
  let radarChart = null;

  const colorFor = (modelId) => {
    const idx = models.findIndex((m) => m.id === modelId);
    return MODEL_PALETTE[Math.max(0, idx) % MODEL_PALETTE.length];
  };

  function toggleCompare(modelId) {
    const idx = state.compareIds.indexOf(modelId);
    if (idx >= 0) {
      if (state.compareIds.length > 1) state.compareIds.splice(idx, 1);
    } else {
      if (state.compareIds.length >= 5) state.compareIds.shift();
      state.compareIds.push(modelId);
    }
    renderRadar();
    renderTable(getFiltered());
  }

  const getFiltered = () =>
    filterCapabilityModels(models, {
      query: state.query,
      scope: state.scope,
      metric: state.dim,
      sortBy: state.sortBy,
      sortDir: state.sortDir,
    });

  function renderBar(rows) {
    if (!Chart || !els.barCanvas) return;
    const isTotal = state.dim === 'total';
    const meta = CAPABILITY_METRICS[state.dim];
    els.barTitle.textContent = isTotal ? '综合总分与 95% 置信区间' : `${meta.label} · 专项得分对比`;
    els.barSub.textContent = isTotal ? '实心紫：正式排名池 · 琥珀：时间门槛参照 · 横须为 95% CI' : meta.desc;

    const chartRows = [...rows].sort((a, b) => (capabilityMetricValue(b, state.dim) ?? 0) - (capabilityMetricValue(a, state.dim) ?? 0));
    const labels = chartRows.map((m) => (m.rank ? `#${m.rank} ${m.name}` : `参照 ${m.name}`));
    const values = chartRows.map((m) => capabilityMetricValue(m, state.dim) ?? 0);
    const colors = chartRows.map((m) => (m.rankStatus === 'time_gate' ? '#d97706' : '#6338d8'));

    const ciPlugin = {
      id: 'capCiWhiskers',
      afterDatasetsDraw(chart) {
        const bars = chart.getDatasetMeta(0).data;
        const xScale = chart.scales.x;
        const ctx = chart.ctx;
        ctx.save();
        ctx.font = '700 11px Inter, system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        chartRows.forEach((m, i) => {
          const bar = bars[i];
          if (!bar) return;
          ctx.fillStyle = '#394152';
          if (isTotal && m.ciLow != null && m.ciHigh != null) {
            const x1 = xScale.getPixelForValue(m.ciLow);
            const x2 = xScale.getPixelForValue(m.ciHigh);
            ctx.strokeStyle = '#161822';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(x1, bar.y);
            ctx.lineTo(x2, bar.y);
            ctx.moveTo(x1, bar.y - 4);
            ctx.lineTo(x1, bar.y + 4);
            ctx.moveTo(x2, bar.y - 4);
            ctx.lineTo(x2, bar.y + 4);
            ctx.stroke();
            ctx.fillText(fmtNum(values[i], 1), x2 + 6, bar.y);
          } else {
            ctx.fillText(fmtNum(values[i], 1), bar.x + 6, bar.y);
          }
        });
        ctx.restore();
      },
    };

    barChart?.destroy();
    barChart = new Chart(els.barCanvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data: values,
          backgroundColor: colors.map((c) => `${c}cc`),
          borderColor: colors,
          borderWidth: 1,
          borderRadius: 3,
          barThickness: 18,
        }],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        layout: { padding: { right: 44 } },
        plugins: {
          legend: { display: false },
          tooltip: {
            displayColors: false,
            callbacks: {
              title: ([item]) => chartRows[item.dataIndex].name,
              label: (item) => {
                const m = chartRows[item.dataIndex];
                if (isTotal && m.ciLow != null) {
                  return `总分 ${fmtNum(m.total, 2)}（95% CI ${fmtNum(m.ciLow, 1)}–${fmtNum(m.ciHigh, 1)} · 名次 ${m.rankLow}–${m.rankHigh}）`;
                }
                return `${meta.label}：${fmtNum(values[item.dataIndex], 2)}${m.rankStatus === 'time_gate' ? '（时间门槛仅参考）' : ''}`;
              },
            },
          },
        },
        scales: {
          x: { min: 0, max: 105, grid: { color: '#eceff5' }, border: { display: false }, ticks: { color: '#7d8597', font: { size: 11 }, stepSize: 20 } },
          y: { grid: { display: false }, border: { display: false }, ticks: { color: '#1e2230', font: { size: 11.5, weight: '600' }, autoSkip: false } },
        },
      },
      plugins: [ciPlugin],
    });
  }

  function renderRadar() {
    els.radarChips.replaceChildren();
    for (const m of models) {
      const btn = el('button', `chip-btn${state.compareIds.includes(m.id) ? ' active' : ''}`);
      btn.type = 'button';
      const ic = iconEl(m.name, m.org, 14);
      if (ic) {
        ic.className = 'model-icon-sm';
        btn.append(ic, document.createTextNode(m.name));
      } else {
        const dot = el('i');
        dot.style.background = colorFor(m.id);
        btn.append(dot, document.createTextNode(m.name));
      }
      btn.addEventListener('click', () => toggleCompare(m.id));
      els.radarChips.append(btn);
    }
    if (!Chart || !els.radarCanvas) return;
    const selected = state.compareIds.map((id) => models.find((m) => m.id === id)).filter(Boolean);
    const dims = dataset.dimensions;

    radarChart?.destroy();
    radarChart = new Chart(els.radarCanvas, {
      type: 'radar',
      data: {
        labels: dims.map((d) => d.label),
        datasets: selected.map((m) => {
          const c = colorFor(m.id);
          return {
            label: m.name,
            data: dims.map((d) => m.scores[d.id] ?? 0),
            borderColor: c,
            backgroundColor: `${c}1f`,
            borderWidth: 2,
            pointRadius: 3,
            pointBackgroundColor: c,
          };
        }),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, padding: 10, font: { size: 11 }, color: '#485063' } } },
        scales: {
          r: {
            min: 30,
            max: 100,
            ticks: { stepSize: 20, backdropColor: 'transparent', color: '#8a91a4', font: { size: 10 } },
            grid: { color: '#e4e7ef' },
            angleLines: { color: '#e4e7ef' },
            pointLabels: { color: '#1e2230', font: { size: 12, weight: '700' } },
          },
        },
      },
    });
  }

  function renderTable(rows) {
    const frag = document.createDocumentFragment();
    for (const m of rows) {
      const tr = el('tr', state.compareIds.includes(m.id) ? 'selected' : '');
      tr.style.cursor = 'pointer';
      tr.title = '点击切换雷达图对比';
      tr.addEventListener('click', () => toggleCompare(m.id));

      const rankTd = el('td', 'num');
      if (m.rank != null) {
        const s = el('strong', '', `#${m.rank}`);
        s.style.color = '#6338d8';
        rankTd.append(s, el('span', 'model-secondary', m.rankLow != null ? `区间 ${m.rankLow}–${m.rankHigh}` : ''));
      } else {
        rankTd.append(badgeEl('参照', 'amber'));
      }

      const ciNote = m.ciLow != null ? `95% CI ${fmtNum(m.ciLow, 1)}–${fmtNum(m.ciHigh, 1)}` : '';
      const prTo = m.timeouts?.pr ?? 0;
      const cweTo = m.timeouts?.cwe ?? 0;
      const stTd = el('td');
      stTd.append(m.rankStatus === 'time_gate' ? badgeEl('时间门槛 · 仅参考', 'amber') : badgeEl(`${m.tier} · 排名池`, 'indigo'));

      tr.append(
        rankTd,
        modelCell(m.name, m.org, { icon: true }),
        modelCell(`${m.engine} · ${m.precision}`, m.thinking || '默认思考'),
        barCell(fmtNum(m.total, 2), m.total / 100, m.rankStatus === 'time_gate' ? 'amber' : '', ciNote),
        numCell(fmtNum(m.scores.agent, 2)),
        numCell(fmtNum(m.scores.code, 2)),
        numCell(fmtNum(m.scores.long_context, 2)),
        numCell(fmtNum(m.scores.math, 2)),
        numCell(`${fmtPct(prTo, 0)} / ${fmtPct(cweTo, 0)}`, { color: prTo >= 0.25 || cweTo >= 0.4 ? '#d03f57' : null }),
        stTd,
      );
      frag.append(tr);
    }
    els.tbody.replaceChildren(frag);
    els.count.textContent = `${rows.length} / ${models.length} 模型`;
  }

  const render = () => {
    const rows = getFiltered();
    renderBar(rows);
    renderTable(rows);
  };

  els.dimButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.dim = btn.dataset.dim;
      state.sortBy = btn.dataset.dim;
      state.sortDir = 'desc';
      els.dimButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      els.sortHeaders.forEach((h) => h.classList.toggle('sorted', h.dataset.sort === state.sortBy));
      render();
    });
  });

  els.sortHeaders.forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.sort;
      state.sortDir = state.sortBy === key ? (state.sortDir === 'desc' ? 'asc' : 'desc') : (key === 'name' ? 'asc' : 'desc');
      state.sortBy = key;
      els.sortHeaders.forEach((h) => h.classList.toggle('sorted', h === th));
      renderTable(getFiltered());
    });
  });

  els.search.addEventListener('input', (e) => { state.query = e.target.value; render(); });
  els.scope.addEventListener('change', (e) => { state.scope = e.target.value; render(); });

  renderRadar();
  render();
}
