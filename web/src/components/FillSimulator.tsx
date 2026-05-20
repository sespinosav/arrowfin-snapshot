'use client';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, AccountSnapshot, DevFillInput } from '@/lib/api';

const SYMBOLS = ['ES', 'NQ', 'MES', 'CL', 'GC'];

export function FillSimulator({ accounts }: { accounts: AccountSnapshot[] }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<DevFillInput>({
    accountId: accounts[0]?.accountId ?? '',
    instrumentSymbol: 'ES',
    side: 'BUY',
    quantity: 1,
    price: 5820,
  });
  const [err, setErr] = useState<string | null>(null);

  const m = useMutation({
    mutationFn: (input: DevFillInput) => api.postDevFill(input),
    onSuccess: () => {
      // The WS push will refresh, but trigger a hard refetch anyway as a safety net.
      qc.invalidateQueries({ queryKey: ['snapshot'] });
      setErr(null);
    },
    onError: (e: any) => setErr(e?.message ?? 'failed'),
  });

  return (
    <div className="rounded-2xl bg-bg-panel border border-white/10 p-5">
      <div className="text-xs uppercase tracking-widest text-zinc-400 mb-3">
        Fill Simulator (dev)
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-sm">
        <select
          value={form.accountId}
          onChange={(e) => setForm({ ...form, accountId: e.target.value })}
          className="bg-bg-raised rounded-lg px-2 py-2 border border-white/10 col-span-2"
        >
          {accounts.map((a) => (
            <option key={a.accountId} value={a.accountId}>
              {a.accountNumber}
            </option>
          ))}
        </select>
        <select
          value={form.instrumentSymbol}
          onChange={(e) => setForm({ ...form, instrumentSymbol: e.target.value })}
          className="bg-bg-raised rounded-lg px-2 py-2 border border-white/10"
        >
          {SYMBOLS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          value={form.side}
          onChange={(e) => setForm({ ...form, side: e.target.value as 'BUY' | 'SELL' })}
          className="bg-bg-raised rounded-lg px-2 py-2 border border-white/10"
        >
          <option value="BUY">BUY</option>
          <option value="SELL">SELL</option>
        </select>
        <input
          type="number"
          min={1}
          value={form.quantity}
          onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
          className="bg-bg-raised rounded-lg px-2 py-2 border border-white/10 font-tabular"
          placeholder="qty"
        />
        <input
          type="number"
          step="0.25"
          value={form.price}
          onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
          className="bg-bg-raised rounded-lg px-2 py-2 border border-white/10 font-tabular col-span-2"
          placeholder="price"
        />
        <button
          onClick={() => m.mutate(form)}
          disabled={m.isPending || !form.accountId}
          className="col-span-2 px-4 py-2 rounded-lg bg-gradient-to-r from-accent-violet to-accent-cyan text-bg font-semibold hover:opacity-90 disabled:opacity-40 transition"
        >
          {m.isPending ? 'sending…' : 'Push Fill →'}
        </button>
      </div>
      {err && (
        <div className="mt-3 text-xs text-risk-danger bg-risk-danger/10 border border-risk-danger/30 rounded p-2">
          {err}
        </div>
      )}
    </div>
  );
}
