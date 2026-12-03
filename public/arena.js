import {
  classifyModelAccess,
  filterArenaModels,
  isValidArenaDataset,
} from './arena-data.js';
import { fmtDate, fmtInt, fmtNum } from './data-model.js';

const ACCESS_COLORS = {
  'open-weight': '#0e9478',
  proprietary: '#6338d8',
  unknown: '#9298a3',
};

function matchesSelfTested(arenaName, tokens) {
  const norm = arenaName.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return tokens.some((tok) => norm.includes(tok));
}

export function initArena(payload, Chart, selfTestedTokens = []) {
  const els = {
    published: document.querySelector('#arena-published'),
    controls: document.querySelector('#arena-controls'),
    search: document.querySelector('#arena-search'),
    access: document.querySelector('#arena-access'),
    limit: document.querySelector('#arena-limit'),
    count: document.querySelector('#arena-count'),
    empty: document.querySelector('#arena-empty'),
    visual: document.querySelector('#arena-visual'),
    plot: document.querySelector('#arena-plot'),
    chart: document.querySelector('#arena-chart'),
    body: document.querySelector('#arena-body'),
    dataset: document.querySelector('#arena-dataset'),
  };

  if (!isValidArenaDataset(payload)) {
    els.empty.textContent = 'Arena 榜单快照校验未通过。';
    return;
  }

  const models = payload.models;
  let chart = null;

  els.published.textContent = `Arena Text Arena · 更新 ${fmtDate(payload.source.publishedAt)} · CC BY 4.0`;
  els.dataset.href = payload.source.datasetUrl;
  els.controls.hidden = false;

  function renderTable(rows) {
    const limit = els.limit.value === 'all' ? rows.length : Number(els.limit.value);
    const frag = document.createDocumentFragment();
    for (const model of rows.slice(0, limit)) {
      const tr = document.createElement('tr');
      const rankTd = document.createElement('td');
      rankTd.style.color = '#6338d8';
      rankTd.style.fontWeight = '800';
      rankTd.textContent = `#${model.rank}`;

      const nameTd = document.createElement('td');
      const titleWrap = document.createElement('span');
      titleWrap.className = 'model-primary';
      titleWrap.textContent = `${model.name} `;
      if (classifyModelAccess(model) === 'open-weight' && matchesSelfTested(model.name, selfTestedTokens)) {
        const tag = document.createElement('span');
        tag.className = 'badge badge-emerald';
        tag.textContent = '已自测族';
        titleWrap.append(tag);
      }
      const sub = document.createElement('span');
      sub.className = 'model-secondary';
      sub.textContent = [
        model.organization,
        model.license,
        classifyModelAccess(model) === 'unknown' ? '许可待确认' : '',
      ].filter(Boolean).join(' · ');
      nameTd.append(titleWrap, sub);

      const ratingTd = document.createElement('td');
      ratingTd.className = 'num';
      ratingTd.style.fontWeight = '800';
      ratingTd.textContent = fmtNum(model.rating, 1);

      const ciTd = document.createElement('td');
      ciTd.className = 'num';
      ciTd.textContent = `${fmtNum(model.ratingLower, 1)}–${fmtNum(model.ratingUpper, 1)}`;

      const votesTd = document.createElement('td');
      votesTd.className = 'num';
      votesTd.textContent = fmtInt(model.votes);

      tr.append(rankTd, nameTd, ratingTd, ciTd, votesTd);
      frag.append(tr);
    }
    els.body.replaceChildren(frag);
    els.count.textContent = `${Math.min(rows.length, limit)} / ${rows.length} 条结果`;
  }

  function renderChart(rows) {
    els.plot.hidden = !Chart;
    if (!Chart) return;
    const top = rows.slice(0, 15);
    document.querySelectorAll('#arena-plot [data-access]').forEach((el) => {
      el.hidden = !top.some((m) => classifyModelAccess(m) === el.dataset.access);
    });

    const labels = top.map((m) => `#${m.rank} ${m.name}`);
    const colors = top.map((m) => ACCESS_COLORS[classifyModelAccess(m)]);
    const min = Math.floor(Math.min(...top.map((m) => m.ratingLower)) / 10) * 10 - 10;
    const max = Math.ceil(Math.max(...top.map((m) => m.ratingUpper)) / 10) * 10 + 10;

    chart?.destroy();
    chart = new Chart(els.chart, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          data: top.map((m) => [m.ratingLower, m.ratingUpper]),
          backgroundColor: colors,
          barThickness: 4,
          borderRadius: 2,
        }],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            displayColors: false,
            callbacks: {
              title: ([it]) => top[it.dataIndex].name,
              label: (it) => {
                const m = top[it.dataIndex];
                return `评分 ${fmtNum(m.rating, 1)} · 95% 区间 ${fmtNum(m.ratingLower, 1)}–${fmtNum(m.ratingUpper, 1)} · ${fmtInt(m.votes)} 票`;
              },
            },
          },
        },
        scales: {
          x: { type: 'linear', min, max, grid: { color: '#eceff5' }, border: { display: false }, ticks: { color: '#7d8597', font: { size: 11 } } },
          y: { grid: { display: false }, border: { display: false }, ticks: { color: '#1e2230', font: { size: 11 }, autoSkip: false } },
        },
      },
      plugins: [{
        id: 'arenaDots',
        afterDatasetsDraw(inst) {
          const bars = inst.getDatasetMeta(0).data;
          const xScale = inst.scales.x;
          const ctx = inst.ctx;
          ctx.save();
          top.forEach((m, i) => {
            ctx.beginPath();
            ctx.arc(xScale.getPixelForValue(m.rating), bars[i].y, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = colors[i];
            ctx.fill();
            ctx.lineWidth = 1.8;
            ctx.strokeStyle = '#fff';
            ctx.stroke();
          });
          ctx.restore();
        },
      }],
    });
  }

  function render() {
    const rows = filterArenaModels(models, {
      query: els.search.value,
      access: els.access.value,
    });
    renderTable(rows);
    els.visual.hidden = rows.length === 0;
    els.empty.hidden = rows.length > 0;
    if (rows.length === 0) {
      els.empty.textContent = '当前条件没有匹配的模型。';
      chart?.destroy();
      chart = null;
      return;
    }
    renderChart(rows);
  }

  els.search.addEventListener('input', render);
  els.access.addEventListener('change', render);
  els.limit.addEventListener('change', render);
  render();
}
