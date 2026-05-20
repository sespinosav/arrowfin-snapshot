import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { AccountRepository } from '../../application/ports/repositories';
import { AccountDomain } from '../../domain/snapshot/snapshot.model';

@Injectable()
export class AccountPrismaRepository implements AccountRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listForTrader(brokerId: string, traderId: string): Promise<AccountDomain[]> {
    const rows = await this.prisma.account.findMany({
      where: { brokerId, traderId, status: 'active' },
    });
    return rows.map(toDomain);
  }

  async findOwned(
    brokerId: string,
    traderId: string,
    accountId: string,
  ): Promise<AccountDomain | null> {
    const row = await this.prisma.account.findFirst({
      where: { id: accountId, brokerId, traderId },
    });
    return row ? toDomain(row) : null;
  }
}

function toDomain(r: any): AccountDomain {
  return {
    id: r.id,
    brokerId: r.brokerId,
    traderId: r.traderId,
    accountNumber: r.accountNumber,
    accountType: r.accountType,
    balance: Number(r.balance),
    status: r.status,
  };
}
