import { cn } from 'cn';
import { ModelIcon } from '@/components/ModelIdentity';

export interface CurveLegendItem {
  id: string;
  model: string;
  org: string;
  color: string;
}

export function CurveLegend({
  items,
  hiddenIds,
  onToggle,
  onHover,
  className,
}: {
  items: CurveLegendItem[];
  hiddenIds: ReadonlySet<string>;
  onToggle: (id: string, index: number) => void;
  onHover?: (index: number) => void;
  className?: string;
}) {
  return (
    <div
      className={cn('flex flex-wrap items-center justify-center gap-1.5 pt-1', className)}
      onMouseLeave={() => onHover?.(-1)}
    >
      {items.map((it, idx) => {
        const hidden = hiddenIds.has(it.id);
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={!hidden}
            title={hidden ? '点击显示该曲线' : '悬停聚焦 · 点击隐藏该曲线'}
            onClick={() => onToggle(it.id, idx)}
            onMouseEnter={() => { if (!hidden) onHover?.(idx); }}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/35 px-2.5 py-1 text-[11px] font-semibold text-foreground transition hover:border-primary/45 hover:bg-muted/70',
              hidden && 'opacity-40 line-through',
            )}
          >
            <span className="h-[3px] w-2.5 shrink-0 rounded-full" style={{ background: it.color }} />
            <ModelIcon name={it.model} org={it.org} size="xs" />
            <span className="max-w-[160px] truncate">{it.model}</span>
          </button>
        );
      })}
    </div>
  );
}
