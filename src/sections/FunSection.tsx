import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Pause, Play, Sparkles } from 'lucide-react';
import { cn } from 'cn';
import { ModelIcon } from '@/components/ModelIdentity';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import type { CapabilityDataset, CapabilityModel } from '@/lib/types';

export function FunSection({
  dataset,
  activePelican,
  onOpenPelican,
  onSelectModel,
}: {
  dataset: CapabilityDataset;
  activePelican: CapabilityModel | null;
  onOpenPelican: (m: CapabilityModel) => void;
  onSelectModel: (modelId: string) => void;
}) {
  const models = dataset.models;
  const [globalPaused, setGlobalPaused] = useState(
    () => typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false),
  );
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());
  const visibleSet = useRef<Set<HTMLVideoElement>>(new Set());

  const sortedFun = useMemo(
    () => [...models].sort((a, b) => b.fun.correctCount - a.fun.correctCount || b.total - a.total),
    [models],
  );
  const withPelican = useMemo(() => models.filter((m) => m.pelicanUrl), [models]);

  const syncVideo = (video: HTMLVideoElement, paused: boolean, dialogOpen: boolean) => {
    if (!paused && !dialogOpen && visibleSet.current.has(video)) {
      if (!video.src && video.dataset.src) video.src = video.dataset.src;
      if (video.paused) video.play().catch(() => {});
    } else if (!video.paused) {
      video.pause();
    }
  };

  useEffect(() => {
    const nodes = [...videoRefs.current.values()];
    if (!('IntersectionObserver' in window)) {
      nodes.forEach((v) => {
        visibleSet.current.add(v);
        syncVideo(v, globalPaused, activePelican != null);
      });
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const video = entry.target as HTMLVideoElement;
          if (entry.isIntersecting) visibleSet.current.add(video);
          else visibleSet.current.delete(video);
          syncVideo(video, globalPaused, activePelican != null);
        }
      },
      { rootMargin: '120px 0px', threshold: 0.05 },
    );
    nodes.forEach((v) => observer.observe(v));
    return () => observer.disconnect();
  }, [activePelican, globalPaused, withPelican]);

  useEffect(() => {
    videoRefs.current.forEach((v) => syncVideo(v, globalPaused, activePelican != null));
  }, [activePelican, globalPaused]);

  return (
    <section id="pelican" aria-labelledby="pelican-title" className="scroll-mt-[72px]">
      <Card className="gap-4 bg-card/95 p-4 shadow-sm">
        {/* Compact Header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[10.5px] font-extrabold tracking-[0.12em] text-primary uppercase">04 / CREATIVE</span>
            <h2 id="pelican-title" className="text-base font-extrabold text-foreground">鹈鹕同步影院 & 趣味常识</h2>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setGlobalPaused((p) => !p)}
              aria-pressed={globalPaused}
              className="h-7 gap-1 rounded-full bg-background/80 px-2.5 text-[11px] font-bold"
            >
              {globalPaused ? <Play className="size-3" /> : <Pause className="size-3" />}
              {globalPaused ? '播放' : '暂停'}
            </Button>
          </div>
          <span className="text-[11px] text-muted-foreground">13 模型同屏流畅播放 · 点击任意画面看原版交互 SVG</span>
        </div>

        {/* Ultra-Compact 2-Row 7-Col Cinema Grid (~260px total height!) */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
          {withPelican.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onOpenPelican(m)}
              title={`点击全屏查看 ${m.name} 的原版交互 SVG`}
              className="group relative aspect-[16/10] w-full overflow-hidden rounded-lg border border-border bg-slate-950 text-left transition hover:-translate-y-0.5 hover:border-primary/65 hover:shadow-md"
            >
              <video
                ref={(node) => {
                  if (node) videoRefs.current.set(m.id, node);
                  else videoRefs.current.delete(m.id);
                }}
                loop
                muted
                playsInline
                preload="none"
                poster={m.pelicanUrl!.replace(/\.html$/, '.webp')}
                data-src={m.pelicanUrl!.replace(/\.html$/, '.mp4')}
                width={640}
                height={400}
                aria-label={`${m.name} 鹈鹕骑自行车动画`}
                className="block size-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
              <span className="pointer-events-none absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-slate-950/75 text-white opacity-0 transition-opacity group-hover:opacity-100">
                <Maximize2 className="size-2.5" />
              </span>
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-transparent px-2 pt-4 pb-1.5">
                <ModelIcon name={m.name} org={m.org} size="xs" className="size-3.5" />
                <span className="truncate text-[10.5px] font-bold text-white">{m.name}</span>
              </div>
            </button>
          ))}
        </div>

        {/* Sleek Inline Fun Sanity Strip */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-3">
          <span className="mr-1 inline-flex items-center gap-1 text-[11px] font-extrabold text-muted-foreground">
            <Sparkles className="size-3 text-emerald-500" />趣味常识
          </span>
          {sortedFun.map((m) => {
            const top = m.fun.correctCount >= 22;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectModel(m.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border py-0.5 pr-2 pl-1 text-[11px] font-semibold transition hover:border-primary/50',
                  top
                    ? 'border-emerald-500/30 bg-emerald-500/8 text-foreground'
                    : 'border-border bg-muted/45 text-muted-foreground hover:text-foreground',
                )}
              >
                <ModelIcon name={m.name} org={m.org} size="xs" className="size-3.5" />
                <span>{m.name}</span>
                <span className={cn('font-mono text-[10px] font-black tabular-nums', top && 'text-emerald-600 dark:text-emerald-300')}>
                  {m.fun.correctCount}/{m.fun.totalCount}
                </span>
              </button>
            );
          })}
        </div>
      </Card>
    </section>
  );
}
