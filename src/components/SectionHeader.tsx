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
    <div className="mb-4 flex flex-col items-start justify-between gap-2 md:flex-row md:items-end md:gap-6">
      <div>
        <p className="font-mono text-[10.5px] font-extrabold tracking-[0.12em] text-primary uppercase">{index}</p>
        <h2 id={titleId} className="mt-1 text-2xl font-extrabold tracking-tight text-foreground md:text-[27px]">
          {title}
        </h2>
      </div>
      <p className="max-w-[540px] text-xs leading-relaxed text-muted-foreground">{description}</p>
    </div>
  );
}
