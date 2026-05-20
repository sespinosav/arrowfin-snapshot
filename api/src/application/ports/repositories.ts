import { AccountDomain, FillDomain, InstrumentDomain } from '../../domain/snapshot/snapshot.model';

export interface FillRepository {
  /** All fills for a trader's accounts within [from, to). MUST be tenant-scoped. */
  listForTraderInWindow(
    brokerId: string,
    traderId: string,
    from: Date,
    to: Date,
  ): Promise<FillDomain[]>;

  /** Create a fill. Caller MUST already have validated tenant + account ownership. */
  create(input: Omit<FillDomain, 'id'> & { orderId: string; liquidity: 'M' | 'T' }): Promise<FillDomain>;
}

export interface AccountRepository {
  listForTrader(brokerId: string, traderId: string): Promise<AccountDomain[]>;
  findOwned(
    brokerId: string,
    traderId: string,
    accountId: string,
  ): Promise<AccountDomain | null>;
}

export interface InstrumentRepository {
  listAll(): Promise<InstrumentDomain[]>;
}

export interface MarketDataPort {
  /** Get current mocked market price for instrument, or undefined if unknown. */
  getPrice(symbol: string): number | undefined;
  /** Observed price update (e.g. fresh fill). */
  observe(symbol: string, price: number): void;
}

export interface FillEventPublisher {
  publishFill(brokerId: string, traderId: string, fill: FillDomain): void;
}
