import {
  AccountDomain,
  AccountSnapshot,
  FillDomain,
  InstrumentDomain,
  PositionView,
  TraderSnapshot,
} from './snapshot.model';

/**
 * Pure snapshot calculator.
 *
 * Position model: weighted-average open price.
 *   - Same side: avg' = (avg*qty + price*fillQty) / (qty + fillQty); qty += fillQty
 *   - Opposite side, partial close: realized += closedQty*(price - avg)*sign*pointValue
 *   - Opposite side, full flip: close existing fully (realize), then open remainder
 *     at fill price.
 *
 * Risk indicator follows the assignment spec verbatim:
 *   min(100, abs(positions_notional) / account_balance * 100)
 *
 * No I/O, no Decimal — caller is responsible for converting Prisma Decimal to
 * number before invoking. Kept pure so it is trivially unit-testable.
 */
export class SnapshotCalculator {
  static buildAccountSnapshot(
    account: AccountDomain,
    fills: FillDomain[],
    instruments: Map<string, InstrumentDomain>,
    marketPrices: Map<string, number>,
  ): AccountSnapshot {
    // Group fills by instrument and process chronologically.
    const grouped = new Map<string, FillDomain[]>();
    for (const f of fills) {
      if (!grouped.has(f.instrumentSymbol)) grouped.set(f.instrumentSymbol, []);
      grouped.get(f.instrumentSymbol)!.push(f);
    }

    let realized = 0;
    let commissions = 0;
    const positions: PositionView[] = [];

    for (const [symbol, list] of grouped) {
      list.sort((a, b) => a.filledAt.getTime() - b.filledAt.getTime());
      const inst = instruments.get(symbol);
      if (!inst) continue;
      const pv = inst.pointValueUsd;

      let netQty = 0;          // signed
      let avgPrice = 0;
      let openSign = 0;        // 1 long, -1 short, 0 flat

      for (const f of list) {
        commissions += f.commissionUsd;
        const signed = f.side === 'BUY' ? f.quantity : -f.quantity;

        if (netQty === 0) {
          netQty = signed;
          avgPrice = f.price;
          openSign = Math.sign(netQty);
          continue;
        }

        const sameSide = Math.sign(signed) === openSign;
        if (sameSide) {
          const newQty = netQty + signed;
          avgPrice =
            (avgPrice * Math.abs(netQty) + f.price * Math.abs(signed)) /
            Math.abs(newQty);
          netQty = newQty;
        } else {
          const closingQty = Math.min(Math.abs(signed), Math.abs(netQty));
          // Realized PnL for the closed portion.
          // Long close: (closePrice - avgPrice). Short close: (avgPrice - closePrice).
          const pnlPerUnit =
            openSign === 1 ? f.price - avgPrice : avgPrice - f.price;
          realized += pnlPerUnit * closingQty * pv;

          const remainingFill = Math.abs(signed) - closingQty;
          const remainingOpen = Math.abs(netQty) - closingQty;

          if (remainingOpen > 0) {
            netQty = openSign * remainingOpen;
            // avgPrice unchanged (we just trimmed the lot)
          } else if (remainingFill > 0) {
            // Full flip — open opposite at fill price.
            openSign = -openSign;
            netQty = openSign * remainingFill;
            avgPrice = f.price;
          } else {
            netQty = 0;
            avgPrice = 0;
            openSign = 0;
          }
        }
      }

      if (netQty !== 0) {
        const market = marketPrices.get(symbol) ?? avgPrice;
        const unreal =
          (openSign === 1 ? market - avgPrice : avgPrice - market) *
          Math.abs(netQty) *
          pv;
        positions.push({
          instrumentSymbol: symbol,
          netQty,
          avgPrice: round(avgPrice, 4),
          marketPrice: round(market, 4),
          unrealizedPnlUsd: round(unreal, 2),
          notionalUsd: round(Math.abs(netQty) * market * pv, 2),
        });
      }
    }

    const unrealized = positions.reduce((s, p) => s + p.unrealizedPnlUsd, 0);
    const notional = positions.reduce((s, p) => s + p.notionalUsd, 0);
    const balance = account.balance;
    const riskScore =
      balance > 0 ? Math.min(100, (Math.abs(notional) / balance) * 100) : 100;

    return {
      accountId: account.id,
      accountNumber: account.accountNumber,
      balance: round(balance, 2),
      positions,
      realizedPnlUsd: round(realized - commissions, 2),
      unrealizedPnlUsd: round(unrealized, 2),
      commissionsUsd: round(commissions, 2),
      positionsNotionalUsd: round(notional, 2),
      riskScore: round(riskScore, 2),
    };
  }

  static aggregate(
    traderId: string,
    brokerId: string,
    accounts: AccountSnapshot[],
    dayStart: Date,
    asOf: Date,
  ): TraderSnapshot {
    const totals = accounts.reduce(
      (acc, a) => {
        acc.realizedPnlUsd += a.realizedPnlUsd;
        acc.unrealizedPnlUsd += a.unrealizedPnlUsd;
        acc.commissionsUsd += a.commissionsUsd;
        acc.positionsNotionalUsd += a.positionsNotionalUsd;
        acc.totalBalance += a.balance;
        return acc;
      },
      {
        realizedPnlUsd: 0,
        unrealizedPnlUsd: 0,
        commissionsUsd: 0,
        positionsNotionalUsd: 0,
        totalBalance: 0,
      },
    );
    const aggregatedRisk =
      totals.totalBalance > 0
        ? Math.min(
            100,
            (Math.abs(totals.positionsNotionalUsd) / totals.totalBalance) * 100,
          )
        : 100;
    return {
      traderId,
      brokerId,
      asOf: asOf.toISOString(),
      dayStart: dayStart.toISOString(),
      accounts,
      totals: {
        realizedPnlUsd: round(totals.realizedPnlUsd, 2),
        unrealizedPnlUsd: round(totals.unrealizedPnlUsd, 2),
        commissionsUsd: round(totals.commissionsUsd, 2),
        positionsNotionalUsd: round(totals.positionsNotionalUsd, 2),
        riskScore: round(aggregatedRisk, 2),
      },
    };
  }
}

function round(n: number, dp: number): number {
  const f = Math.pow(10, dp);
  return Math.round(n * f) / f;
}
