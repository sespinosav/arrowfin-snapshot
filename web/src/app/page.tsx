'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, persistSession } from '@/lib/api';

const SAMPLE_TRADERS = [
  { id: 'T-001', label: 'Sarah C.', broker: 'ArrowFin Retail' },
  { id: 'T-002', label: 'Marcus W.', broker: 'ArrowFin Retail' },
  { id: 'T-003', label: 'Elena R.', broker: 'OverWatch1 (Prop)' },
  { id: 'T-004', label: 'David K.', broker: 'OverWatch1 (Prop)' },
  { id: 'T-005', label: 'Trader 5', broker: 'OverWatch2 (Prop)' },
];

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function impersonate(traderId: string) {
    setLoading(traderId);
    setError(null);
    try {
      const r = await api.devLogin(traderId);
      persistSession(r.access_token, r.trader);
      router.push('/snapshot');
    } catch (e: any) {
      setError(e?.message ?? 'login failed');
    } finally {
      setLoading(null);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-xl bg-bg-panel/80 backdrop-blur-md border border-white/10 rounded-2xl p-8 shadow-glow">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-accent-violet to-accent-cyan shadow-glow" />
          <h1 className="text-2xl font-bold tracking-tight">
            Arrow<span className="text-accent-violet">Fin</span> · Trader Console
          </h1>
        </div>
        <p className="text-sm text-zinc-400 mb-6">
          Pick a trader to impersonate. This is a <span className="text-accent-amber">dev-only</span>{' '}
          login — in production you would land here via SSO/OIDC.
        </p>

        <div className="grid gap-2">
          {SAMPLE_TRADERS.map((t) => (
            <button
              key={t.id}
              onClick={() => impersonate(t.id)}
              disabled={loading !== null}
              className="flex items-center justify-between p-4 rounded-xl bg-bg-raised border border-white/5 hover:border-accent-violet/50 hover:bg-bg-raised/80 transition-all disabled:opacity-50"
            >
              <div className="text-left">
                <div className="font-semibold text-zinc-100">{t.label}</div>
                <div className="text-xs text-zinc-500">{t.broker}</div>
              </div>
              <div className="flex items-center gap-2">
                <code className="text-xs text-accent-cyan">{t.id}</code>
                {loading === t.id ? (
                  <span className="text-xs text-accent-violet">…</span>
                ) : (
                  <span className="text-zinc-500">→</span>
                )}
              </div>
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-4 p-3 rounded-lg bg-risk-danger/10 border border-risk-danger/40 text-risk-danger text-sm">
            {error}
          </div>
        )}
      </div>
    </main>
  );
}
