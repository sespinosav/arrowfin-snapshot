import clsx from 'clsx';
import { AccountSnapshot } from '@/lib/api';
import { formatUsd, pnlTone } from './StatCard';

export function PositionsTable({ account }: { account: AccountSnapshot }) {
  return (
    <div className="rounded-2xl bg-bg-panel border border-white/10 overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b border-white/10">
        <div>
          <div className="font-semibold">{account.accountNumber}</div>
          <div className="text-xs text-zinc-500">
            balance {formatUsd(account.balance)} · risk {account.riskScore.toFixed(1)}
          </div>
        </div>
        <div className="flex gap-4 text-sm">
          <Mini label="Realized" v={account.realizedPnlUsd} />
          <Mini label="Unrealized" v={account.unrealizedPnlUsd} />
        </div>
      </div>

      {account.positions.length === 0 ? (
        <div className="p-8 text-center text-zinc-500 text-sm">No open positions.</div>
      ) : (
        <table className="w-full text-sm font-tabular">
          <thead className="text-xs uppercase tracking-wider text-zinc-500">
            <tr>
              <th className="text-left p-3">Symbol</th>
              <th className="text-right p-3">Net Qty</th>
              <th className="text-right p-3">Avg Px</th>
              <th className="text-right p-3">Market</th>
              <th className="text-right p-3">Unrealized</th>
              <th className="text-right p-3">Notional</th>
            </tr>
          </thead>
          <tbody>
            {account.positions.map((p) => {
              const long = p.netQty > 0;
              return (
                <tr key={p.instrumentSymbol} className="border-t border-white/5">
                  <td className="p-3">
                    <span className="font-semibold">{p.instrumentSymbol}</span>
                    <span
                      className={clsx(
                        'ml-2 text-[10px] px-1.5 py-0.5 rounded uppercase tracking-wider',
                        long
                          ? 'bg-risk-ok/15 text-risk-ok'
                          : 'bg-risk-danger/15 text-risk-danger',
                      )}
                    >
                      {long ? 'long' : 'short'}
                    </span>
                  </td>
                  <td className="text-right p-3">{p.netQty}</td>
                  <td className="text-right p-3">{p.avgPrice.toFixed(2)}</td>
                  <td className="text-right p-3 text-accent-cyan">
                    {p.marketPrice.toFixed(2)}
                  </td>
                  <td
                    className={clsx(
                      'text-right p-3',
                      pnlTone(p.unrealizedPnlUsd) === 'good'
                        ? 'text-risk-ok'
                        : pnlTone(p.unrealizedPnlUsd) === 'bad'
                          ? 'text-risk-danger'
                          : 'text-zinc-300',
                    )}
                  >
                    {formatUsd(p.unrealizedPnlUsd)}
                  </td>
                  <td className="text-right p-3 text-zinc-300">
                    {formatUsd(p.notionalUsd)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Mini({ label, v }: { label: string; v: number }) {
  const tone = pnlTone(v);
  return (
    <div className="text-right">
      <div className="text-[10px] uppercase text-zinc-500 tracking-widest">{label}</div>
      <div
        className={clsx(
          'font-semibold font-tabular',
          tone === 'good' ? 'text-risk-ok' : tone === 'bad' ? 'text-risk-danger' : 'text-zinc-300',
        )}
      >
        {formatUsd(v)}
      </div>
    </div>
  );
}
