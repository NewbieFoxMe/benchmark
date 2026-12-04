import type { ReactNode } from 'react';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { modelIconMeta, type IconDarkMode } from '@/lib/model-icons';

const ICON_SIZES = {
  xs: 'size-3.5',
  sm: 'size-[18px]',
  md: 'size-5',
  lg: 'size-9',
};

const DARK_FILTER_CLASSES: Record<IconDarkMode, { themed: string; forced: string }> = {
  none: { themed: '', forced: '' },
  invert: { themed: 'dark:invert', forced: 'invert' },
  'invert-hue': { themed: 'dark:invert dark:hue-rotate-180', forced: 'invert hue-rotate-180' },
  brighten: { themed: 'dark:brightness-[1.45] dark:saturate-110', forced: 'brightness-[1.45] saturate-110' },
};

export function ModelIcon({
  name,
  org = '',
  size = 'md',
  onDark = false,
  className,
}: {
  name: string;
  org?: string;
  size?: keyof typeof ICON_SIZES;
  onDark?: boolean;
  className?: string;
}) {
  const meta = modelIconMeta(name, org);
  if (!meta) {
    return (
      <span
        className={cn(
          'grid shrink-0 place-items-center rounded-md bg-violet-500/15 text-[11px] font-extrabold text-violet-700 dark:text-violet-200',
          ICON_SIZES[size],
          className,
        )}
        aria-hidden="true"
      >
        {(name || '?')[0].toUpperCase()}
      </span>
    );
  }
  const filterClass = onDark ? DARK_FILTER_CLASSES[meta.darkMode].forced : DARK_FILTER_CLASSES[meta.darkMode].themed;
  return (
    <img
      src={meta.url}
      alt=""
      aria-hidden="true"
      loading={size === 'lg' ? 'eager' : 'lazy'}
      decoding="async"
      className={cn('shrink-0 object-contain', ICON_SIZES[size], filterClass, className)}
    />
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
