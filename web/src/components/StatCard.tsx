import clsx from 'clsx';

export function StatCard({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: 'neutral' | 'good' | 'bad' | 'accent';
}) {
  const toneCls = {
    neutral: 'text-zinc-100',
    good: 'text-risk-ok',
    bad: 'text-risk-danger',
    accent: 'text-accent-cyan',
  }[tone];
  return (
    <div className="rounded-2xl p-5 bg-bg-panel border border-white/10">
      <div className="text-xs uppercase tracking-widest text-zinc-400 mb-2">{label}</div>
      <div className={clsx('text-2xl font-semibold font-tabular', toneCls)}>{value}</div>
      {hint && <div className="text-xs text-zinc-500 mt-1">{hint}</div>}
    </div>
  );
}

export function formatUsd(n: number): string {
  const sign = n < 0 ? '-' : '';
  return `${sign}$${Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function pnlTone(n: number): 'good' | 'bad' | 'neutral' {
  if (n > 0) return 'good';
  if (n < 0) return 'bad';
  return 'neutral';
}
