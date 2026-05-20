import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

import { PrismaService } from './infrastructure/persistence/prisma.service';
import { HealthController } from './infrastructure/http/health.controller';
import { AuthController } from './infrastructure/auth/auth.controller';
import { JwtAuthGuard } from './infrastructure/auth/jwt-auth.guard';
import { SnapshotController } from './infrastructure/http/snapshot.controller';
import { DevFillsController } from './infrastructure/http/dev-fills.controller';
import { SnapshotGateway } from './infrastructure/ws/snapshot.gateway';
import { MarketDataService } from './infrastructure/market-data/market-data.service';
import { RedisModule } from './infrastructure/cache/redis.module';
import { SnapshotRedisCache } from './infrastructure/cache/snapshot.redis-cache';

import { FillPrismaRepository } from './infrastructure/persistence/fill.prisma.repository';
import { AccountPrismaRepository } from './infrastructure/persistence/account.prisma.repository';
import { InstrumentPrismaRepository } from './infrastructure/persistence/instrument.prisma.repository';
import { SnapshotService } from './application/snapshot/snapshot.service';
import {
  FILL_REPOSITORY,
  ACCOUNT_REPOSITORY,
  INSTRUMENT_REPOSITORY,
  MARKET_DATA_PORT,
  FILL_EVENT_PUBLISHER,
  SNAPSHOT_CACHE,
} from './application/ports/tokens';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET ?? 'dev-only-do-not-use',
      signOptions: { expiresIn: process.env.JWT_EXPIRES_IN ?? '8h' },
    }),
    RedisModule,
  ],
  controllers: [
    HealthController,
    AuthController,
    SnapshotController,
    DevFillsController,
  ],
  providers: [
    PrismaService,
    JwtAuthGuard,
    SnapshotGateway,
    MarketDataService,
    SnapshotService,
    SnapshotRedisCache,

    { provide: FILL_REPOSITORY, useClass: FillPrismaRepository },
    { provide: ACCOUNT_REPOSITORY, useClass: AccountPrismaRepository },
    { provide: INSTRUMENT_REPOSITORY, useClass: InstrumentPrismaRepository },
    { provide: MARKET_DATA_PORT, useExisting: MarketDataService },
    { provide: FILL_EVENT_PUBLISHER, useExisting: SnapshotGateway },
    { provide: SNAPSHOT_CACHE, useExisting: SnapshotRedisCache },
  ],
})
export class AppModule {}
