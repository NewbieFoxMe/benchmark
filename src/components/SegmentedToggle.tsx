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
        'inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-muted/75 p-0.5',
        className,
      )}
    >
      {options.map((opt) => (
        <ToggleGroupItem
          key={opt.value}
          value={opt.value}
          className="h-7 rounded-full! px-3 text-[11.5px] font-bold tabular-nums text-muted-foreground hover:bg-background/60 hover:text-foreground data-[state=on]:bg-gradient-to-r data-[state=on]:from-violet-600 data-[state=on]:to-blue-500 data-[state=on]:text-white data-[state=on]:shadow-sm"
        >
          {opt.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
