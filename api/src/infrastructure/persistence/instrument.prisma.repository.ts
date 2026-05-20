import { Injectable } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { InstrumentRepository } from '../../application/ports/repositories';
import { InstrumentDomain } from '../../domain/snapshot/snapshot.model';

@Injectable()
export class InstrumentPrismaRepository implements InstrumentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async listAll(): Promise<InstrumentDomain[]> {
    const rows = await this.prisma.instrument.findMany();
    return rows.map((r) => ({
      symbol: r.symbol,
      pointValueUsd: Number(r.pointValueUsd),
      tickSize: Number(r.tickSize),
    }));
  }
}
