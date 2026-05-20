import { SnapshotCalculator } from './snapshot.calculator';
import {
  AccountDomain,
  FillDomain,
  InstrumentDomain,
} from './snapshot.model';

/**
 * Pure-function unit tests for the snapshot calculator.
 *
 * Disclosure: I (Santiago) used an LLM to scaffold the table of test cases
 * below; I reviewed every expected number by hand against the spec formula
 * before committing.
 */

const account: AccountDomain = {
  id: 'ACC-1',
  brokerId: 'BRK-X',
  traderId: 'T-X',
  accountNumber: 'TEST-1',
  accountType: 'funded',
  balance: 50_000,
  status: 'active',
};

const instruments = new Map<string, InstrumentDomain>([
  ['ES', { symbol: 'ES', pointValueUsd: 50, tickSize: 0.25 }],
  ['MES', { symbol: 'MES', pointValueUsd: 5, tickSize: 0.25 }],
]);

function fill(partial: {
  side: 'BUY' | 'SELL';
  quantity: number;
  price: number;
  filledAt: string;
  id?: string;
  instrumentSymbol?: string;
  accountId?: string;
  commissionUsd?: number;
}): FillDomain {
  return {
    id: partial.id ?? Math.random().toString(),
    brokerId: 'BRK-X',
    accountId: partial.accountId ?? 'ACC-1',
    instrumentSymbol: partial.instrumentSymbol ?? 'ES',
    side: partial.side,
    quantity: partial.quantity,
    price: partial.price,
    filledAt: new Date(partial.filledAt),
    commissionUsd: partial.commissionUsd ?? 0,
  };
}

describe('SnapshotCalculator', () => {
  it('round-trip BUY 2 / SELL 2 ES at +2.25 pts realizes +$225 and leaves no position', () => {
    const fills: FillDomain[] = [
      fill({ side: 'BUY', quantity: 2, price: 5821.25, filledAt: '2026-05-13T13:32:14Z' }),
      fill({ side: 'SELL', quantity: 2, price: 5823.50, filledAt: '2026-05-13T13:48:09Z' }),
    ];
    const snap = SnapshotCalculator.buildAccountSnapshot(account, fills, instruments, new Map());
    expect(snap.positions).toHaveLength(0);
    // (5823.50 - 5821.25) * 2 * 50 = 225
    expect(snap.realizedPnlUsd).toBeCloseTo(225, 2);
    expect(snap.unrealizedPnlUsd).toBe(0);
    expect(snap.positionsNotionalUsd).toBe(0);
    expect(snap.riskScore).toBe(0);
  });

  it('leaves an open long with weighted-average price and unrealized PnL vs market', () => {
    const fills: FillDomain[] = [
      fill({ side: 'BUY', quantity: 1, price: 5800, filledAt: '2026-05-13T14:00:00Z' }),
      fill({ side: 'BUY', quantity: 3, price: 5810, filledAt: '2026-05-13T14:05:00Z' }),
    ];
    const market = new Map<string, number>([['ES', 5820]]);
    const snap = SnapshotCalculator.buildAccountSnapshot(account, fills, instruments, market);
    expect(snap.positions).toHaveLength(1);
    const p = snap.positions[0];
    expect(p.netQty).toBe(4);
    // (1*5800 + 3*5810)/4 = 5807.5
    expect(p.avgPrice).toBeCloseTo(5807.5, 4);
    // (5820 - 5807.5) * 4 * 50 = 2500
    expect(p.unrealizedPnlUsd).toBeCloseTo(2500, 2);
    // notional = 4 * 5820 * 50 = 1,164,000
    expect(p.notionalUsd).toBeCloseTo(1_164_000, 0);
    // risk = min(100, 1164000 / 50000 * 100) = 100
    expect(snap.riskScore).toBe(100);
  });

  it('flips short→long when an oversized BUY consumes a short position', () => {
    const fills: FillDomain[] = [
      fill({ side: 'SELL', quantity: 2, price: 5800, filledAt: '2026-05-13T14:00:00Z' }),
      fill({ side: 'BUY', quantity: 5, price: 5790, filledAt: '2026-05-13T14:10:00Z' }),
    ];
    const market = new Map<string, number>([['ES', 5795]]);
    const snap = SnapshotCalculator.buildAccountSnapshot(account, fills, instruments, market);
    // Closed 2 short at +10 pts each → realized = 2 * 10 * 50 = 1000
    expect(snap.realizedPnlUsd).toBeCloseTo(1000, 2);
    // Remaining 3 long at 5790, market 5795 → unrealized = 3 * 5 * 50 = 750
    expect(snap.positions).toHaveLength(1);
    expect(snap.positions[0].netQty).toBe(3);
    expect(snap.positions[0].avgPrice).toBeCloseTo(5790, 4);
    expect(snap.positions[0].unrealizedPnlUsd).toBeCloseTo(750, 2);
  });

  it('subtracts commissions from realized PnL', () => {
    const fills: FillDomain[] = [
      fill({ side: 'BUY', quantity: 1, price: 100, filledAt: '2026-05-13T14:00:00Z', commissionUsd: 2.5 }),
      fill({ side: 'SELL', quantity: 1, price: 100, filledAt: '2026-05-13T14:01:00Z', commissionUsd: 2.5 }),
    ];
    const snap = SnapshotCalculator.buildAccountSnapshot(account, fills, instruments, new Map());
    expect(snap.commissionsUsd).toBe(5);
    // 0 gross - 5 commissions
    expect(snap.realizedPnlUsd).toBe(-5);
  });

  it('risk score caps at 100 even when notional dwarfs balance', () => {
    const fills: FillDomain[] = [
      fill({ side: 'BUY', quantity: 50, price: 5800, filledAt: '2026-05-13T14:00:00Z' }),
    ];
    const market = new Map<string, number>([['ES', 5800]]);
    const snap = SnapshotCalculator.buildAccountSnapshot(account, fills, instruments, market);
    expect(snap.riskScore).toBe(100);
  });
});
