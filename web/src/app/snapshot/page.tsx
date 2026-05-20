'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, clearSession, Fill, getTrader, LoggedTrader } from '@/lib/api';
import { useFillStream } from '@/lib/useFillStream';
import { RiskGauge } from '@/components/RiskGauge';
import { StatCard, formatUsd, pnlTone } from '@/components/StatCard';
import { PositionsTable } from '@/components/PositionsTable';
import { FillSimulator } from '@/components/FillSimulator';
import { LiveFillsFeed } from '@/components/LiveFillsFeed';

export default function SnapshotPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [trader, setTrader] = useState<LoggedTrader | null>(null);
  const [recentFills, setRecentFills] = useState<Fill[]>([]);

  useEffect(() => {
    const t = getTrader();
    if (!t) router.replace('/');
    else setTrader(t);
  }, [router]);

  const query = useQuery({
    queryKey: ['snapshot'],
    queryFn: api.getMySnapshot,
    enabled: !!trader,
    refetchInterval: 30_000,
  });

  const wsStatus = useFillStream((f) => {
    setRecentFills((prev) => [f, ...prev].slice(0, 50));
    qc.invalidateQueries({ queryKey: ['snapshot'] });
  });

  if (!trader) return null;

  return (
    <main className="min-h-screen p-6 max-w-7xl mx-auto">
      {/* header */}
      <header className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-accent-violet to-accent-cyan shadow-glow" />
          <div>
            <div className="text-lg font-bold">
              Arrow<span className="text-accent-violet">Fin</span> · Daily Snapshot
            </div>
            <div className="text-xs text-zinc-500">
              <span className="text-zinc-300">{trader.displayName}</span> · trader{' '}
              <code className="text-accent-cyan">{trader.id}</code> · tenant{' '}
              <code className="text-accent-cyan">{trader.brokerId}</code>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <StreamPill status={wsStatus} />
          <button
            onClick={() => {
              clearSession();
              router.replace('/');
            }}
            className="text-xs text-zinc-400 hover:text-white underline underline-offset-4"
          >
            sign out
          </button>
        </div>
      </header>

      {query.isLoading && <SkeletonBoard />}
      {query.isError && (
        <ErrorBox
          message={(query.error as Error).message}
          onRetry={() => query.refetch()}
          onLogout={() => {
            clearSession();
            router.replace('/');
          }}
        />
      )}

      {query.data && (
        <>
          {/* top row */}
          <section className="grid grid-cols-1 lg:grid-cols-4 gap-4 mb-6">
            <div className="lg:col-span-2">
              <RiskGauge score={query.data.totals.riskScore} />
            </div>
            <StatCard
              label="Day Realized P&L"
              value={formatUsd(query.data.totals.realizedPnlUsd)}
              tone={pnlTone(query.data.totals.realizedPnlUsd)}
              hint={`Commissions ${formatUsd(query.data.totals.commissionsUsd)}`}
            />
            <StatCard
              label="Day Unrealized P&L"
              value={formatUsd(query.data.totals.unrealizedPnlUsd)}
              tone={pnlTone(query.data.totals.unrealizedPnlUsd)}
              hint={`Notional ${formatUsd(query.data.totals.positionsNotionalUsd)}`}
            />
          </section>

          {/* accounts */}
          <section className="grid grid-cols-1 gap-4 mb-6">
            {query.data.accounts.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-bg-panel p-8 text-center text-zinc-500">
                No active accounts for this trader.
              </div>
            ) : (
              query.data.accounts.map((a) => <PositionsTable key={a.accountId} account={a} />)
            )}
          </section>

          {/* dev tools row */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <FillSimulator accounts={query.data.accounts} />
            <LiveFillsFeed fills={recentFills} />
          </section>

          <footer className="mt-8 text-[11px] text-zinc-600 text-center">
            asOf {new Date(query.data.asOf).toLocaleString()} · dayStart{' '}
            {new Date(query.data.dayStart).toLocaleString()}
          </footer>
        </>
      )}
    </main>
  );
}

function StreamPill({ status }: { status: string }) {
  const color =
    status === 'connected'
      ? 'bg-risk-ok'
      : status === 'connecting'
        ? 'bg-accent-amber'
        : status === 'error'
          ? 'bg-risk-danger'
          : 'bg-zinc-500';
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-bg-panel border border-white/10 text-xs">
      <span className={`w-2 h-2 rounded-full ${color}`} />
      <span className="text-zinc-400">ws · {status}</span>
    </div>
  );
}

function SkeletonBoard() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-32 rounded-2xl bg-bg-panel border border-white/10" />
        ))}
      </div>
      <div className="h-48 rounded-2xl bg-bg-panel border border-white/10" />
    </div>
  );
}

function ErrorBox({
  message,
  onRetry,
  onLogout,
}: {
  message: string;
  onRetry: () => void;
  onLogout: () => void;
}) {
  return (
    <div className="rounded-2xl border border-risk-danger/40 bg-risk-danger/10 p-6">
      <div className="font-semibold text-risk-danger">Failed to load snapshot</div>
      <div className="text-xs text-zinc-400 mt-1 break-words">{message}</div>
      <div className="flex gap-2 mt-4">
        <button
          onClick={onRetry}
          className="px-3 py-1.5 rounded-lg bg-bg-raised border border-white/10 text-sm hover:bg-bg-panel"
        >
          retry
        </button>
        <button
          onClick={onLogout}
          className="px-3 py-1.5 rounded-lg bg-bg-raised border border-white/10 text-sm hover:bg-bg-panel"
        >
          sign out
        </button>
      </div>
    </div>
  );
}
