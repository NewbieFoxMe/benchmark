import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Pause, Play, Sparkles } from 'lucide-react';
import { cn } from 'cn';
import { ModelIcon, ModelIdentity, ToneBadge } from '@/components/ModelIdentity';
import { SectionHeader } from '@/components/SectionHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { fmtNum } from '@/lib/data-model';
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
  const featured = useMemo(() => withPelican.slice(0, 2), [withPelican]);
  const gallery = useMemo(() => withPelican.slice(2), [withPelican]);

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

  const renderCinemaCard = (m: CapabilityModel, isFeatured = false) => (
    <article
      key={m.id}
      className={cn(
        'group flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-xs transition hover:-translate-y-0.5 hover:border-primary/55 hover:shadow-md',
        isFeatured && 'ring-1 ring-primary/20',
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/45 px-3 py-2">
        <button type="button" onClick={() => onSelectModel(m.id)} className="min-w-0 text-left hover:opacity-85">
          <ModelIdentity
            name={m.name}
            org={m.org}
            size={isFeatured ? 'md' : 'sm'}
            secondary={`${m.org} · 总分 ${fmtNum(m.total, 1)}`}
            badge={isFeatured && m.rank != null ? <ToneBadge tone="indigo">#{m.rank}</ToneBadge> : null}
          />
        </button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onOpenPelican(m)}
          className="h-7 shrink-0 gap-1 bg-background/75 px-2 text-[11px] font-bold"
        >
          <Maximize2 className="size-3" />
          交互全屏
        </Button>
      </div>

      <button
        type="button"
        onClick={() => onOpenPelican(m)}
        title={`点击全屏查看 ${m.name} 的原版交互 SVG`}
        className="relative aspect-[16/10] w-full overflow-hidden bg-slate-950 text-left"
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
          className="block size-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
        />
        <span className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full border border-white/20 bg-slate-950/80 px-2.5 py-0.5 text-[10.5px] font-bold text-white opacity-0 transition-opacity group-hover:opacity-100">
          ↗ 交互全屏
        </span>
      </button>
    </article>
  );

  return (
    <section id="pelican" aria-labelledby="pelican-title" className="scroll-mt-[72px]">
      <SectionHeader
        index="04 / CREATIVE CINEMA & SANITY"
        title="鹈鹕同步影院与趣味常识徽章墙"
        titleId="pelican-title"
        description="13 件「鹈鹕骑自行车」硬件解码 MP4 同屏同步播放，点击任意画面开启原版交互 SVG；顶部紧凑呈现社区趣味常识总通过率。"
      />

      {/* Compact Fun Sanity Medal Wall (ZERO progress bars!) */}
      <Card className="mb-4 gap-2.5 bg-card/95 p-3.5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-foreground">
            <Sparkles className="size-3.5 text-emerald-500" />
            社区趣味常识通过率（独立于能力总分）
          </span>
          <span className="text-[11px] font-semibold text-muted-foreground">
            最高 {sortedFun[0].name} {sortedFun[0].fun.correctCount}/{sortedFun[0].fun.totalCount} · 绿标 ≥ 22 题
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {sortedFun.map((m) => {
            const top = m.fun.correctCount >= 22;
            const mid = m.fun.correctCount >= 20 && !top;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectModel(m.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full border py-1 pr-2.5 pl-1.5 text-xs font-bold transition hover:-translate-y-px',
                  top && 'border-emerald-500/35 bg-emerald-500/10 text-foreground hover:border-emerald-500/65',
                  mid && 'border-violet-500/25 bg-violet-500/8 text-foreground hover:border-violet-500/55',
                  !top && !mid && 'border-border bg-muted/50 text-muted-foreground hover:border-primary/40 hover:text-foreground',
                )}
              >
                <ModelIcon name={m.name} org={m.org} size="xs" />
                <span>{m.name}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 font-mono text-[10.5px] font-black tabular-nums',
                    top && 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300',
                    mid && 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
                    !top && !mid && 'bg-muted text-muted-foreground',
                  )}
                >
                  {m.fun.correctCount}/{m.fun.totalCount}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Asymmetric Pelican Cinema */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <h3 className="text-sm font-extrabold text-foreground">鹈鹕骑自行车 · 13 模型同步影院</h3>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setGlobalPaused((p) => !p)}
            aria-pressed={globalPaused}
            className="h-7 gap-1.5 bg-card/85 px-2.5 text-[11px] font-bold"
          >
            {globalPaused ? <Play className="size-3" /> : <Pause className="size-3" />}
            {globalPaused ? '全部播放' : '暂停全部'}
          </Button>
        </div>
        <span className="text-[11px] text-muted-foreground">视口内自动硬解同步播放 · 屏外自动暂停零开销</span>
      </div>

      {/* Featured Top-2 Wide Spotlight Row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {featured.map((m) => renderCinemaCard(m, true))}
      </div>

      {/* Remaining 11 Models Compact Cinema Grid */}
      <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {gallery.map((m) => renderCinemaCard(m, false))}
      </div>
    </section>
  );
}
