import { useEffect, useRef, type RefObject } from 'react';
import { Chart, type ChartConfiguration } from 'chart.js';
import { cn } from 'cn';
import { subscribeIconLoad } from '@/lib/chart-kit';

interface ChartCanvasProps {
  config: ChartConfiguration | null;
  className?: string;
  ariaLabel: string;
  chartRef?: RefObject<Chart | null>;
}

export function ChartCanvas({ config, className, ariaLabel, chartRef }: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !config) return;
    const chart = new Chart(canvas, config);
    if (chartRef) chartRef.current = chart;
    const unsub = subscribeIconLoad(() => {
      if (chart.ctx) chart.draw();
    });
    return () => {
      unsub();
      if (chartRef && chartRef.current === chart) chartRef.current = null;
      chart.destroy();
    };
  }, [chartRef, config]);

  return (
    <div className={cn('relative w-full', className)}>
      <canvas ref={canvasRef} role="img" aria-label={ariaLabel} />
    </div>
  );
}
