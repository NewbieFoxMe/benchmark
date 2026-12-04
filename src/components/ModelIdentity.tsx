import type { ReactNode } from 'react';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { modelIconUrl } from '@/lib/model-icons';

const ICON_SIZES = {
  xs: 'size-4 rounded-[4px] p-[2px]',
  sm: 'size-[18px] rounded-[5px] p-[2px]',
  md: 'size-6 rounded-[7px] p-[3px]',
  lg: 'size-[42px] rounded-xl p-1.5',
};

export function ModelIcon({
  name,
  org = '',
  size = 'md',
  className,
}: {
  name: string;
  org?: string;
  size?: keyof typeof ICON_SIZES;
  className?: string;
}) {
  const url = modelIconUrl(name, org);
  if (!url) {
    return (
      <span
        className={cn(
          'grid shrink-0 place-items-center bg-violet-500/15 text-[11px] font-extrabold text-violet-700 dark:text-violet-200',
          ICON_SIZES[size],
          className,
        )}
        aria-hidden="true"
      >
        {(name || '?')[0].toUpperCase()}
      </span>
    );
  }
  return (
    <img
      src={url}
      alt=""
      aria-hidden="true"
      loading={size === 'lg' ? 'eager' : 'lazy'}
      decoding="async"
      className={cn(
        'shrink-0 bg-white object-contain ring-1 ring-slate-900/10 shadow-xs dark:ring-white/25 dark:shadow-[0_2px_8px_rgba(0,0,0,0.45)]',
        ICON_SIZES[size],
        className,
      )}
    />
  );
}

export function ModelIdentity({
  name,
  org = '',
  secondary,
  badge,
  size = 'md',
}: {
  name: string;
  org?: string;
  secondary?: string;
  badge?: ReactNode;
  size?: keyof typeof ICON_SIZES;
}) {
  return (
    <div className="inline-flex min-w-0 items-center gap-2.5">
      <ModelIcon name={name} org={org || secondary} size={size} />
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 font-bold leading-tight text-foreground">
          <span className="truncate">{name}</span>
          {badge}
        </div>
        {secondary ? <div className="truncate text-[10.5px] leading-tight text-muted-foreground">{secondary}</div> : null}
      </div>
    </div>
  );
}

const TONE_CLASSES = {
  indigo: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:border-violet-400/35 dark:bg-violet-500/15 dark:text-violet-200',
  emerald: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/35 dark:bg-emerald-500/15 dark:text-emerald-300',
  blue: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:border-sky-400/35 dark:bg-sky-500/15 dark:text-sky-300',
  amber: 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:border-amber-400/35 dark:bg-amber-500/15 dark:text-amber-300',
  rose: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:border-rose-400/35 dark:bg-rose-500/15 dark:text-rose-300',
  slate: 'border-border bg-muted/70 text-muted-foreground',
};

export function ToneBadge({
  tone = 'slate',
  className,
  children,
}: {
  tone?: keyof typeof TONE_CLASSES;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Badge
      variant="outline"
      className={cn('h-auto px-2 py-0.5 text-[10.5px] font-bold leading-snug', TONE_CLASSES[tone], className)}
    >
      {children}
    </Badge>
  );
}
