import { Inject, Injectable, Logger, ForbiddenException } from '@nestjs/common';
import {
  ACCOUNT_REPOSITORY,
  FILL_EVENT_PUBLISHER,
  FILL_REPOSITORY,
  INSTRUMENT_REPOSITORY,
  MARKET_DATA_PORT,
} from '../ports/tokens';
import {
  AccountRepository,
  FillEventPublisher,
  FillRepository,
  InstrumentRepository,
  MarketDataPort,
} from '../ports/repositories';
import { SnapshotCalculator } from '../../domain/snapshot/snapshot.calculator';
import { TraderSnapshot, FillDomain } from '../../domain/snapshot/snapshot.model';

@Injectable()
export class SnapshotService {
  private readonly logger = new Logger(SnapshotService.name);

  constructor(
    @Inject(FILL_REPOSITORY) private readonly fills: FillRepository,
    @Inject(ACCOUNT_REPOSITORY) private readonly accounts: AccountRepository,
    @Inject(INSTRUMENT_REPOSITORY) private readonly instruments: InstrumentRepository,
    @Inject(MARKET_DATA_PORT) private readonly market: MarketDataPort,
    @Inject(FILL_EVENT_PUBLISHER) private readonly publisher: FillEventPublisher,
  ) {}

  /**
   * Build the trader daily snapshot. Tenant scoping happens at the repository
   * boundary: `brokerId` comes from the JWT, never from the request body.
   */
  async getTraderSnapshot(brokerId: string, traderId: string): Promise<TraderSnapshot> {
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

    return SnapshotCalculator.aggregate(
      traderId,
      brokerId,
      accountSnapshots,
      dayStart,
      asOf,
    );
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
