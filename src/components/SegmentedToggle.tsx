import { cn } from 'cn';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

export interface ToggleOption<T extends string> {
  value: T;
  label: string;
}

export function SegmentedToggle<T extends string>({
  value,
  onValueChange,
  options,
  ariaLabel,
  className,
}: {
  value: T;
  onValueChange: (val: T) => void;
  options: Array<ToggleOption<T>>;
  ariaLabel: string;
  className?: string;
}) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(next) => {
        if (next) onValueChange(next as T);
      }}
      aria-label={ariaLabel}
      className={cn(
        'inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-slate-400/20 bg-background/75 p-0.5',
        className,
      )}
    >
      {options.map((opt) => (
        <ToggleGroupItem
          key={opt.value}
          value={opt.value}
          className="h-7 rounded-md px-2.5 text-[11.5px] font-bold tabular-nums text-slate-400 hover:bg-white/5 hover:text-white data-[state=on]:bg-gradient-to-r data-[state=on]:from-violet-600 data-[state=on]:to-blue-500 data-[state=on]:text-white data-[state=on]:shadow-[0_2px_10px_rgba(124,92,255,0.35)]"
        >
          {opt.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
