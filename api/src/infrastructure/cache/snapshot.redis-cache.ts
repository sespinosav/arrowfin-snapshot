import { Inject, Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { SnapshotCache } from '../../application/ports/cache';
import { TraderSnapshot } from '../../domain/snapshot/snapshot.model';
import { REDIS_CACHE } from './redis.module';

/**
 * Redis-backed implementation of the snapshot cache port.
 *
 * Key format: `snapshot:v1:<brokerId>:<traderId>`
 *   - `v1` lets us roll the schema without flushing the DB.
 *   - `<brokerId>` is the FIRST scoping segment so cross-tenant collisions are
 *     impossible by construction.
 *
 * Cache failures NEVER fail the request — we log and fall through to a fresh
 * compute. The endpoint must stay available if Redis is down.
 */
@Injectable()
export class SnapshotRedisCache implements SnapshotCache {
  private readonly logger = new Logger(SnapshotRedisCache.name);

  constructor(@Inject(REDIS_CACHE) private readonly redis: Redis) {}

  private key(brokerId: string, traderId: string) {
    return `snapshot:v1:${brokerId}:${traderId}`;
  }

  async get(brokerId: string, traderId: string): Promise<TraderSnapshot | null> {
    try {
      const raw = await this.redis.get(this.key(brokerId, traderId));
      if (!raw) return null;
      return reviveSnapshot(JSON.parse(raw));
    } catch (e) {
      this.logger.warn(`cache get failed: ${(e as Error).message}`);
      return null;
    }
  }

  async set(
    brokerId: string,
    traderId: string,
    value: TraderSnapshot,
    ttlSeconds: number,
  ): Promise<void> {
    try {
      await this.redis.set(
        this.key(brokerId, traderId),
        JSON.stringify(value),
        'EX',
        ttlSeconds,
      );
    } catch (e) {
      this.logger.warn(`cache set failed: ${(e as Error).message}`);
    }
  }

  async invalidate(brokerId: string, traderId: string): Promise<void> {
    try {
      await this.redis.del(this.key(brokerId, traderId));
    } catch (e) {
      this.logger.warn(`cache invalidate failed: ${(e as Error).message}`);
    }
  }
}

/** Restore Date instances stripped by JSON.stringify. */
function reviveSnapshot(parsed: any): TraderSnapshot {
  return {
    ...parsed,
    asOf: new Date(parsed.asOf),
    dayStart: new Date(parsed.dayStart),
  };
}
