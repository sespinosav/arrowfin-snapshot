/* eslint-disable no-console */
import { PrismaClient, Prisma } from '@prisma/client';
import { parse } from 'csv-parse/sync';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

const prisma = new PrismaClient();

// Dataset lives at repo root inside the container (mounted to /app/dataset)
// or alongside the project when running locally.
const DATASET_DIRS = [
  process.env.DATASET_DIR,
  join(process.cwd(), 'dataset'),
  join(process.cwd(), '..', 'dataset'),
  '/app/dataset',
].filter(Boolean) as string[];

function loadCsv<T = any>(name: string): T[] {
  const dir = DATASET_DIRS.find((d) => existsSync(join(d, name)));
  if (!dir) throw new Error(`Dataset file ${name} not found in: ${DATASET_DIRS.join(', ')}`);
  const raw = readFileSync(join(dir, name), 'utf8');
  return parse(raw, { columns: true, skip_empty_lines: true, trim: true });
}

function parseDate(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

function nullable(v: string | null | undefined): string | null {
  if (v === undefined || v === null) return null;
  const t = v.trim();
  return t === '' ? null : t;
}

async function main() {
  console.log('Seeding ArrowFin assessment dataset…');

  if (process.env.RESEED === '1') {
    // Explicit re-seed: wipe in FK-safe order.
    await prisma.fill.deleteMany();
    await prisma.account.deleteMany();
    await prisma.trader.deleteMany();
    await prisma.instrument.deleteMany();
    await prisma.broker.deleteMany();
  } else {
    const existing = await prisma.broker.count();
    if (existing > 0) {
      console.log(`  brokers already present (${existing}). Skipping seed. Set RESEED=1 to force.`);
      return;
    }
  }

  // --- Brokers
  const brokers = loadCsv('brokers.csv');
  for (const b of brokers) {
    await prisma.broker.create({
      data: {
        id: b.id,
        name: b.name,
        type: b.type as any,
        whiteLabelName: nullable(b.white_label_name),
        apiKeyHash: b.api_key_hash,
        createdAt: parseDate(b.created_at)!,
      },
    });
  }
  console.log(`  brokers: ${brokers.length}`);

  // --- Instruments
  const instruments = loadCsv('instruments.csv');
  for (const i of instruments) {
    await prisma.instrument.create({
      data: {
        symbol: i.symbol,
        description: i.description,
        exchange: i.exchange,
        pointValueUsd: new Prisma.Decimal(i.point_value_usd),
        tickSize: new Prisma.Decimal(i.tick_size),
        tickValueUsd: new Prisma.Decimal(i.tick_value_usd),
        initialMarginUsd: new Prisma.Decimal(i.initial_margin_usd),
        maintenanceMarginUsd: new Prisma.Decimal(i.maintenance_margin_usd),
      },
    });
  }
  console.log(`  instruments: ${instruments.length}`);

  // --- Traders
  const traders = loadCsv('traders.csv');
  for (const t of traders) {
    await prisma.trader.create({
      data: {
        id: t.id,
        brokerId: t.broker_id,
        firstName: t.first_name,
        lastName: t.last_name,
        email: t.email,
        phone: nullable(t.phone),
        dob: parseDate(t.dob),
        ssnLast4: nullable(t.ssn_last4),
        addressLine1: nullable(t.address_line1),
        city: nullable(t.city),
        state: nullable(t.state),
        postalCode: nullable(t.postal_code),
        taxIdHash: nullable(t.tax_id_hash),
        kycStatus: t.kyc_status,
        notes: nullable(t.notes),
        auditNotes: nullable(t.audit_notes),
        createdAt: parseDate(t.created_at)!,
      },
    });
  }
  console.log(`  traders: ${traders.length}`);

  // --- Accounts (we add brokerId from the trader)
  const traderBrokerMap = new Map<string, string>(traders.map((t: any) => [t.id, t.broker_id]));
  const accounts = loadCsv('accounts.csv');
  for (const a of accounts) {
    const brokerId = traderBrokerMap.get(a.trader_id);
    if (!brokerId) {
      console.warn(`  skipping account ${a.id}: trader ${a.trader_id} unknown`);
      continue;
    }
    // Normalise the awkward 'pro+' enum value.
    const accountType =
      a.account_type === 'pro+' ? 'pro_plus' : (a.account_type as any);
    await prisma.account.create({
      data: {
        id: a.id,
        brokerId,
        traderId: a.trader_id,
        accountNumber: a.account_number,
        accountType,
        balance: new Prisma.Decimal(a.balance),
        buyingPower: new Prisma.Decimal(a.buying_power),
        maxPositionSize: Number(a.max_position_size),
        status: a.status as any,
        createdAt: parseDate(a.created_at)!,
      },
    });
  }
  console.log(`  accounts: ${accounts.length}`);

  // --- Fills (denormalise brokerId from owning account)
  const accountBrokerMap = new Map<string, string>(
    (await prisma.account.findMany({ select: { id: true, brokerId: true } })).map((a) => [
      a.id,
      a.brokerId,
    ]),
  );
  const fills = loadCsv('fills.csv');
  let inserted = 0;
  for (const f of fills) {
    const brokerId = accountBrokerMap.get(f.account_id);
    if (!brokerId) continue;
    await prisma.fill.create({
      data: {
        id: f.id,
        brokerId,
        accountId: f.account_id,
        instrumentSymbol: f.instrument_symbol,
        side: f.side as any,
        quantity: Number(f.quantity),
        price: new Prisma.Decimal(f.price),
        filledAt: parseDate(f.filled_at)!,
        orderId: f.order_id,
        liquidity: f.liquidity as any,
        commissionUsd: new Prisma.Decimal(f.commission_usd),
      },
    });
    inserted++;
  }
  console.log(`  fills: ${inserted}`);

  console.log('Seed complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
