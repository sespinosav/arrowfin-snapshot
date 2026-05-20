import clsx from 'clsx';
import { Fill } from '@/lib/api';

export function LiveFillsFeed({ fills }: { fills: Fill[] }) {
  return (
    <div className="rounded-2xl bg-bg-panel border border-white/10 overflow-hidden">
      <div className="p-4 border-b border-white/10 flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-zinc-400">Live Fills</div>
          <div className="text-xs text-zinc-500">Streamed via WebSocket</div>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-risk-ok animate-pulse" />
          <span className="text-[10px] uppercase tracking-widest text-zinc-500">live</span>
        </div>
      </div>
      {fills.length === 0 ? (
        <div className="p-8 text-center text-zinc-500 text-sm">
          Waiting for fills… try the simulator.
        </div>
      ) : (
        <ul className="divide-y divide-white/5 max-h-72 overflow-y-auto">
          {fills.map((f, idx) => (
            <li
              key={f.id}
              className={clsx(
                'flex items-center justify-between px-4 py-2 text-sm font-tabular',
                idx === 0 && 'animate-flash',
              )}
            >
              <div className="flex items-center gap-3">
                <span
                  className={clsx(
                    'text-[10px] uppercase tracking-widest px-1.5 py-0.5 rounded',
                    f.side === 'BUY'
                      ? 'bg-risk-ok/15 text-risk-ok'
                      : 'bg-risk-danger/15 text-risk-danger',
                  )}
                >
                  {f.side}
                </span>
                <span className="font-semibold">{f.instrumentSymbol}</span>
                <span className="text-zinc-400">×{f.quantity}</span>
                <span className="text-zinc-300">@ {Number(f.price).toFixed(2)}</span>
              </div>
              <div className="text-[10px] text-zinc-500">
                {new Date(f.filledAt).toLocaleTimeString()}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
