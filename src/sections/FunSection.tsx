import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Pause, Play } from 'lucide-react';
import { cn } from 'cn';
import { ModelIcon, ModelIdentity } from '@/components/ModelIdentity';
import { SectionHeader } from '@/components/SectionHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fmtNum } from '@/lib/data-model';
import type { CapabilityDataset, CapabilityModel } from '@/lib/types';

export function FunSection({ dataset }: { dataset: CapabilityDataset }) {
  const models = dataset.models;

  const [globalPaused, setGlobalPaused] = useState(
    () => typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false),
  );
  const [activePelican, setActivePelican] = useState<CapabilityModel | null>(null);
  const videoRefs = useRef<Map<string, HTMLVideoElement>>(new Map());
  const visibleSet = useRef<Set<HTMLVideoElement>>(new Set());

  const sortedFun = useMemo(
    () => [...models].sort((a, b) => b.fun.correctCount - a.fun.correctCount || b.total - a.total),
    [models],
  );
  const withPelican = useMemo(() => models.filter((m) => m.pelicanUrl), [models]);
  const funSummary = useMemo(() => {
    const best = sortedFun[0];
    const avg = sortedFun.reduce((s, m) => s + m.fun.score, 0) / sortedFun.length;
    return `最高 ${best.name} (${best.fun.correctCount}/${best.fun.totalCount}) · 均值 ${fmtNum(avg, 1)}%`;
  }, [sortedFun]);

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
    <section id="fun" aria-labelledby="fun-title" className="mb-14 scroll-mt-[72px]">
      <SectionHeader
        index="04 / SANITY & CREATIVE"
        title="社区趣味检测与鹈鹕画廊"
        titleId="fun-title"
        description="社区趣味常识检测总通过率概览（独立于能力总分），以及各模型绘制的「鹈鹕骑自行车」同步动画画廊。"
      />

      <Card className="gap-0 overflow-hidden bg-gradient-to-b from-[#111727]/95 to-[#0d121f]/95 py-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-[#141b2d]/75 px-4 py-2.5">
          <strong className="text-[13px] text-white">社区趣味检测 · 通过率总览（{models.length} 模型）</strong>
          <span className="text-[11.5px] font-semibold tabular-nums text-slate-400">{funSummary}</span>
        </div>

        <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {sortedFun.map((m, idx) => {
            const pct = m.fun.totalCount > 0 ? (m.fun.correctCount / m.fun.totalCount) * 100 : m.fun.score;
            return (
              <div
                key={m.id}
                className="flex items-center gap-2.5 rounded-lg border border-border/60 bg-[#070911]/55 px-3 py-2"
              >
                <span className="w-5 shrink-0 text-center font-mono text-[11px] font-extrabold text-slate-500">
                  {idx + 1}
                </span>
                <ModelIcon name={m.name} org={m.org} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <strong className="truncate text-xs font-bold text-slate-100">{m.name}</strong>
                    <span className={cn('shrink-0 text-xs font-extrabold tabular-nums', m.fun.correctCount >= 22 ? 'text-emerald-400' : 'text-slate-300')}>
                      {m.fun.correctCount}/{m.fun.totalCount}
                      <small className="ml-1 font-semibold text-slate-400">{fmtNum(pct, 1)}%</small>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-400/15">
                    <div
                      className={cn(
                        'h-full rounded-full bg-gradient-to-r',
                        m.fun.correctCount >= 22 ? 'from-emerald-500 to-teal-300' : 'from-violet-500 to-sky-400',
                      )}
                      style={{ width: `${Math.max(8, Math.min(100, pct))}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-[#0a0e18]/75 px-4 py-2.5 text-[11.5px] text-slate-400">
          <span>趣味检测结果独立展示，单独衡量模型常识与指令遵循稳健度</span>
          <a href="#pelican" className="font-bold text-violet-300 hover:underline">下方查看 {withPelican.length} 件鹈鹕作品 ↓</a>
        </div>
      </Card>

      <Card id="pelican" className="mt-4 scroll-mt-[72px] gap-0 overflow-hidden bg-gradient-to-b from-[#111727]/95 to-[#0d121f]/95 py-0">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-border/70 bg-[#141b2d]/75 px-4 py-2.5">
          <strong className="text-[13px] text-white">鹈鹕骑自行车 · 同步动画画廊（{withPelican.length} 模型全覆盖）</strong>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setGlobalPaused((p) => !p)}
            aria-pressed={globalPaused}
            className="h-7 gap-1.5 border-slate-400/25 bg-[#070911]/75 px-2.5 text-[11px] font-bold"
          >
            {globalPaused ? <Play className="size-3" /> : <Pause className="size-3" />}
            {globalPaused ? '全部播放' : '暂停全部'}
          </Button>
          <span className="ml-auto text-[11.5px] font-semibold text-slate-400">
            硬解 MP4 同屏流畅播放 · 点击任意卡片打开原版交互 SVG
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {withPelican.map((m) => (
            <article
              key={m.id}
              className="group flex flex-col overflow-hidden rounded-xl border border-border bg-[#0c101d] transition hover:-translate-y-0.5 hover:border-violet-400/55 hover:shadow-[0_12px_30px_rgba(0,0,0,0.4)]"
            >
              <div className="flex items-center justify-between gap-2 border-b border-border/60 bg-[#141b2d]/85 px-3 py-2.5">
                <ModelIdentity name={m.name} org={m.org} secondary={`${m.org} · 能力总分 ${fmtNum(m.total, 1)}`} />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setActivePelican(m)}
                  className="h-7 shrink-0 gap-1 border-slate-400/25 bg-[#070911]/75 px-2 text-[11px] font-bold"
                >
                  <Maximize2 className="size-3" />
                  交互全屏
                </Button>
              </div>

              <button
                type="button"
                onClick={() => setActivePelican(m)}
                title={`点击全屏查看 ${m.name} 的原版交互 SVG`}
                className="relative aspect-[16/10] w-full overflow-hidden bg-[#090d18] text-left"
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
                  className="block size-full object-cover transition-transform duration-200 group-hover:scale-[1.025]"
                />
                <span className="pointer-events-none absolute right-2 bottom-2 rounded-full border border-white/20 bg-[#070911]/82 px-2.5 py-0.5 text-[10.5px] font-bold text-white opacity-0 transition-opacity group-hover:opacity-100">
                  ↗ 交互全屏
                </span>
              </button>
            </article>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 bg-[#0a0e18]/75 px-4 py-2.5 text-[11.5px] text-slate-400">
          <span>画廊自动播放视口内卡片并暂停屏外卡片（H.264 硬件解码，低占用），点击卡片可交互全屏查看原版 SVG</span>
          <a href="#overview" className="font-bold text-violet-300 hover:underline">返回顶部 ↑</a>
        </div>
      </Card>

      <Dialog open={activePelican != null} onOpenChange={(open) => { if (!open) setActivePelican(null); }}>
        <DialogContent className="max-w-[min(94vw,1040px)] gap-0 overflow-hidden border-slate-500/35 bg-[#0c101d] p-0 sm:max-w-[min(94vw,1040px)]">
          <DialogHeader className="border-b border-border bg-[#141a2d] px-4 py-3 text-left">
            <DialogTitle className="flex items-center gap-2 text-sm font-extrabold text-white">
              {activePelican ? <ModelIcon name={activePelican.name} org={activePelican.org} size="sm" /> : null}
              <span>{activePelican ? `${activePelican.name} · 鹈鹕骑自行车（原版交互 SVG）` : ''}</span>
            </DialogTitle>
          </DialogHeader>
          <div className="h-[min(76vh,650px)] bg-[#eef4f7]">
            {activePelican?.pelicanUrl ? (
              <iframe
                src={activePelican.pelicanUrl}
                title={`${activePelican.name} 鹈鹕骑自行车全屏预览`}
                sandbox="allow-scripts"
                className="block size-full border-0"
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
