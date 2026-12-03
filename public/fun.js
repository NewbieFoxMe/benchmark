import { fmtNum } from './data-model.js';
import { el, iconEl } from './dom.js';

export function initFun(dataset) {
  const models = dataset.models;
  const questions = dataset.funQuestions;
  const els = {
    matrixTable: document.querySelector('#fun-matrix-table'),
    pelicanGrid: document.querySelector('#pelican-grid'),
    summary: document.querySelector('#fun-summary'),
    dialog: document.querySelector('#pelican-dialog'),
    dialogTitle: document.querySelector('#pelican-dialog-title'),
    dialogFrame: document.querySelector('#pelican-dialog-frame'),
    dialogClose: document.querySelector('#pelican-dialog-close'),
  };

  function openPelican(model) {
    els.dialogTitle.textContent = `${model.name} · 鹈鹕骑自行车 SVG`;
    els.dialogFrame.src = model.pelicanUrl;
    els.dialog.showModal();
  }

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
      const row = el('div', 'model-with-icon');
      const ic = iconEl(m.name, m.org, 16);
      if (ic) {
        ic.className = 'model-icon-sm';
        row.append(ic);
      }
      row.append(el('strong', '', m.name));
      nameTd.append(row);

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
    const withPelican = models.filter((m) => m.pelicanUrl);
    const frag = document.createDocumentFragment();
    for (const m of withPelican) {
      const card = document.createElement('article');
      card.className = 'pelican-card';

      const head = document.createElement('div');
      head.className = 'pelican-card-head';
      const titleRow = el('div', 'model-with-icon');
      const ic = iconEl(m.name, m.org, 22);
      if (ic) titleRow.append(ic);
      const titleWrap = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = m.name;
      const meta = document.createElement('span');
      meta.className = 'model-secondary';
      meta.textContent = `${m.org} · 能力总分 ${fmtNum(m.total, 1)}`;
      titleWrap.append(title, meta);
      titleRow.append(titleWrap);

      const zoomBtn = document.createElement('button');
      zoomBtn.type = 'button';
      zoomBtn.className = 'pelican-zoom-btn';
      zoomBtn.textContent = '播放动画 ↗';
      zoomBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openPelican(m);
      });
      head.append(titleRow, zoomBtn);

      const frameWrap = document.createElement('div');
      frameWrap.className = 'pelican-frame-wrap';
      frameWrap.style.cursor = 'pointer';
      frameWrap.title = `点击播放 ${m.name} 的完整 SVG 动画`;
      frameWrap.addEventListener('click', () => openPelican(m));

      const img = document.createElement('img');
      img.src = m.pelicanUrl.replace(/\.html$/, '.webp');
      img.alt = `${m.name} 鹈鹕骑自行车预览`;
      img.width = 800;
      img.height = 500;
      img.loading = 'lazy';
      img.decoding = 'async';
      const playTag = document.createElement('span');
      playTag.className = 'pelican-play-hint';
      playTag.textContent = '▶ 播放交互动画';
      frameWrap.append(img, playTag);

      card.append(head, frameWrap);
      frag.append(card);
    }
    els.pelicanGrid.replaceChildren(frag);
  }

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
  renderPelican();
}
