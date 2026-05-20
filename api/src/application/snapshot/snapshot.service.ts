import { Inject, Injectable, Logger, ForbiddenException, Optional } from '@nestjs/common';
import {
  ACCOUNT_REPOSITORY,
  FILL_EVENT_PUBLISHER,
  FILL_REPOSITORY,
  INSTRUMENT_REPOSITORY,
  MARKET_DATA_PORT,
  SNAPSHOT_CACHE,
} from '../ports/tokens';
import {
  AccountRepository,
  FillEventPublisher,
  FillRepository,
  InstrumentRepository,
  MarketDataPort,
} from '../ports/repositories';
import { SnapshotCache } from '../ports/cache';
import { SnapshotCalculator } from '../../domain/snapshot/snapshot.calculator';
import { TraderSnapshot, FillDomain } from '../../domain/snapshot/snapshot.model';

/** Snapshot cache TTL. Short so a missed invalidation self-heals quickly. */
const SNAPSHOT_TTL_SECONDS = 5;

@Injectable()
export class SnapshotService {
  private readonly logger = new Logger(SnapshotService.name);

  constructor(
    @Inject(FILL_REPOSITORY) private readonly fills: FillRepository,
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: AccountRepository,
    @Inject(INSTRUMENT_REPOSITORY) private readonly instruments: InstrumentRepository,
    @Inject(MARKET_DATA_PORT) private readonly market: MarketDataPort,
    @Inject(FILL_EVENT_PUBLISHER) private readonly publisher: FillEventPublisher,
    @Optional() @Inject(SNAPSHOT_CACHE) private readonly cache: SnapshotCache | null = null,
  ) {}

  /**
   * Build the trader daily snapshot. Tenant scoping happens at the repository
   * boundary: `brokerId` comes from the JWT, never from the request body.
   */
  async getTraderSnapshot(brokerId: string, traderId: string): Promise<TraderSnapshot> {
    // Cache lookup. Key is tenant-scoped by construction (see SnapshotRedisCache).
    if (this.cache) {
      const cached = await this.cache.get(brokerId, traderId);
      if (cached) return cached;
    }

    // "Today" — fixed dataset date in dev; in prod this would be exchange-session aware.
    const { dayStart, asOf } = computeDayWindow();

    const [accounts, fills, instruments] = await Promise.all([
      this.accounts.listForTrader(brokerId, traderId),
      this.fills.listForTraderInWindow(brokerId, traderId, dayStart, asOf),
      this.instruments.listAll(),
    ]);

    const instrumentMap = new Map(instruments.map((i) => [i.symbol, i]));

    // Seed market prices from the latest fill we have observed for each symbol.
    const marketPrices = new Map<string, number>();
    for (const inst of instruments) {
      const cached = this.market.getPrice(inst.symbol);
      if (cached !== undefined) marketPrices.set(inst.symbol, cached);
    }
    for (const f of fills) {
      this.market.observe(f.instrumentSymbol, f.price);
      marketPrices.set(f.instrumentSymbol, f.price);
    }

    const accountSnapshots = accounts.map((acc) =>
      SnapshotCalculator.buildAccountSnapshot(
        acc,
        fills.filter((f) => f.accountId === acc.id),
        instrumentMap,
        marketPrices,
      ),
    );

    const snapshot = SnapshotCalculator.aggregate(
      traderId,
      brokerId,
      accountSnapshots,
      dayStart,
      asOf,
    );

    if (this.cache) {
      // Fire-and-forget set is fine; on failure we just recompute next request.
      await this.cache.set(brokerId, traderId, snapshot, SNAPSHOT_TTL_SECONDS);
    }
    return snapshot;
  }

  /**
   * Records a dev/test fill. Enforces that (brokerId, traderId) from the JWT
   * actually owns the target account before any write happens.
   */
  async recordDevFill(
    brokerId: string,
    traderId: string,
    input: {
      accountId: string;
      instrumentSymbol: string;
      side: 'BUY' | 'SELL';
      quantity: number;
      price: number;
    },
  ): Promise<FillDomain> {
    const owned = await this.accounts.findOwned(brokerId, traderId, input.accountId);
    if (!owned) {
      // Don't reveal whether the account exists — uniform 403.
      throw new ForbiddenException('Account not accessible');
    }

    const orderId = `DEV-${Date.now()}`;
    const fill = await this.fills.create({
      brokerId,
      accountId: input.accountId,
      instrumentSymbol: input.instrumentSymbol,
      side: input.side,
      quantity: input.quantity,
      price: input.price,
      filledAt: new Date(),
      commissionUsd: 0,
      orderId,
      liquidity: 'T',
    });

    this.market.observe(input.instrumentSymbol, input.price);
    // Invalidate BEFORE publishing the WS event so any client that immediately
    // re-fetches /snapshot/me on the fill notification gets fresh numbers.
    if (this.cache) await this.cache.invalidate(brokerId, traderId);
    this.publisher.publishFill(brokerId, traderId, fill);
    this.logger.log(
      `dev-fill brokerId=${brokerId} traderId=${traderId} acct=${input.accountId} sym=${input.instrumentSymbol}`,
    );
    return fill;
  }
}

/**
 * Returns the dataset's notion of "today". The fixture is dated 2026-05-13 and
 * we still want the demo to show real positions, so when the wall clock is
 * outside that day we treat the dataset day as "today" but stretch the window
 * to include any new dev-fills inserted after the wall clock.
 */
export function computeDayWindow(now = new Date()): { dayStart: Date; asOf: Date } {
  const DATASET_DAY = new Date('2026-05-13T00:00:00Z');
  const datasetEnd = new Date('2026-05-14T00:00:00Z');
  if (now < DATASET_DAY) return { dayStart: DATASET_DAY, asOf: datasetEnd };
  // Window from dataset day-start through now, so historical fills + live ones are both included.
  return { dayStart: DATASET_DAY, asOf: now > datasetEnd ? now : datasetEnd };
}
