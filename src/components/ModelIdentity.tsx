import type { ReactNode } from 'react';
import { cn } from 'cn';
import { Badge } from '@/components/ui/badge';
import { modelIconUrl } from '@/lib/model-icons';

const ICON_SIZES = {
  xs: 'size-4 rounded-[4px] p-[2px]',
  sm: 'size-[18px] rounded-[5px] p-[2px]',
  md: 'size-6 rounded-[7px] p-[3px]',
  lg: 'size-[42px] rounded-xl p-1.5 shadow-lg',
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
          'grid shrink-0 place-items-center bg-violet-500/20 text-[11px] font-extrabold text-violet-200',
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
        'shrink-0 bg-[#f8faff] object-contain shadow-[0_2px_8px_rgba(0,0,0,0.45),0_0_0_1px_rgba(255,255,255,0.28)]',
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
        <div className="flex items-center gap-1.5 font-bold leading-tight text-slate-100">
          <span className="truncate">{name}</span>
          {badge}
        </div>
        {secondary ? <div className="truncate text-[10.5px] leading-tight text-slate-400">{secondary}</div> : null}
      </div>
    </div>
  );
}

const TONE_CLASSES = {
  indigo: 'border-violet-400/35 bg-violet-500/15 text-violet-200',
  emerald: 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300',
  blue: 'border-sky-400/35 bg-sky-500/15 text-sky-300',
  amber: 'border-amber-400/35 bg-amber-500/15 text-amber-300',
  rose: 'border-rose-400/35 bg-rose-500/15 text-rose-300',
  slate: 'border-slate-500/25 bg-slate-500/15 text-slate-300',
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
