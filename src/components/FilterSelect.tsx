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
    <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold whitespace-nowrap text-slate-400">
      <span>{label}</span>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger size="sm" className={`h-8 bg-background/80 text-xs text-slate-100 ${widthClass}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="border-slate-700/60 bg-[#0d1221] text-slate-100">
          {options.map((opt) => (
            <SelectItem key={opt.value} value={opt.value} className="text-xs focus:bg-violet-500/20 focus:text-white">
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
