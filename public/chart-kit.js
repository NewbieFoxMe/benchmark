import { modelIconUrl } from './dom.js';

export const CHART_THEME = {
  grid: 'rgba(148, 163, 204, 0.11)',
  gridStrong: 'rgba(148, 163, 204, 0.2)',
  tick: '#8f9db9',
  label: '#e2e8f8',
  muted: '#9ba8c4',
  tooltipBg: 'rgba(10, 14, 26, 0.96)',
  tooltipBorder: 'rgba(139, 110, 255, 0.45)',
};

export function darkTooltip(extra = {}) {
  return {
    backgroundColor: CHART_THEME.tooltipBg,
    borderColor: CHART_THEME.tooltipBorder,
    borderWidth: 1,
    titleColor: '#f8faff',
    bodyColor: '#cbd5ee',
    padding: 10,
    cornerRadius: 8,
    ...extra,
  };
}

const iconCache = new Map();
const iconWaiters = new Set();

export function preloadModelIcons(items = []) {
  const urls = new Set();
  for (const item of items) {
    const url = typeof item === 'string' ? item : modelIconUrl(item?.name ?? item?.model ?? '', item?.org ?? '');
    if (url) urls.add(url);
  }
  const pending = [];
  for (const url of urls) {
    if (iconCache.has(url)) continue;
    const img = new Image();
    img.decoding = 'async';
    const done = new Promise((resolve) => {
      img.onload = () => {
        iconWaiters.forEach((fn) => fn());
        resolve();
      };
      img.onerror = () => resolve();
    });
    img.src = url;
    iconCache.set(url, img);
    pending.push(done);
  }
  return Promise.all(pending);
}

export function getLoadedIcon(name, org = '') {
  const url = modelIconUrl(name, org);
  if (!url) return null;
  let img = iconCache.get(url);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.onload = () => iconWaiters.forEach((fn) => fn());
    img.src = url;
    iconCache.set(url, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function drawIconBadge(ctx, img, cx, cy, radius, ringColor = '#8b6eff', glow = false) {
  ctx.save();
  if (glow) {
    ctx.shadowColor = ringColor;
    ctx.shadowBlur = 12;
  } else {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
    ctx.shadowBlur = 6;
  }
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#f8faff';
  ctx.fill();
  ctx.lineWidth = glow ? 2.4 : 1.7;
  ctx.strokeStyle = ringColor;
  ctx.stroke();
  ctx.restore();

  if (img) {
    const pad = Math.max(2.5, radius * 0.28);
    const size = (radius - pad) * 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 1.2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size);
    ctx.restore();
  }
}

export function barIconsPlugin(id, getItem, { radius = 9, offset = 16 } = {}) {
  return {
    id,
    afterDatasetsDraw(chart) {
      const bars = chart.getDatasetMeta(0)?.data;
      if (!bars) return;
      const ctx = chart.ctx;
      const yScale = chart.scales.y;
      const cx = Math.max(radius + 3, yScale.right - offset);
      bars.forEach((bar, i) => {
        const item = getItem(i);
        if (!item) return;
        const img = getLoadedIcon(item.name, item.org);
        if (!img) return;
        drawIconBadge(ctx, img, cx, bar.y, radius, item.ring ?? 'rgba(148,163,204,0.45)', false);
      });
    },
  };
}

export function registerChartIconRedraw(chart) {
  const redraw = () => {
    if (chart && !chart._destroyed && chart.ctx) chart.draw();
  };
  iconWaiters.add(redraw);
  const origDestroy = chart.destroy.bind(chart);
  chart.destroy = () => {
    chart._destroyed = true;
    iconWaiters.delete(redraw);
    origDestroy();
  };
  return chart;
}

export function horizontalGradient(ctx, area, from, to) {
  if (!area) return from;
  const grad = ctx.createLinearGradient(area.left, 0, area.right, 0);
  grad.addColorStop(0, from);
  grad.addColorStop(1, to);
  return grad;
}

export function scatterLogoPlugin(id, getMeta, { radius = 12, frontierRadius = 15 } = {}) {
  return {
    id,
    afterDatasetsDraw(chart) {
      const ctx = chart.ctx;
      const items = [];
      chart.data.datasets.forEach((ds, dsIdx) => {
        const meta = chart.getDatasetMeta(dsIdx);
        if (!meta || meta.hidden) return;
        meta.data.forEach((pt, idx) => {
          const info = getMeta(ds, dsIdx, idx);
          if (!info) return;
          items.push({ x: pt.x, y: pt.y, ...info });
        });
      });

      // Draw non-frontier first, frontier on top
      items.sort((a, b) => Number(a.frontier) - Number(b.frontier));
      for (const it of items) {
        const r = it.frontier ? frontierRadius : radius;
        const img = getLoadedIcon(it.name, it.org);
        drawIconBadge(ctx, img, it.x, it.y, r, it.ring, it.frontier);
      }

      // Collision-free crisp labels
      const placed = items.map((it) => {
        const r = (it.frontier ? frontierRadius : radius) + 3;
        return { x1: it.x - r, x2: it.x + r, y1: it.y - r, y2: it.y + r };
      });
      const overlaps = (box) => placed.some((b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2));
      const area = chart.chartArea;

      ctx.save();
      ctx.textBaseline = 'middle';
      const labelOrder = [...items].sort((a, b) => Number(b.frontier) - Number(a.frontier) || a.x - b.x);
      for (const it of labelOrder) {
        const r = it.frontier ? frontierRadius : radius;
        ctx.font = it.frontier ? '800 11.5px Inter, system-ui, sans-serif' : '600 10.5px Inter, system-ui, sans-serif';
        const tw = ctx.measureText(it.name).width;
        const w = tw + 10;
        const h = 16;
        const pad = r + 7;
        const candidates = [
          { dx: pad, dy: it.frontier ? -10 : 0, align: 'left' },
          { dx: -pad, dy: 0, align: 'right' },
          { dx: 0, dy: -(r + 12), align: 'center' },
          { dx: 0, dy: r + 13, align: 'center' },
          { dx: pad, dy: -17, align: 'left' },
          { dx: pad, dy: 17, align: 'left' },
          { dx: -pad, dy: -17, align: 'right' },
          { dx: -pad, dy: 17, align: 'right' },
          { dx: 0, dy: -(r + 28), align: 'center', leader: true },
          { dx: 0, dy: r + 29, align: 'center', leader: true },
          { dx: pad + 18, dy: -26, align: 'left', leader: true },
          { dx: -pad - 18, dy: -26, align: 'right', leader: true },
          { dx: pad + 18, dy: 28, align: 'left', leader: true },
          { dx: -pad - 18, dy: 28, align: 'right', leader: true },
          { dx: 0, dy: r + 44, align: 'center', leader: true },
        ];
        let chosen = candidates[candidates.length - 1];
        for (const c of candidates) {
          const tx = it.x + c.dx;
          const ty = it.y + c.dy;
          const x1 = c.align === 'left' ? tx - 4 : c.align === 'right' ? tx - tw - 6 : tx - w / 2;
          const box = { x1, x2: x1 + w, y1: ty - h / 2, y2: ty + h / 2 };
          if (box.x1 >= area.left - 4 && box.x2 <= area.right + 16 && box.y1 >= area.top - 16 && box.y2 <= area.bottom + 8 && !overlaps(box)) {
            chosen = c;
            placed.push(box);
            break;
          }
        }
        const tx = it.x + chosen.dx;
        const ty = it.y + chosen.dy;
        if (chosen.leader) {
          ctx.strokeStyle = 'rgba(148, 163, 208, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(it.x, it.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }
        const bx = chosen.align === 'left' ? tx - 4 : chosen.align === 'right' ? tx - tw - 4 : tx - tw / 2 - 4;
        ctx.fillStyle = 'rgba(7, 9, 17, 0.78)';
        ctx.fillRect(bx, ty - 8, tw + 8, 16);
        ctx.fillStyle = it.frontier ? '#ffffff' : '#c6d1ea';
        ctx.textAlign = chosen.align;
        ctx.fillText(it.name, tx, ty);
      }
      ctx.restore();
    },
  };
}
