import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.service';
import { FillRepository } from '../../application/ports/repositories';
import { FillDomain } from '../../domain/snapshot/snapshot.model';

@Injectable()
export class FillPrismaRepository implements FillRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listForTraderInWindow(
    brokerId: string,
    traderId: string,
    from: Date,
    to: Date,
  ): Promise<FillDomain[]> {
    // Tenant scoping — brokerId is the first WHERE clause. The fills.brokerId
    // column is denormalised precisely so we never depend on a join to enforce
    // it. See SECURITY.md §2.
    const rows = await this.prisma.fill.findMany({
      where: {
        brokerId,
        account: { traderId, brokerId },
        filledAt: { gte: from, lt: to },
      },
      orderBy: { filledAt: 'asc' },
    });
    return rows.map(toDomain);
  }

  async create(
    input: Omit<FillDomain, 'id'> & { orderId: string; liquidity: 'M' | 'T' },
  ): Promise<FillDomain> {
    const id = `F-DEV-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const row = await this.prisma.fill.create({
      data: {
        id,
        brokerId: input.brokerId,
        accountId: input.accountId,
        instrumentSymbol: input.instrumentSymbol,
        side: input.side,
        quantity: input.quantity,
        price: new Prisma.Decimal(input.price),
        filledAt: input.filledAt,
        orderId: input.orderId,
        liquidity: input.liquidity,
        commissionUsd: new Prisma.Decimal(input.commissionUsd),
      },
    });
    return toDomain(row);
  }
}

function toDomain(r: any): FillDomain {
  return {
    id: r.id,
    brokerId: r.brokerId,
    accountId: r.accountId,
    instrumentSymbol: r.instrumentSymbol,
    side: r.side,
    quantity: r.quantity,
    price: Number(r.price),
    filledAt: r.filledAt,
    commissionUsd: Number(r.commissionUsd),
  };
}
