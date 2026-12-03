import { useEffect, useRef } from 'react';
import { Chart, type ChartConfiguration } from 'chart.js';
import { cn } from 'cn';
import { subscribeIconLoad } from '@/lib/chart-kit';

interface ChartCanvasProps {
  config: ChartConfiguration | null;
  className?: string;
  ariaLabel: string;
}

export function ChartCanvas({ config, className, ariaLabel }: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !config) return;
    const chart = new Chart(canvas, config);
    const unsub = subscribeIconLoad(() => {
      if (chart.ctx) chart.draw();
    });
    return () => {
      unsub();
      chart.destroy();
    };
  }, [config]);

  return (
    <div className={cn('relative w-full', className)}>
      <canvas ref={canvasRef} role="img" aria-label={ariaLabel} />
    </div>
  );
}
