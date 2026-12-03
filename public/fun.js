import { fmtNum } from './data-model.js';
import { el, iconEl } from './dom.js';

export function initFun(dataset) {
  const models = dataset.models;
  const questions = dataset.funQuestions;
  const els = {
    matrixTable: document.querySelector('#fun-matrix-table'),
    pelicanGrid: document.querySelector('#pelican-grid'),
    togglePlay: document.querySelector('#pelican-toggle-play'),
    summary: document.querySelector('#fun-summary'),
    dialog: document.querySelector('#pelican-dialog'),
    dialogTitle: document.querySelector('#pelican-dialog-title'),
    dialogFrame: document.querySelector('#pelican-dialog-frame'),
    dialogClose: document.querySelector('#pelican-dialog-close'),
  };

  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  let globalPaused = reducedMotion;
  const videos = [];
  const visibleVideos = new Set();

  function syncVideo(video) {
    if (!globalPaused && !els.dialog.open && visibleVideos.has(video)) {
      if (!video.src && video.dataset.src) {
        video.src = video.dataset.src;
      }
      if (video.paused) video.play().catch(() => {});
    } else if (!video.paused) {
      video.pause();
    }
  }

  function syncAllVideos() {
    videos.forEach(syncVideo);
    if (els.togglePlay) {
      els.togglePlay.textContent = globalPaused ? '全部播放 ▶' : '暂停全部 ⏸';
      els.togglePlay.setAttribute('aria-pressed', String(globalPaused));
    }
  }

  function openPelican(model) {
    els.dialogTitle.textContent = `${model.name} · 鹈鹕骑自行车（原版交互 SVG）`;
    els.dialogFrame.src = model.pelicanUrl;
    els.dialog.showModal();
    syncAllVideos();
  }

  function closePelican() {
    if (els.dialog.open) els.dialog.close();
  }

  function renderMatrix() {
    const sorted = [...models].sort(
      (a, b) => b.fun.correctCount - a.fun.correctCount || b.total - a.total,
    );
    const thead = document.createElement('thead');
    const hrow = document.createElement('tr');
    hrow.append(el('th', '', '模型'), el('th', '', '通过率'));
    for (const q of questions) hrow.append(el('th', '', q));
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

      const scoreTd = el('td', 'num', `${m.fun.correctCount}/${m.fun.totalCount}`);
      scoreTd.style.fontWeight = '800';
      scoreTd.style.color = m.fun.correctCount >= 22 ? '#0e9478' : '#485063';
      scoreTd.title = `${fmtNum(m.fun.score, 1)}%`;

      tr.append(nameTd, scoreTd);
      for (const q of questions) {
        const ok = m.fun.items?.[q] === 1;
        const td = el('td', ok ? 'cell-ok' : 'cell-fail', ok ? '✓' : '✗');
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
    const observer = 'IntersectionObserver' in window
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) visibleVideos.add(entry.target);
              else visibleVideos.delete(entry.target);
              syncVideo(entry.target);
            }
          },
          { rootMargin: '120px 0px', threshold: 0.05 },
        )
      : null;

    const frag = document.createDocumentFragment();
    for (const m of withPelican) {
      const card = el('article', 'pelican-card');

      const head = el('div', 'pelican-card-head');
      const titleRow = el('div', 'model-with-icon');
      const ic = iconEl(m.name, m.org, 22);
      if (ic) titleRow.append(ic);
      const titleWrap = el('div');
      titleWrap.append(
        el('strong', '', m.name),
        el('span', 'model-secondary', `${m.org} · 能力总分 ${fmtNum(m.total, 1)}`),
      );
      titleRow.append(titleWrap);

      const zoomBtn = el('button', 'pelican-zoom-btn', '交互全屏 ↗');
      zoomBtn.type = 'button';
      zoomBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openPelican(m);
      });
      head.append(titleRow, zoomBtn);

      const frameWrap = el('div', 'pelican-frame-wrap');
      frameWrap.style.cursor = 'pointer';
      frameWrap.title = `点击全屏查看 ${m.name} 的原版交互 SVG`;
      frameWrap.addEventListener('click', () => openPelican(m));

      const video = document.createElement('video');
      video.loop = true;
      video.defaultMuted = true;
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.preload = 'none';
      video.poster = m.pelicanUrl.replace(/\.html$/, '.webp');
      video.dataset.src = m.pelicanUrl.replace(/\.html$/, '.mp4');
      video.width = 640;
      video.height = 400;
      video.setAttribute('aria-label', `${m.name} 鹈鹕骑自行车动画`);
      videos.push(video);
      if (observer) {
        observer.observe(video);
      } else {
        visibleVideos.add(video);
        syncVideo(video);
      }

      frameWrap.append(video, el('span', 'pelican-play-hint', '↗ 交互全屏'));
      card.append(head, frameWrap);
      frag.append(card);
    }
    els.pelicanGrid.replaceChildren(frag);
    syncAllVideos();
  }

  els.togglePlay?.addEventListener('click', () => {
    globalPaused = !globalPaused;
    syncAllVideos();
  });
  els.dialogClose.addEventListener('click', closePelican);
  els.dialog.addEventListener('click', (e) => {
    if (e.target === els.dialog) closePelican();
  });
  els.dialog.addEventListener('close', () => {
    els.dialogFrame.src = 'about:blank';
    syncAllVideos();
  });

  renderMatrix();
  renderPelican();
}
