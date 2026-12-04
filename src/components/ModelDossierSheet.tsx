import { useMemo } from 'react';
import { Maximize2, Sparkles, Zap } from 'lucide-react';
import { ModelIcon, ToneBadge } from '@/components/ModelIdentity';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { computeSloRanking, fmtInt, fmtNum, fmtPct, fmtUsd } from '@/lib/data-model';
import type { CapabilityModel, ServingCurve } from '@/lib/types';

export function ModelDossierSheet({
  modelId,
  capModel,
  servingCurves,
  onClose,
  onOpenPelican,
}: {
  modelId: string | null;
  capModel: CapabilityModel | null;
  servingCurves: ServingCurve[];
  onClose: () => void;
  onOpenPelican?: (m: CapabilityModel) => void;
}) {
  const title = capModel?.name ?? servingCurves[0]?.model ?? '';
  const org = capModel?.org ?? servingCurves[0]?.org ?? '';

  const flagshipSlo30 = useMemo(() => {
    const flagship = servingCurves.filter((c) => c.hardwareTier === 'flagship');
    return computeSloRanking(flagship, 30)[0] ?? null;
  }, [servingCurves]);

  const peakTps = useMemo(() => {
    let best = 0;
    for (const c of servingCurves) {
      for (const p of c.points) best = Math.max(best, p.outputTpsPerGpu ?? 0);
    }
    return best;
  }, [servingCurves]);

  const reasoningRatio = capModel && capModel.tokens.index.output > 0
    ? capModel.tokens.index.reasoning / capModel.tokens.index.output
    : 0;

  return (
    <Sheet open={modelId != null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="right" className="w-[min(94vw,440px)] gap-0 border-border bg-popover p-0 sm:max-w-[440px]">
        <SheetHeader className="border-b border-border bg-muted/40 px-5 py-4">
          <div className="flex items-center gap-3 pr-6">
            <ModelIcon name={title} org={org} size="lg" />
            <div className="min-w-0">
              <SheetTitle className="truncate text-lg font-extrabold text-foreground">{title}</SheetTitle>
              <SheetDescription className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                <span>{org}</span>
                {capModel?.rank != null ? <ToneBadge tone="indigo">能力 #{capModel.rank}</ToneBadge> : null}
                {capModel?.rankStatus === 'time_gate' ? <ToneBadge tone="amber">时间门槛参照</ToneBadge> : null}
                {servingCurves.some((c) => c.measuredDate >= '2026-12-01') ? <ToneBadge tone="emerald">12-02 新测</ToneBadge> : null}
              </SheetDescription>
            </div>
          </div>
        </SheetHeader>

        <ScrollArea className="h-[calc(100vh-88px)]">
          <div className="space-y-4 p-5">
            {capModel ? (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-border bg-card p-3.5">
                    <span className="text-[11px] font-semibold text-muted-foreground">综合能力总分</span>
                    <div className="mt-1 text-2xl font-black tabular-nums text-foreground">{fmtNum(capModel.total, 2)}</div>
                    <span className="text-[10.5px] text-muted-foreground">
                      {capModel.ciLow != null ? `95% CI ${fmtNum(capModel.ciLow, 1)}–${fmtNum(capModel.ciHigh, 1)}` : '时间门槛参照'}
                    </span>
                  </div>
                  <div className="rounded-xl border border-border bg-card p-3.5">
                    <span className="text-[11px] font-semibold text-muted-foreground">单题 API 成本</span>
                    <div className="mt-1 text-2xl font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                      {fmtUsd(capModel.taskCost.index, 4)}
                    </div>
                    <span className="text-[10.5px] text-muted-foreground">
                      缓存命中 {fmtPct(capModel.agentMeta.cacheHitRatio, 1)}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card p-3.5">
                  <div className="mb-2.5 flex items-center justify-between text-xs font-bold text-foreground">
                    <span className="inline-flex items-center gap-1.5"><Sparkles className="size-3.5 text-violet-500" />四维能力与趣味检测</span>
                    <span className="font-mono text-[11px] text-muted-foreground">趣味 {capModel.fun.correctCount}/{capModel.fun.totalCount}</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      ['Agent', capModel.scores.agent],
                      ['代码', capModel.scores.code],
                      ['长文', capModel.scores.long_context],
                      ['数学', capModel.scores.math],
                    ].map(([lbl, val]) => (
                      <div key={String(lbl)} className="rounded-lg border border-border/70 bg-muted/40 py-2">
                        <div className="text-[10.5px] font-semibold text-muted-foreground">{lbl}</div>
                        <div className="mt-0.5 text-sm font-extrabold tabular-nums text-foreground">{fmtNum(Number(val), 1)}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card p-3.5 text-xs">
                  <div className="mb-2 flex items-center justify-between font-bold text-foreground">
                    <span>Token 消耗与标价</span>
                    <span className="tabular-nums text-muted-foreground">推理占比 {fmtPct(reasoningRatio, 1)}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg bg-muted/40 py-1.5">
                      <div className="text-[10px] text-muted-foreground">每题输出</div>
                      <div className="font-extrabold tabular-nums">{fmtInt(capModel.tokens.index.output)}</div>
                    </div>
                    <div className="rounded-lg bg-muted/40 py-1.5">
                      <div className="text-[10px] text-muted-foreground">推理思考</div>
                      <div className="font-extrabold tabular-nums text-violet-600 dark:text-violet-300">{fmtInt(capModel.tokens.index.reasoning)}</div>
                    </div>
                    <div className="rounded-lg bg-muted/40 py-1.5">
                      <div className="text-[10px] text-muted-foreground">可见答案</div>
                      <div className="font-extrabold tabular-nums text-sky-600 dark:text-sky-300">{fmtInt(capModel.tokens.index.answer)}</div>
                    </div>
                  </div>
                  <p className="mt-2.5 text-[11px] text-muted-foreground">
                    标价 ($/1M)：输入 {capModel.pricing.uncachedInput} / 命中 {capModel.pricing.cachedInput} / 输出 {capModel.pricing.output}
                    {capModel.pricing.note ? ` · ${capModel.pricing.note}` : ''}
                  </p>
                </div>
              </>
            ) : null}

            {flagshipSlo30 ? (
              <div className="rounded-xl border border-border bg-card p-3.5">
                <div className="mb-2 flex items-center justify-between text-xs font-bold text-foreground">
                  <span className="inline-flex items-center gap-1.5"><Zap className="size-3.5 text-emerald-500" />自部署旗舰节点实测</span>
                  <span className="text-[11px] text-muted-foreground">{flagshipSlo30.measuredDate}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-muted/40 py-2">
                    <div className="text-[10px] text-muted-foreground">SLO 30 卡时费</div>
                    <div className="text-sm font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                      {fmtUsd(flagshipSlo30.point.usdPerGpuHour, 2)}
                    </div>
                  </div>
                  <div className="rounded-lg bg-muted/40 py-2">
                    <div className="text-[10px] text-muted-foreground">峰值单卡吞吐</div>
                    <div className="text-sm font-black tabular-nums text-foreground">{fmtInt(peakTps)}</div>
                  </div>
                  <div className="rounded-lg bg-muted/40 py-2">
                    <div className="text-[10px] text-muted-foreground">TTFT P90</div>
                    <div className="text-sm font-black tabular-nums text-foreground">{fmtNum(flagshipSlo30.point.ttftP90, 2)} s</div>
                  </div>
                </div>
              </div>
            ) : null}

            {capModel?.pelicanUrl ? (
              <>
                <Separator />
                <div className="overflow-hidden rounded-xl border border-border bg-card">
                  <div className="flex items-center justify-between border-b border-border/70 px-3.5 py-2">
                    <span className="text-xs font-bold text-foreground">鹈鹕骑自行车 · 实录预览</span>
                    {onOpenPelican ? (
                      <Button type="button" size="sm" variant="ghost" className="h-7 gap-1 px-2 text-[11px]" onClick={() => onOpenPelican(capModel)}>
                        <Maximize2 className="size-3" />交互全屏
                      </Button>
                    ) : null}
                  </div>
                  <video
                    src={capModel.pelicanUrl.replace(/\.html$/, '.mp4')}
                    poster={capModel.pelicanUrl.replace(/\.html$/, '.webp')}
                    autoPlay
                    loop
                    muted
                    playsInline
                    className="block aspect-[16/10] w-full object-cover"
                  />
                </div>
              </>
            ) : null}
          </div>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}
