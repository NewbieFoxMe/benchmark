import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export interface SelectOption {
  value: string;
  label: string;
}

export function FilterSelect({
  label,
  value,
  onValueChange,
  options,
  widthClass = 'min-w-[128px]',
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  widthClass?: string;
}) {
  return (
    <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold whitespace-nowrap text-muted-foreground">
      <span>{label}</span>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger size="sm" className={`h-8 bg-background/85 text-xs text-foreground ${widthClass}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="border-border bg-popover text-popover-foreground">
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value} className="text-xs">
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
