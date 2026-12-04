export function SectionHeader({
  index,
  title,
  description,
  titleId,
}: {
  index: string;
  title: string;
  description: string;
  titleId: string;
}) {
  return (
    <div className="mb-3.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <div className="flex items-center gap-2">
        <span className="rounded-md bg-primary/12 px-1.5 py-0.5 font-mono text-[11px] font-black text-primary">
          {index}
        </span>
        <h2 id={titleId} className="text-xl font-black tracking-tight text-foreground md:text-2xl">
          {title}
        </h2>
      </div>
      <p className="text-xs text-muted-foreground">{description}</p>
    </div>
  );
}
