import { TraderSnapshot } from '../../domain/snapshot/snapshot.model';

/**
 * Tenant-scoped snapshot cache port.
 *
 * Keys MUST always include `brokerId` as the first segment so a bug in the
 * caller cannot accidentally serve a snapshot from another tenant. The Redis
 * implementation enforces this by building the key itself.
 */
export interface SnapshotCache {
  get(brokerId: string, traderId: string): Promise<TraderSnapshot | null>;
  set(brokerId: string, traderId: string, value: TraderSnapshot, ttlSeconds: number): Promise<void>;
  invalidate(brokerId: string, traderId: string): Promise<void>;
}
