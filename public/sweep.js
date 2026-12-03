import { CHART_THEME, darkTooltip } from './chart-kit.js';
import { SWEEP_METRICS, buildSweepView } from './data-model.js';
import { modelCell, numCell } from './dom.js';

export function initSweep(sweep, Chart) {
  const state = { metric: 'throughput', concurrency: 32 };
  const els = {
    metricBtns: [...document.querySelectorAll('[data-sweep-metric]')],
    conc: document.querySelector('#sweep-conc'),
    caption: document.querySelector('#sweep-caption'),
    barTitle: document.querySelector('#sweep-bar-title'),
    lineTitle: document.querySelector('#sweep-line-title'),
    unit: document.querySelector('#sweep-unit'),
    barCanvas: document.querySelector('#sweep-bar-chart'),
    lineCanvas: document.querySelector('#sweep-line-chart'),
    tbody: document.querySelector('#sweep-tbody'),
  };

  let barChart = null;
  let lineChart = null;

  const levels = [...new Set(sweep.results.map((r) => r.concurrency))].sort((a, b) => a - b);
  els.conc.replaceChildren(...levels.map((lv) => new Option(`C${lv}`, String(lv))));
  els.conc.value = String(state.concurrency);
  els.caption.textContent = `${sweep.workload.model} · ${sweep.workload.hardwareLabel} · ${sweep.workload.label}`;

  function render() {
    const meta = SWEEP_METRICS[state.metric];
    const view = buildSweepView(sweep, state.metric);
    els.barTitle.textContent = `${meta.title} · C${state.concurrency} 引擎对比`;
    els.lineTitle.textContent = `${meta.title} · 并发扩展趋势`;
    els.unit.textContent = meta.unit;

    const colors = ['#8b6eff', '#38bdf8', '#f59e0b'];
    if (Chart && els.barCanvas && els.lineCanvas) {
      const items = view.series
        .map((s, i) => ({ label: s.engine, value: s.values.get(state.concurrency), color: colors[i % colors.length] }))
        .sort((a, b) => (a.value - b.value) * (meta.ascending ? 1 : -1));

      barChart?.destroy();
      barChart = new Chart(els.barCanvas, {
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
          plugins: { legend: { display: false }, tooltip: darkTooltip({ callbacks: { label: (it) => meta.format(it.parsed.x) } }) },
          scales: {
            x: { beginAtZero: true, grid: { color: CHART_THEME.grid }, border: { display: false }, ticks: { color: CHART_THEME.tick } },
            y: { grid: { display: false }, border: { display: false }, ticks: { color: CHART_THEME.label, font: { weight: '700' } } },
          },
        },
      });

      lineChart?.destroy();
      lineChart = new Chart(els.lineCanvas, {
        type: 'line',
        data: {
          labels: view.levels.map((lv) => `C${lv}`),
          datasets: view.series.map((s, i) => ({
            label: s.engine,
            data: view.levels.map((lv) => s.values.get(lv) ?? null),
            borderColor: colors[i % colors.length],
            backgroundColor: colors[i % colors.length],
            borderWidth: 2.4,
            pointRadius: view.levels.map((lv) => (lv === state.concurrency ? 6 : 3.5)),
            tension: 0.2,
          })),
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          interaction: { mode: 'index', intersect: false },
          onClick: (_e, pts) => {
            if (pts.length) {
              state.concurrency = view.levels[pts[0].index];
              els.conc.value = String(state.concurrency);
              render();
            }
          },
          plugins: {
            legend: { position: 'bottom', labels: { color: CHART_THEME.label } },
            tooltip: darkTooltip({ callbacks: { label: (it) => `${it.dataset.label}: ${meta.format(it.parsed.y)}` } }),
          },
          scales: {
            y: { beginAtZero: true, grid: { color: CHART_THEME.grid }, border: { display: false }, ticks: { color: CHART_THEME.tick } },
            x: { grid: { color: CHART_THEME.grid }, border: { display: false }, ticks: { color: CHART_THEME.tick } },
          },
        },
      });
    }

    const rows = sweep.results
      .filter((r) => r.concurrency === state.concurrency)
      .sort((a, b) => (a.metrics[meta.field] - b.metrics[meta.field]) * (meta.ascending ? 1 : -1));
    const frag = document.createDocumentFragment();
    for (const r of rows) {
      const tr = document.createElement('tr');
      tr.append(
        modelCell(r.engine, r.config),
        numCell(SWEEP_METRICS.throughput.format(r.metrics.outputTps)),
        numCell(SWEEP_METRICS.ttft.format(r.metrics.ttftSeconds)),
        numCell(SWEEP_METRICS.decode.format(r.metrics.requestDecodeTps)),
        numCell(SWEEP_METRICS.e2e.format(r.metrics.e2eSeconds)),
        numCell(`C${r.concurrency}`),
      );
      frag.append(tr);
    }
    els.tbody.replaceChildren(frag);
  }

  els.metricBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.metric = btn.dataset.sweepMetric;
      els.metricBtns.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      render();
    });
  });
  els.conc.addEventListener('change', (e) => { state.concurrency = Number(e.target.value); render(); });

  return { render };
}
