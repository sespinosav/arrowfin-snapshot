import { ForbiddenException } from '@nestjs/common';
import { SnapshotService } from './snapshot.service';
import {
  AccountRepository,
  FillEventPublisher,
  FillRepository,
  InstrumentRepository,
  MarketDataPort,
} from '../ports/repositories';

/**
 * Verifies the cross-tenant attack path is blocked at the service boundary:
 * an authenticated trader on broker A cannot post a fill against an account
 * that belongs to broker B, even if they know its accountId.
 */
describe('SnapshotService — tenant isolation', () => {
  it('rejects a dev-fill against an account owned by a different tenant', async () => {
    const accounts: AccountRepository = {
      listForTrader: jest.fn().mockResolvedValue([]),
      // The account exists in DB but findOwned scopes by (brokerId, traderId)
      // and therefore returns null when the principal isn't the owner.
      findOwned: jest.fn().mockResolvedValue(null),
    };
    const fills: FillRepository = {
      listForTraderInWindow: jest.fn(),
      create: jest.fn(),
    };
    const instruments: InstrumentRepository = { listAll: jest.fn().mockResolvedValue([]) };
    const market: MarketDataPort = { getPrice: () => undefined, observe: jest.fn() };
    const publisher: FillEventPublisher = { publishFill: jest.fn() };

    const svc = new SnapshotService(fills, accounts, instruments, market, publisher);

    await expect(
      svc.recordDevFill('BRK-A', 'T-001', {
        accountId: 'ACC-BELONGS-TO-BRK-B',
        instrumentSymbol: 'ES',
        side: 'BUY',
        quantity: 1,
        price: 5800,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(accounts.findOwned).toHaveBeenCalledWith('BRK-A', 'T-001', 'ACC-BELONGS-TO-BRK-B');
    expect(fills.create).not.toHaveBeenCalled();
    expect(publisher.publishFill).not.toHaveBeenCalled();
  });
});
