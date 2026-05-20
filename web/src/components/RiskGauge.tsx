import clsx from 'clsx';

export function RiskGauge({ score }: { score: number }) {
  // >75 must be visually unmissable — per spec.
  const high = score > 75;
  const mid = score > 40 && score <= 75;
  const color = high ? 'text-risk-danger' : mid ? 'text-risk-warn' : 'text-risk-ok';
  const bar = high ? 'bg-risk-danger' : mid ? 'bg-risk-warn' : 'bg-risk-ok';

  return (
    <div
      className={clsx(
        'rounded-2xl p-5 border transition-all',
        high
          ? 'bg-risk-danger/10 border-risk-danger shadow-glow-danger animate-pulseDanger'
          : 'bg-bg-panel border-white/10',
      )}
    >
      <div className="flex items-baseline justify-between mb-3">
        <span className="text-xs uppercase tracking-widest text-zinc-400">Risk Score</span>
        {high && (
          <span className="text-[10px] uppercase tracking-widest text-risk-danger font-bold">
            ⚠ HIGH EXPOSURE
          </span>
        )}
      </div>
      <div className="flex items-end gap-2 mb-3">
        <span className={clsx('text-5xl font-bold font-tabular', color)}>
          {score.toFixed(1)}
        </span>
        <span className="text-zinc-500 text-sm pb-2">/ 100</span>
      </div>
      <div className="h-2 w-full bg-bg-raised rounded-full overflow-hidden">
        <div
          className={clsx('h-full transition-all duration-500', bar)}
          style={{ width: `${Math.min(100, score)}%` }}
        />
      </div>
      <div className="flex justify-between text-[10px] text-zinc-600 mt-1">
        <span>0</span>
        <span>40</span>
        <span className="text-risk-warn">75</span>
        <span>100</span>
      </div>
    </div>
  );
}
