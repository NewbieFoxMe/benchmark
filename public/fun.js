import { fmtNum } from './data-model.js';

export function initFun(dataset) {
  const models = dataset.models;
  const questions = dataset.funQuestions;
  const els = {
    tabs: [...document.querySelectorAll('[data-fun-tab]')],
    matrixPane: document.querySelector('#fun-matrix-pane'),
    pelicanPane: document.querySelector('#fun-pelican-pane'),
    matrixTable: document.querySelector('#fun-matrix-table'),
    pelicanGrid: document.querySelector('#pelican-grid'),
    summary: document.querySelector('#fun-summary'),
    dialog: document.querySelector('#pelican-dialog'),
    dialogTitle: document.querySelector('#pelican-dialog-title'),
    dialogFrame: document.querySelector('#pelican-dialog-frame'),
    dialogClose: document.querySelector('#pelican-dialog-close'),
  };

  let pelicanLoaded = false;

  function renderMatrix() {
    const sorted = [...models].sort(
      (a, b) => b.fun.correctCount - a.fun.correctCount || b.total - a.total,
    );
    const thead = document.createElement('thead');
    const hrow = document.createElement('tr');
    const thModel = document.createElement('th');
    thModel.textContent = '模型';
    const thScore = document.createElement('th');
    thScore.textContent = '通过率';
    hrow.append(thModel, thScore);
    for (const q of questions) {
      const th = document.createElement('th');
      th.textContent = q;
      hrow.append(th);
    }
    thead.append(hrow);

    const tbody = document.createElement('tbody');
    for (const m of sorted) {
      const tr = document.createElement('tr');
      const nameTd = document.createElement('td');
      const strong = document.createElement('strong');
      strong.textContent = m.name;
      nameTd.append(strong);

      const scoreTd = document.createElement('td');
      scoreTd.className = 'num';
      scoreTd.style.fontWeight = '800';
      scoreTd.style.color = m.fun.correctCount >= 22 ? '#0e9478' : '#485063';
      scoreTd.textContent = `${m.fun.correctCount}/${m.fun.totalCount}`;
      scoreTd.title = `${fmtNum(m.fun.score, 1)}%`;

      tr.append(nameTd, scoreTd);
      for (const q of questions) {
        const td = document.createElement('td');
        const ok = m.fun.items?.[q] === 1;
        td.className = ok ? 'cell-ok' : 'cell-fail';
        td.textContent = ok ? '✓' : '✗';
        td.title = `${m.name} · ${q}：${ok ? '通过' : '未通过'}`;
        tr.append(td);
      }
      tbody.append(tr);
    }
    els.matrixTable.replaceChildren(thead, tbody);

    const best = sorted[0];
    const avg = sorted.reduce((s, m) => s + m.fun.score, 0) / sorted.length;
    els.summary.textContent = `最高 ${best.name} (${best.fun.correctCount}/${best.fun.totalCount}) · 均值 ${fmtNum(avg, 1)}%`;
  }

  function renderPelican() {
    if (pelicanLoaded) return;
    pelicanLoaded = true;
    const withPelican = models.filter((m) => m.pelicanUrl);
    const frag = document.createDocumentFragment();
    for (const m of withPelican) {
      const card = document.createElement('article');
      card.className = 'pelican-card';

      const head = document.createElement('div');
      head.className = 'pelican-card-head';
      const titleWrap = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = m.name;
      const meta = document.createElement('span');
      meta.className = 'model-secondary';
      meta.textContent = `${m.org} · 能力总分 ${fmtNum(m.total, 1)}`;
      titleWrap.append(title, meta);

      const zoomBtn = document.createElement('button');
      zoomBtn.type = 'button';
      zoomBtn.className = 'pelican-zoom-btn';
      zoomBtn.textContent = '全屏 ↗';
      zoomBtn.addEventListener('click', () => {
        els.dialogTitle.textContent = `${m.name} · 鹈鹕骑自行车 SVG`;
        els.dialogFrame.src = m.pelicanUrl;
        els.dialog.showModal();
      });
      head.append(titleWrap, zoomBtn);

      const frameWrap = document.createElement('div');
      frameWrap.className = 'pelican-frame-wrap';
      const iframe = document.createElement('iframe');
      iframe.src = m.pelicanUrl;
      iframe.title = `${m.name} 鹈鹕骑自行车 SVG`;
      iframe.setAttribute('sandbox', 'allow-scripts');
      iframe.loading = 'lazy';
      frameWrap.append(iframe);

      card.append(head, frameWrap);
      frag.append(card);
    }
    els.pelicanGrid.replaceChildren(frag);
  }

  function switchTab(tab) {
    els.tabs.forEach((btn) => {
      const sel = btn.dataset.funTab === tab;
      btn.setAttribute('aria-selected', String(sel));
      btn.tabIndex = sel ? 0 : -1;
    });
    els.matrixPane.hidden = tab !== 'matrix';
    els.pelicanPane.hidden = tab !== 'pelican';
    if (tab === 'pelican') renderPelican();
  }

  els.tabs.forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.funTab)));
  els.dialogClose.addEventListener('click', () => {
    els.dialog.close();
    els.dialogFrame.src = 'about:blank';
  });
  els.dialog.addEventListener('click', (e) => {
    if (e.target === els.dialog) {
      els.dialog.close();
      els.dialogFrame.src = 'about:blank';
    }
  });

  renderMatrix();
}
