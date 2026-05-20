# Dataset

Small dataset for the assessment. Some of the fields are messy on purpose.

## Files

| File | Description |
|------|-------------|
| `brokers.csv` | 3 tenants (brokers). One is retail, two are prop firms. |
| `traders.csv` | 10 traders with PII fields. Tenant-scoped by `broker_id`. |
| `accounts.csv` | Trading accounts (1-2 per trader). Has account balance. |
| `instruments.csv` | 5 futures contracts with tick values and point values. |
| `fills.csv` | ~180 fills across one trading day (2026-05-13). |
| `simulate-fills.md` | How to simulate new fills coming in over WebSocket. |

## Notes on the Dataset

A few things worth noticing before you start:

- **PII shows up in multiple fields**, not just the obvious ones. Read every column.
- **Two traders share an email address but are on different brokers.** Tenant isolation has to keep them separate.
- **The `notes` and `audit_notes` columns aren't clean.** Real production data is messy. Take the data as-is and think about what you'd log, mask, or never expose.

You don't need to clean the data. You need to understand it and make defensible choices about it.

## Schema Hints

The CSVs are flat and untyped. You decide:

- How you model these in Prisma
- Which fields are required vs nullable
- Which fields need indexes
- Which fields should never leave your backend

We have not given you foreign key constraints in the CSVs. They are: `traders.broker_id → brokers.id`, `accounts.trader_id → traders.id`, `fills.account_id → accounts.id`, `fills.instrument_symbol → instruments.symbol`.

## Loading the Data

Up to you. Common options:
- Write a NestJS seed script that reads the CSVs and inserts via Prisma
- Use `psql \copy` directly into raw tables, then run a Prisma migration on top
- Convert to JSON and pull in via a fixture loader

We don't grade the loader. Just get the data into Postgres so your endpoint can return real numbers.
