import {
  Chart,
  Filler,
  LineController,
  LineElement,
  LinearScale,
  LogarithmicScale,
  PointElement,
  ScatterController,
  Tooltip,
  type ChartDataset,
  type ChartType,
  type Plugin,
  type TooltipCallbacks,
  type TooltipOptions,
} from 'chart.js';
import { modelIconMeta, modelIconUrl, type IconDarkMode } from './model-icons';

Chart.register(
  Filler,
  LineController,
  LineElement,
  LinearScale,
  LogarithmicScale,
  PointElement,
  ScatterController,
  Tooltip,
);

export function highlightCurveDataset(
  chart: Chart | null,
  colors: string[],
  focusedIdx: number,
  baseWidth = 2.6,
) {
  if (!chart) return;
  chart.data.datasets.forEach((ds, i) => {
    const base = colors[i];
    if (!base) return;
    const dim = focusedIdx >= 0 && i !== focusedIdx;
    ds.borderColor = dim ? `${base}2b` : base;
    ds.backgroundColor = dim ? `${base}2b` : base;
    (ds as { borderWidth?: number }).borderWidth = i === focusedIdx ? 4.2 : baseWidth;
  });
  chart.update('none');
}

export const CHART_ANIM = { duration: 320, easing: 'easeOutQuart' as const };

export function getChartTheme(isDark: boolean) {
  return isDark
    ? {
        grid: 'rgba(148, 163, 204, 0.09)',
        gridStrong: 'rgba(148, 163, 204, 0.18)',
        tick: '#8b99b6',
        label: '#e6ecf9',
        muted: '#9ba8c4',
        labelPill: 'rgba(11, 15, 28, 0.84)',
        labelPillBorder: 'rgba(148, 163, 208, 0.22)',
        frontierPill: 'rgba(6, 36, 32, 0.88)',
        frontierPillBorder: 'rgba(16, 217, 163, 0.45)',
        frontierText: '#ffffff',
        normalText: '#cbd5ee',
        leader: 'rgba(148, 163, 208, 0.36)',
        crosshair: 'rgba(167, 139, 250, 0.45)',
        crosshairBg: '#1c1936',
        crosshairText: '#e9ddff',
        tooltipBg: 'rgba(9, 13, 25, 0.94)',
        tooltipBorder: 'rgba(139, 110, 255, 0.42)',
        tooltipTitle: '#f8faff',
        tooltipBody: '#cbd5ee',
        pointBorder: '#0c101d',
        sweetZoneTop: 'rgba(16, 217, 163, 0.11)',
        sweetZoneBot: 'rgba(16, 217, 163, 0)',
        sweetText: 'rgba(110, 245, 205, 0.55)',
        sloDim: 'rgba(7, 9, 17, 0.45)',
      }
    : {
        grid: 'rgba(15, 23, 42, 0.065)',
        gridStrong: 'rgba(15, 23, 42, 0.13)',
        tick: '#64748b',
        label: '#1e293b',
        muted: '#475569',
        labelPill: 'rgba(255, 255, 255, 0.92)',
        labelPillBorder: 'rgba(15, 23, 42, 0.12)',
        frontierPill: 'rgba(236, 253, 245, 0.95)',
        frontierPillBorder: 'rgba(16, 185, 129, 0.45)',
        frontierText: '#064e3b',
        normalText: '#334155',
        leader: 'rgba(100, 116, 139, 0.38)',
        crosshair: 'rgba(109, 74, 255, 0.42)',
        crosshairBg: '#ede9fe',
        crosshairText: '#4c1d95',
        tooltipBg: 'rgba(255, 255, 255, 0.97)',
        tooltipBorder: 'rgba(109, 74, 255, 0.28)',
        tooltipTitle: '#0f172a',
        tooltipBody: '#334155',
        pointBorder: '#ffffff',
        sweetZoneTop: 'rgba(16, 185, 129, 0.1)',
        sweetZoneBot: 'rgba(16, 185, 129, 0)',
        sweetText: 'rgba(5, 150, 105, 0.65)',
        sloDim: 'rgba(15, 23, 42, 0.05)',
      };
}

export type TooltipExtra<T extends ChartType = ChartType> = Omit<Partial<TooltipOptions<T>>, 'callbacks'> & {
  callbacks?: Partial<TooltipCallbacks<T>>;
};

export function chartTooltip<T extends ChartType = ChartType>(
  isDark: boolean,
  extra: TooltipExtra<T> = {},
): TooltipExtra<T> {
  const t = getChartTheme(isDark);
  return {
    backgroundColor: t.tooltipBg,
    borderColor: t.tooltipBorder,
    borderWidth: 1,
    titleColor: t.tooltipTitle,
    bodyColor: t.tooltipBody,
    padding: 11,
    cornerRadius: 10,
    ...extra,
  };
}

const iconCache = new Map<string, HTMLImageElement>();
const iconWaiters = new Set<() => void>();

export function subscribeIconLoad(cb: () => void): () => void {
  iconWaiters.add(cb);
  return () => iconWaiters.delete(cb);
}

export function preloadModelIcons(items: Array<string | { name?: string; model?: string; org?: string }> = []) {
  const urls = new Set<string>();
  for (const item of items) {
    const url = typeof item === 'string' ? item : modelIconUrl(item?.name ?? item?.model ?? '', item?.org ?? '');
    if (url) urls.add(url);
  }
  for (const url of urls) {
    if (iconCache.has(url)) continue;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => iconWaiters.forEach((fn) => fn());
    img.src = url;
    iconCache.set(url, img);
  }
}

export function getLoadedIcon(name: string, org = ''): HTMLImageElement | null {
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

const CANVAS_DARK_FILTER: Record<IconDarkMode, string> = {
  none: 'none',
  invert: 'invert(1)',
  'invert-hue': 'invert(1) hue-rotate(180deg)',
  brighten: 'brightness(1.45) saturate(1.1)',
};

export function drawIconBadge(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number,
  ringColor = '#8b6eff',
  glow = false,
  isDark = true,
  darkMode: IconDarkMode = 'none',
) {
  ctx.save();
  if (glow) {
    // Soft borderless radial aura for Pareto/sweet-spot highlights
    const aura = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.7);
    aura.addColorStop(0, `${ringColor}${isDark ? '52' : '38'}`);
    aura.addColorStop(0.55, `${ringColor}${isDark ? '1c' : '12'}`);
    aura.addColorStop(1, `${ringColor}00`);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.7, 0, Math.PI * 2);
    ctx.fillStyle = aura;
    ctx.fill();
  }

  if (img) {
    const size = radius * 1.8;
    const filter = isDark ? CANVAS_DARK_FILTER[darkMode] : 'none';
    if (filter !== 'none') ctx.filter = filter;
    ctx.drawImage(img, cx - size / 2, cy - size / 2, size, size);
  } else {
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4, radius * 0.45), 0, Math.PI * 2);
    ctx.fillStyle = ringColor;
    ctx.fill();
  }
  ctx.restore();
}

function drawRoundedPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke?: string,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

/**
 * Interactive TradingView/Linear-style crosshair with floating axis value pills.
 */
export function crosshairPlugin(
  id: string,
  isDark: boolean,
  fmtX: (v: number) => string,
  fmtY: (v: number) => string,
): Plugin {
  const posMap = new WeakMap<Chart, { x: number; y: number } | null>();
  return {
    id,
    afterEvent(chart, args) {
      const ev = args.event;
      const a = chart.chartArea;
      if (
        ev.type === 'mousemove'
        && ev.x != null
        && ev.y != null
        && ev.x >= a.left
        && ev.x <= a.right
        && ev.y >= a.top
        && ev.y <= a.bottom
      ) {
        posMap.set(chart, { x: ev.x, y: ev.y });
        args.changed = true;
      } else if (ev.type === 'mouseout') {
        if (posMap.get(chart)) {
          posMap.set(chart, null);
          args.changed = true;
        }
      }
    },
    afterDatasetsDraw(chart) {
      const pos = posMap.get(chart);
      if (!pos) return;
      const a = chart.chartArea;
      const t = getChartTheme(isDark);
      const ctx = chart.ctx;
      ctx.save();
      ctx.strokeStyle = t.crosshair;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(pos.x, a.top);
      ctx.lineTo(pos.x, a.bottom);
      ctx.moveTo(a.left, pos.y);
      ctx.lineTo(a.right, pos.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const xv = chart.scales.x.getValueForPixel(pos.x);
      const yv = chart.scales.y.getValueForPixel(pos.y);
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';

      if (xv != null && Number.isFinite(xv)) {
        const txt = fmtX(xv);
        const w = ctx.measureText(txt).width + 12;
        const bx = Math.max(a.left, Math.min(a.right - w, pos.x - w / 2));
        drawRoundedPill(ctx, bx, a.bottom + 4, w, 17, t.crosshairBg, t.crosshair);
        ctx.fillStyle = t.crosshairText;
        ctx.fillText(txt, bx + w / 2, a.bottom + 12.5);
      }
      if (yv != null && Number.isFinite(yv)) {
        const txt = fmtY(yv);
        const w = ctx.measureText(txt).width + 10;
        const bx = Math.max(2, a.left - w - 4);
        drawRoundedPill(ctx, bx, pos.y - 8.5, w, 17, t.crosshairBg, t.crosshair);
        ctx.fillStyle = t.crosshairText;
        ctx.fillText(txt, bx + w / 2, pos.y);
      }
      ctx.restore();
    },
  };
}

/**
 * Soft radial/linear atmosphere highlight for sweet-spot quadrant + clean subtle grid backdrop.
 */
export function sweetSpotZonePlugin(id: string, isDark: boolean, label = '高分低价 · 甜点区'): Plugin {
  return {
    id,
    beforeDatasetsDraw(chart) {
      const { left, top, width, height } = chart.chartArea;
      const t = getChartTheme(isDark);
      const ctx = chart.ctx;
      ctx.save();
      const grad = ctx.createRadialGradient(left, top, 8, left + width * 0.2, top + height * 0.18, Math.max(width, height) * 0.65);
      grad.addColorStop(0, t.sweetZoneTop);
      grad.addColorStop(1, t.sweetZoneBot);
      ctx.fillStyle = grad;
      ctx.fillRect(left, top, width, height);

      ctx.font = '700 10px Inter, system-ui, sans-serif';
      const tw = ctx.measureText(label).width;
      drawRoundedPill(ctx, left + 10, top + 8, tw + 16, 20, t.frontierPill, t.frontierPillBorder);
      ctx.fillStyle = t.sweetText;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, left + 18, top + 18);
      ctx.restore();
    },
  };
}

/**
 * Draws a soft luminous gradient wash under the Pareto frontier curve (dataset 0).
 */
export function frontierGlowPlugin(id: string, isDark: boolean, datasetIndex = 0): Plugin {
  return {
    id,
    beforeDatasetDraw(chart, args) {
      if (args.index !== datasetIndex) return;
      const pts = chart.getDatasetMeta(datasetIndex)?.data;
      if (!pts || pts.length < 2) return;
      const { bottom } = chart.chartArea;
      const ctx = chart.ctx;
      ctx.save();
      const grad = ctx.createLinearGradient(0, chart.chartArea.top, 0, bottom);
      grad.addColorStop(0, isDark ? 'rgba(16, 217, 163, 0.16)' : 'rgba(16, 185, 129, 0.13)');
      grad.addColorStop(0.65, isDark ? 'rgba(16, 217, 163, 0.03)' : 'rgba(16, 185, 129, 0.02)');
      grad.addColorStop(1, 'rgba(16, 217, 163, 0)');
      ctx.beginPath();
      ctx.moveTo(pts[0].x, bottom);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, bottom);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    },
  };
}

/**
 * Draws a vendor logo badge at the peak (leftmost/highest) point of each visible serving curve.
 */
export function curvePeakIconsPlugin(
  id: string,
  isDark: boolean,
  getCurveInfo: (dsIdx: number) => { name: string; org?: string; color: string } | null,
): Plugin {
  return {
    id,
    afterDatasetsDraw(chart) {
      const ctx = chart.ctx;
      chart.data.datasets.forEach((_ds, dsIdx) => {
        const meta = chart.getDatasetMeta(dsIdx);
        if (!meta || meta.hidden || !meta.data.length) return;
        const info = getCurveInfo(dsIdx);
        if (!info) return;
        // Pick the highest Y (smallest pixel y) point on this curve
        let peak = meta.data[0];
        for (const pt of meta.data) {
          if (pt.y < peak.y) peak = pt;
        }
        const img = getLoadedIcon(info.name, info.org ?? '');
        const darkMode = modelIconMeta(info.name, info.org ?? '')?.darkMode ?? 'none';
        drawIconBadge(ctx, img, peak.x, peak.y, 10, info.color, false, isDark, darkMode);
      });
    },
  };
}

export function scatterLogoPlugin(
  id: string,
  isDark: boolean,
  getMeta: (ds: ChartDataset, dsIdx: number, idx: number) => {
    name: string;
    org?: string;
    tag?: string;
    frontier: boolean;
    ring: string;
    radius?: number;
  } | null,
  { radius = 12, frontierRadius = 15 } = {},
): Plugin {
  return {
    id,
    afterDatasetsDraw(chart) {
      const ctx = chart.ctx;
      const t = getChartTheme(isDark);
      const items: Array<{ x: number; y: number; name: string; org?: string; tag?: string; frontier: boolean; ring: string; r: number }> = [];
      chart.data.datasets.forEach((ds, dsIdx) => {
        const meta = chart.getDatasetMeta(dsIdx);
        if (!meta || meta.hidden) return;
        meta.data.forEach((pt, idx) => {
          const info = getMeta(ds, dsIdx, idx);
          if (info) {
            items.push({
              x: pt.x,
              y: pt.y,
              name: info.name,
              org: info.org,
              tag: info.tag,
              frontier: info.frontier,
              ring: info.ring,
              r: info.radius ?? (info.frontier ? frontierRadius : radius),
            });
          }
        });
      });

      items.sort((a, b) => Number(a.frontier) - Number(b.frontier));
      for (const it of items) {
        const darkMode = modelIconMeta(it.name, it.org ?? '')?.darkMode ?? 'none';
        drawIconBadge(ctx, getLoadedIcon(it.name, it.org ?? ''), it.x, it.y, it.r, it.ring, it.frontier, isDark, darkMode);
      }

      const placed = items.map((it) => ({
        x1: it.x - it.r - 4,
        x2: it.x + it.r + 4,
        y1: it.y - it.r - 4,
        y2: it.y + it.r + 4,
      }));
      const overlapArea = (box: { x1: number; x2: number; y1: number; y2: number }) =>
        placed.reduce((sum, b) => {
          const ox = Math.max(0, Math.min(box.x2, b.x2) - Math.max(box.x1, b.x1));
          const oy = Math.max(0, Math.min(box.y2, b.y2) - Math.max(box.y1, b.y1));
          return sum + ox * oy;
        }, 0);
      const area = chart.chartArea;

      ctx.save();
      ctx.textBaseline = 'middle';
      for (const it of [...items].sort((a, b) => Number(b.frontier) - Number(a.frontier) || a.x - b.x)) {
        const text = it.tag ? `${it.name} · ${it.tag}` : it.name;
        ctx.font = it.frontier ? '800 11px Inter, system-ui, sans-serif' : '600 10.5px Inter, system-ui, sans-serif';
        const tw = ctx.measureText(text).width;
        const w = tw + 14;
        const h = 19;
        const pad = it.r + 8;
        const candidates: Array<{ dx: number; dy: number; align: CanvasTextAlign; leader?: boolean }> = [
          { dx: pad, dy: it.frontier ? -10 : 0, align: 'left' },
          { dx: -pad, dy: 0, align: 'right' },
          { dx: 0, dy: -(it.r + 14), align: 'center' },
          { dx: 0, dy: it.r + 15, align: 'center' },
          { dx: pad, dy: -20, align: 'left' },
          { dx: pad, dy: 20, align: 'left' },
          { dx: -pad, dy: -20, align: 'right' },
          { dx: -pad, dy: 20, align: 'right' },
          { dx: 0, dy: -(it.r + 32), align: 'center', leader: true },
          { dx: 0, dy: it.r + 33, align: 'center', leader: true },
          { dx: pad + 20, dy: -28, align: 'left', leader: true },
          { dx: -pad - 20, dy: -28, align: 'right', leader: true },
          { dx: pad + 20, dy: 30, align: 'left', leader: true },
          { dx: -pad - 20, dy: 30, align: 'right', leader: true },
          { dx: pad + 34, dy: -44, align: 'left', leader: true },
          { dx: -pad - 34, dy: -44, align: 'right', leader: true },
          { dx: pad + 34, dy: 44, align: 'left', leader: true },
          { dx: -pad - 34, dy: 44, align: 'right', leader: true },
          { dx: 0, dy: -(it.r + 52), align: 'center', leader: true },
          { dx: 0, dy: it.r + 52, align: 'center', leader: true },
        ];
        let chosen = candidates[0];
        let chosenBox = { x1: 0, x2: 0, y1: 0, y2: 0 };
        let bestPenalty = Infinity;
        for (const c of candidates) {
          const tx = it.x + c.dx;
          const ty = it.y + c.dy;
          const x1 = c.align === 'left' ? tx - 7 : c.align === 'right' ? tx - tw - 7 : tx - w / 2;
          const box = { x1, x2: x1 + w, y1: ty - h / 2, y2: ty + h / 2 };
          const oob = box.x1 < area.left - 4 || box.x2 > area.right + 16 || box.y1 < area.top - 16 || box.y2 > area.bottom + 10;
          const pen = overlapArea(box) + (oob ? 50000 : 0);
          if (pen < bestPenalty) {
            bestPenalty = pen;
            chosen = c;
            chosenBox = box;
            if (pen === 0) break;
          }
        }
        placed.push(chosenBox);
        const tx = it.x + chosen.dx;
        const ty = it.y + chosen.dy;
        if (chosen.leader) {
          ctx.strokeStyle = t.leader;
          ctx.lineWidth = 1;
          ctx.setLineDash([2, 2]);
          ctx.beginPath();
          ctx.moveTo(it.x, it.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        const bx = chosen.align === 'left' ? tx - 7 : chosen.align === 'right' ? tx - tw - 7 : tx - w / 2;
        drawRoundedPill(
          ctx,
          bx,
          ty - h / 2,
          w,
          h,
          it.frontier ? t.frontierPill : t.labelPill,
          it.frontier ? t.frontierPillBorder : t.labelPillBorder,
        );
        ctx.fillStyle = it.frontier ? t.frontierText : t.normalText;
        ctx.textAlign = chosen.align;
        ctx.fillText(text, tx, ty);
      }
      ctx.restore();
    },
  };
}
