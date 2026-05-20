/**
 * Domain types for the Trader Daily Snapshot.
 * Pure data — no Nest, no Prisma. Safe to import from anywhere.
 */

export type Side = 'BUY' | 'SELL';

export interface FillDomain {
  id: string;
  brokerId: string;
  accountId: string;
  instrumentSymbol: string;
  side: Side;
  quantity: number;
  price: number;
  filledAt: Date;
  commissionUsd: number;
}

export interface InstrumentDomain {
  symbol: string;
  pointValueUsd: number;
  tickSize: number;
}

export interface AccountDomain {
  id: string;
  brokerId: string;
  traderId: string;
  accountNumber: string;
  accountType: string;
  balance: number;
  status: string;
}

export interface PositionView {
  instrumentSymbol: string;
  netQty: number;          // signed
  avgPrice: number;        // weighted avg of currently-open lot
  marketPrice: number;     // mocked
  unrealizedPnlUsd: number;
  notionalUsd: number;     // |netQty| * marketPrice * pointValue
}

export interface AccountSnapshot {
  accountId: string;
  accountNumber: string;
  balance: number;
  positions: PositionView[];
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  commissionsUsd: number;
  positionsNotionalUsd: number;
  riskScore: number;       // 0..100
}

export interface TraderSnapshot {
  traderId: string;
  brokerId: string;
  asOf: string;            // ISO
  dayStart: string;        // ISO
  accounts: AccountSnapshot[];
  totals: {
    realizedPnlUsd: number;
    unrealizedPnlUsd: number;
    commissionsUsd: number;
    positionsNotionalUsd: number;
    riskScore: number;
  };
}
