import { cn } from 'cn';

const BAR_TONES = {
  violet: 'from-violet-500 to-fuchsia-400',
  emerald: 'from-emerald-600 to-emerald-400',
  amber: 'from-amber-600 to-amber-400',
  blue: 'from-blue-600 to-sky-400',
};

export function MetricBar({
  value,
  ratio,
  tone = 'violet',
  subText,
}: {
  value: string;
  ratio: number;
  tone?: keyof typeof BAR_TONES;
  subText?: string;
}) {
  const pct = Math.max(2, Math.min(100, ratio * 100));
  return (
    <div className="inline-flex flex-col items-end">
      <div className="inline-flex min-w-[114px] items-center justify-end gap-2">
        <span className="min-w-[50px] text-right font-extrabold tabular-nums text-white">{value}</span>
        <span className="h-[7px] w-16 shrink-0 overflow-hidden rounded-full bg-slate-400/15">
          <span className={cn('block h-full rounded-full bg-gradient-to-r', BAR_TONES[tone])} style={{ width: `${pct}%` }} />
        </span>
      </div>
      {subText ? <span className="text-[10.5px] text-slate-400">{subText}</span> : null}
    </div>
  );
}
