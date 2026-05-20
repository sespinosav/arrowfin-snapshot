import { Injectable } from '@nestjs/common';
import { MarketDataPort } from '../../application/ports/repositories';

/**
 * Mocked market data. We don't have a real price feed in the assessment, so we
 * simply remember the last observed price per instrument. Every new fill —
 * historical or freshly POSTed — updates the cache. Snapshot reads pull from
 * here.
 */
@Injectable()
export class MarketDataService implements MarketDataPort {
  private prices = new Map<string, number>();

  getPrice(symbol: string): number | undefined {
    return this.prices.get(symbol);
  }

  observe(symbol: string, price: number): void {
    this.prices.set(symbol, price);
  }
}
