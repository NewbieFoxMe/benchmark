import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  LogarithmicScale,
  PointElement,
  RadarController,
  RadialLinearScale,
  ScatterController,
  Tooltip,
  type ChartArea,
  type ChartDataset,
  type ChartType,
  type Plugin,
  type TooltipCallbacks,
  type TooltipOptions,
} from 'chart.js';
import { modelIconUrl } from './model-icons';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  Filler,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  LogarithmicScale,
  PointElement,
  RadarController,
  RadialLinearScale,
  ScatterController,
  Tooltip,
);

export const CHART_THEME = {
  grid: 'rgba(148, 163, 204, 0.11)',
  gridStrong: 'rgba(148, 163, 204, 0.2)',
  tick: '#8f9db9',
  label: '#e2e8f8',
  muted: '#9ba8c4',
  tooltipBg: 'rgba(10, 14, 26, 0.96)',
  tooltipBorder: 'rgba(139, 110, 255, 0.45)',
};

export type DarkTooltipExtra<T extends ChartType = ChartType> = Omit<Partial<TooltipOptions<T>>, 'callbacks'> & {
  callbacks?: Partial<TooltipCallbacks<T>>;
};

export function darkTooltip<T extends ChartType = ChartType>(
  extra: DarkTooltipExtra<T> = {},
): DarkTooltipExtra<T> {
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

export function drawIconBadge(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  cx: number,
  cy: number,
  radius: number,
  ringColor = '#8b6eff',
  glow = false,
) {
  ctx.save();
  ctx.shadowColor = glow ? ringColor : 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = glow ? 12 : 6;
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

export function barIconsPlugin(
  id: string,
  getItem: (idx: number) => { name: string; org?: string; ring?: string } | null,
  { radius = 9, offset = 14 } = {},
): Plugin {
  return {
    id,
    afterDatasetsDraw(chart) {
      const bars = chart.getDatasetMeta(0)?.data;
      if (!bars) return;
      const cx = Math.max(radius + 3, chart.scales.y.right - offset);
      bars.forEach((bar, i) => {
        const item = getItem(i);
        if (!item) return;
        const img = getLoadedIcon(item.name, item.org ?? '');
        if (!img) return;
        drawIconBadge(chart.ctx, img, cx, bar.y, radius, item.ring ?? 'rgba(148,163,204,0.45)', false);
      });
    },
  };
}

export function inlineValuePlugin(id: string, formatter: (v: number, i: number) => string, color = '#e2e8f8'): Plugin {
  return {
    id,
    afterDatasetsDraw(chart) {
      const bars = chart.getDatasetMeta(0)?.data;
      const data = chart.data.datasets[0]?.data as Array<number | null>;
      if (!bars || !data) return;
      const ctx = chart.ctx;
      ctx.save();
      ctx.font = '700 11px Inter, system-ui, sans-serif';
      ctx.fillStyle = color;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      bars.forEach((bar, i) => {
        const v = data[i];
        if (v == null) return;
        ctx.fillText(formatter(v, i), bar.x + 8, bar.y);
      });
      ctx.restore();
    },
  };
}

export function horizontalGradient(ctx: CanvasRenderingContext2D, area: ChartArea | undefined, from: string, to: string) {
  if (!area) return from;
  const grad = ctx.createLinearGradient(area.left, 0, area.right, 0);
  grad.addColorStop(0, from);
  grad.addColorStop(1, to);
  return grad;
}

export function scatterLogoPlugin(
  id: string,
  getMeta: (ds: ChartDataset, dsIdx: number, idx: number) => { name: string; org?: string; frontier: boolean; ring: string } | null,
  { radius = 12, frontierRadius = 15 } = {},
): Plugin {
  return {
    id,
    afterDatasetsDraw(chart) {
      const ctx = chart.ctx;
      const items: Array<{ x: number; y: number; name: string; org?: string; frontier: boolean; ring: string }> = [];
      chart.data.datasets.forEach((ds, dsIdx) => {
        const meta = chart.getDatasetMeta(dsIdx);
        if (!meta || meta.hidden) return;
        meta.data.forEach((pt, idx) => {
          const info = getMeta(ds, dsIdx, idx);
          if (info) items.push({ x: pt.x, y: pt.y, ...info });
        });
      });

      items.sort((a, b) => Number(a.frontier) - Number(b.frontier));
      for (const it of items) {
        const r = it.frontier ? frontierRadius : radius;
        drawIconBadge(ctx, getLoadedIcon(it.name, it.org ?? ''), it.x, it.y, r, it.ring, it.frontier);
      }

      const placed = items.map((it) => {
        const r = (it.frontier ? frontierRadius : radius) + 3;
        return { x1: it.x - r, x2: it.x + r, y1: it.y - r, y2: it.y + r };
      });
      const overlaps = (box: { x1: number; x2: number; y1: number; y2: number }) =>
        placed.some((b) => !(box.x2 < b.x1 || box.x1 > b.x2 || box.y2 < b.y1 || box.y1 > b.y2));
      const area = chart.chartArea;

      ctx.save();
      ctx.textBaseline = 'middle';
      for (const it of [...items].sort((a, b) => Number(b.frontier) - Number(a.frontier) || a.x - b.x)) {
        const r = it.frontier ? frontierRadius : radius;
        ctx.font = it.frontier ? '800 11.5px Inter, system-ui, sans-serif' : '600 10.5px Inter, system-ui, sans-serif';
        const tw = ctx.measureText(it.name).width;
        const w = tw + 10;
        const h = 16;
        const pad = r + 7;
        const candidates: Array<{ dx: number; dy: number; align: CanvasTextAlign; leader?: boolean }> = [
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
