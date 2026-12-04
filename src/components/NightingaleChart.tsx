import { useMemo } from 'react';
import { cn } from 'cn';
import { ModelIcon } from '@/components/ModelIdentity';
import { fmtNum } from '@/lib/data-model';
import type { CapabilityDim, CapabilityModel } from '@/lib/types';

type DimKey = Exclude<CapabilityDim, 'total'>;

export interface NightingaleDimension {
  id: DimKey;
  label: string;
}

const CX = 210;
const CY = 210;
const R_INNER = 46;
const R_MAX = 166;
const R_TICKS = [50, 75, 100] as const;
const MIN_SCORE = 30;
const MAX_SCORE = 100;
const QUAD_GAP_DEG = 10;

const DEG = Math.PI / 180;

function scoreToRadius(score: number): number {
  const clamped = Math.max(MIN_SCORE, Math.min(MAX_SCORE, score));
  return R_INNER + ((clamped - MIN_SCORE) / (MAX_SCORE - MIN_SCORE)) * (R_MAX - R_INNER);
}

function polar(r: number, deg: number): [number, number] {
  const rad = deg * DEG;
  return [CX + r * Math.cos(rad), CY + r * Math.sin(rad)];
}

/**
 * Generates an SVG annular sector (Nightingale petal) with softly rounded outer corners.
 */
function petalPath(r0: number, r1: number, startDeg: number, endDeg: number): string {
  const spanDeg = endDeg - startDeg;
  const spanRad = spanDeg * DEG;
  const radialLen = Math.max(1, r1 - r0);
  const outerArcLen = r1 * spanRad;
  const cr = Math.min(6, radialLen * 0.35, outerArcLen * 0.32);

  const [ix0, iy0] = polar(r0, startDeg);
  const [ix1, iy1] = polar(r0, endDeg);

  if (cr < 1.2) {
    const [ox0, oy0] = polar(r1, startDeg);
    const [ox1, oy1] = polar(r1, endDeg);
    const large = spanDeg > 180 ? 1 : 0;
    return [
      `M ${ix0.toFixed(2)} ${iy0.toFixed(2)}`,
      `L ${ox0.toFixed(2)} ${oy0.toFixed(2)}`,
      `A ${r1.toFixed(2)} ${r1.toFixed(2)} 0 ${large} 1 ${ox1.toFixed(2)} ${oy1.toFixed(2)}`,
      `L ${ix1.toFixed(2)} ${iy1.toFixed(2)}`,
      `A ${r0.toFixed(2)} ${r0.toFixed(2)} 0 ${large} 0 ${ix0.toFixed(2)} ${iy0.toFixed(2)}`,
      'Z',
    ].join(' ');
  }

  const cornerAngleDeg = (cr / r1) / DEG;
  const rMid = r1 - cr;
  const aStart = startDeg + cornerAngleDeg;
  const aEnd = endDeg - cornerAngleDeg;
  const large = aEnd - aStart > 180 ? 1 : 0;

  const [sx, sy] = polar(rMid, startDeg);
  const [ax0, ay0] = polar(r1, aStart);
  const [ax1, ay1] = polar(r1, aEnd);
  const [ex, ey] = polar(rMid, endDeg);
  const [c0x, c0y] = polar(r1, startDeg);
  const [c1x, c1y] = polar(r1, endDeg);

  return [
    `M ${ix0.toFixed(2)} ${iy0.toFixed(2)}`,
    `L ${sx.toFixed(2)} ${sy.toFixed(2)}`,
    `Q ${c0x.toFixed(2)} ${c0y.toFixed(2)} ${ax0.toFixed(2)} ${ay0.toFixed(2)}`,
    `A ${r1.toFixed(2)} ${r1.toFixed(2)} 0 ${large} 1 ${ax1.toFixed(2)} ${ay1.toFixed(2)}`,
    `Q ${c1x.toFixed(2)} ${c1y.toFixed(2)} ${ex.toFixed(2)} ${ey.toFixed(2)}`,
    `L ${ix1.toFixed(2)} ${iy1.toFixed(2)}`,
    `A ${r0.toFixed(2)} ${r0.toFixed(2)} 0 ${spanDeg > 180 ? 1 : 0} 0 ${ix0.toFixed(2)} ${iy0.toFixed(2)}`,
    'Z',
  ].join(' ');
}

const QUADRANT_LAYOUT: Array<{
  startDeg: number;
  labelX: number;
  labelY: number;
  align: 'start' | 'end';
}> = [
  { startDeg: -90, labelX: 396, labelY: 36, align: 'end' },     // Top-Right: Agent
  { startDeg: 0, labelX: 396, labelY: 382, align: 'end' },      // Bottom-Right: 代码
  { startDeg: 90, labelX: 24, labelY: 382, align: 'start' },    // Bottom-Left: 长上下文
  { startDeg: 180, labelX: 24, labelY: 36, align: 'start' },    // Top-Left: 数学
];

export function NightingaleChart({
  dimensions,
  models,
  colorFor,
  hoveredId,
  onHoverModel,
  onSelectModel,
  isDark,
}: {
  dimensions: NightingaleDimension[];
  models: CapabilityModel[];
  colorFor: (modelId: string) => string;
  hoveredId: string | null;
  onHoverModel: (modelId: string | null) => void;
  onSelectModel: (modelId: string) => void;
  isDark: boolean;
}) {
  const count = Math.max(1, models.length);
  const showPetalScore = count <= 5;

  const hoveredModel = useMemo(
    () => (hoveredId ? models.find((m) => m.id === hoveredId) ?? null : null),
    [hoveredId, models],
  );

  const petals = useMemo(() => {
    const usableSpan = 90 - QUAD_GAP_DEG;
    const gap = count === 1 ? 0 : count <= 4 ? 2.4 : count <= 8 ? 1.5 : 0.85;
    const step = (usableSpan - gap * (count - 1)) / count;

    return dimensions.flatMap((dim, qIdx) => {
      const baseStart = QUADRANT_LAYOUT[qIdx % 4].startDeg + QUAD_GAP_DEG / 2;
      return models.map((m, mIdx) => {
        const score = m.scores[dim.id] ?? 0;
        const r1 = scoreToRadius(score);
        const startDeg = baseStart + mIdx * (step + gap);
        const endDeg = startDeg + step;
        const midDeg = (startDeg + endDeg) / 2;
        const [tx, ty] = polar(Math.max(R_INNER + 16, r1 - 14), midDeg);
        return {
          key: `${dim.id}:${m.id}`,
          dimId: dim.id,
          dimLabel: dim.label,
          model: m,
          score,
          color: colorFor(m.id),
          d: petalPath(R_INNER + 2, r1, startDeg, endDeg),
          tx,
          ty,
        };
      });
    });
  }, [colorFor, count, dimensions, models]);

  const gridStroke = isDark ? 'rgba(148, 163, 204, 0.14)' : 'rgba(15, 23, 42, 0.09)';
  const axisStroke = isDark ? 'rgba(148, 163, 204, 0.24)' : 'rgba(15, 23, 42, 0.14)';
  const tickColor = isDark ? '#7f8eae' : '#64748b';
  const coreFill = isDark ? '#0e1322' : '#ffffff';
  const coreStroke = isDark ? 'rgba(148, 163, 204, 0.24)' : 'rgba(15, 23, 42, 0.12)';

  return (
    <div className="relative flex min-h-[360px] flex-1 items-center justify-center">
      <svg
        viewBox="0 0 420 420"
        role="img"
        aria-label="多模型四维能力南丁格尔玫瑰对比图"
        className="h-auto max-h-[415px] w-full max-w-[435px] select-none overflow-visible"
        onMouseLeave={() => onHoverModel(null)}
      >
        <defs>
          {models.map((m) => {
            const col = colorFor(m.id);
            return (
              <radialGradient
                key={m.id}
                id={`ng-grad-${m.id}`}
                cx={CX}
                cy={CY}
                r={R_MAX}
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="28%" stopColor={col} stopOpacity={isDark ? 0.22 : 0.26} />
                <stop offset="72%" stopColor={col} stopOpacity={isDark ? 0.62 : 0.68} />
                <stop offset="100%" stopColor={col} stopOpacity={isDark ? 0.92 : 0.9} />
              </radialGradient>
            );
          })}
          <radialGradient id="ng-ambient" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={isDark ? '#8b6eff' : '#6366f1'} stopOpacity={isDark ? 0.11 : 0.06} />
            <stop offset="100%" stopColor={isDark ? '#8b6eff' : '#6366f1'} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle radial backdrop glow */}
        <circle cx={CX} cy={CY} r={R_MAX + 6} fill="url(#ng-ambient)" />

        {/* Concentric polar scale rings */}
        {R_TICKS.map((tick) => {
          const r = scoreToRadius(tick);
          return (
            <circle
              key={tick}
              cx={CX}
              cy={CY}
              r={r}
              fill="none"
              stroke={tick === 100 ? axisStroke : gridStroke}
              strokeDasharray={tick === 100 ? undefined : '3 4'}
              strokeWidth={tick === 100 ? 1.2 : 1}
            />
          );
        })}

        {/* Crosshair quadrant dividers */}
        {[0, 90, 180, 270].map((deg) => {
          const [x1, y1] = polar(R_INNER, deg - 90);
          const [x2, y2] = polar(R_MAX + 10, deg - 90);
          return (
            <line
              key={deg}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={axisStroke}
              strokeWidth={1}
            />
          );
        })}

        {/* Nightingale Petals */}
        {petals.map((p) => {
          const isFocused = hoveredId === p.model.id;
          const isDimmed = hoveredId != null && !isFocused;
          return (
            <g
              key={p.key}
              className="cursor-pointer transition-opacity duration-200"
              style={{ opacity: isDimmed ? 0.18 : 1 }}
              onMouseEnter={() => onHoverModel(p.model.id)}
              onClick={() => onSelectModel(p.model.id)}
            >
              <path
                d={p.d}
                fill={`url(#ng-grad-${p.model.id})`}
                stroke={p.color}
                strokeOpacity={isFocused ? 1 : 0.72}
                strokeWidth={isFocused ? 1.9 : 1}
                style={
                  isFocused
                    ? { filter: `drop-shadow(0 0 8px ${p.color}88)` }
                    : undefined
                }
              />
              {showPetalScore ? (
                <text
                  x={p.tx}
                  y={p.ty}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="pointer-events-none font-mono text-[10px] font-extrabold"
                  fill={isDark ? '#f8faff' : '#0f172a'}
                  style={
                    isDark
                      ? { textShadow: '0 1px 3px rgba(5,8,18,0.85)' }
                      : { textShadow: '0 1px 2px rgba(255,255,255,0.85)' }
                  }
                >
                  {Math.round(p.score)}
                </text>
              ) : null}
            </g>
          );
        })}

        {/* Polar scale tick labels along 12 o'clock axis */}
        {R_TICKS.map((tick) => {
          const y = CY - scoreToRadius(tick);
          return (
            <text
              key={`lbl-${tick}`}
              x={CX}
              y={y}
              textAnchor="middle"
              dominantBaseline="central"
              fill={tickColor}
              className="pointer-events-none font-mono text-[9px] font-bold"
              stroke={isDark ? '#0e1322' : '#ffffff'}
              strokeWidth={3}
              paintOrder="stroke"
            >
              {tick}
            </text>
          );
        })}

        {/* Four quadrant dimension headers + live hovered model score */}
        {dimensions.map((dim, qIdx) => {
          const layout = QUADRANT_LAYOUT[qIdx % 4];
          const val = hoveredModel ? hoveredModel.scores[dim.id] : null;
          const accent = hoveredModel ? colorFor(hoveredModel.id) : null;
          return (
            <g key={dim.id} className="pointer-events-none">
              <text
                x={layout.labelX}
                y={layout.labelY}
                textAnchor={layout.align}
                dominantBaseline="central"
                fill={isDark ? '#e6ecf9' : '#0f172a'}
                className="text-[12.5px] font-extrabold"
              >
                {dim.label}
              </text>
              {val != null ? (
                <text
                  x={layout.labelX}
                  y={layout.labelY + 16}
                  textAnchor={layout.align}
                  dominantBaseline="central"
                  fill={accent ?? undefined}
                  className="font-mono text-[12px] font-black"
                >
                  {fmtNum(val, 1)}
                </text>
              ) : null}
            </g>
          );
        })}

        {/* Center Medallion Ring */}
        <circle cx={CX} cy={CY} r={R_INNER} fill={coreFill} stroke={coreStroke} strokeWidth={1.2} />
      </svg>

      {/* Crisp HTML Center Medallion Overlay (supports frameless ModelIcon with theme filters) */}
      <div
        className={cn(
          'pointer-events-none absolute flex size-[84px] flex-col items-center justify-center rounded-full px-1.5 text-center transition-all duration-150',
        )}
      >
        {hoveredModel ? (
          <>
            <ModelIcon name={hoveredModel.name} org={hoveredModel.org} size="md" />
            <div className="mt-1 font-mono text-sm leading-none font-black tabular-nums text-foreground">
              {fmtNum(hoveredModel.total, 1)}
            </div>
            <div className="mt-0.5 max-w-[74px] truncate text-[9px] font-bold text-muted-foreground">
              {hoveredModel.name}
            </div>
          </>
        ) : (
          <>
            <div className="font-mono text-lg leading-none font-black tabular-nums text-foreground">
              {models.length}
            </div>
            <div className="mt-1 text-[9.5px] font-bold text-muted-foreground">对比模型</div>
          </>
        )}
      </div>
    </div>
  );
}
