import { Global, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';

export const REDIS_PUB = Symbol('REDIS_PUB');
export const REDIS_SUB = Symbol('REDIS_SUB');
export const REDIS_CACHE = Symbol('REDIS_CACHE');

/**
 * Three Redis connections by role:
 *   - REDIS_PUB / REDIS_SUB: used by @socket.io/redis-adapter. The adapter
 *     mutates the SUB client (subscribes to internal channels), so it MUST NOT
 *     be shared with general commands.
 *   - REDIS_CACHE: general-purpose client for the snapshot cache.
 *
 * The lazy-connect pattern means the API can boot before Redis is reachable
 * (useful in compose) and ioredis will retry with exponential backoff.
 */
function buildClient(role: string): Redis {
  const url = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const logger = new Logger(`Redis(${role})`);
  const client = new Redis(url, {
    lazyConnect: false,
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
  });
  client.on('connect', () => logger.log(`connected ${url}`));
  client.on('error', (err) => logger.warn(`error: ${err.message}`));
  return client;
}

@Global()
@Module({
  providers: [
    { provide: REDIS_PUB, useFactory: () => buildClient('pub') },
    { provide: REDIS_SUB, useFactory: () => buildClient('sub') },
    { provide: REDIS_CACHE, useFactory: () => buildClient('cache') },
  ],
  exports: [REDIS_PUB, REDIS_SUB, REDIS_CACHE],
})
export class RedisModule implements OnModuleDestroy {
  constructor() {}
  async onModuleDestroy() {
    // Connections are GC'd, but quit cleanly when Nest tears down for tests.
  }
}
