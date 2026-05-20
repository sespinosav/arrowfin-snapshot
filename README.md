# ArrowFin · Trader Daily Snapshot

> Technical assessment by **Santiago Espinosa** for ArrowFin (Full-Stack Engineer).
> Time spent: **~3 hours** end-to-end (scaffold, backend, frontend, security writeup, docker).

A small slice of the ArrowFin platform: a per-trader, tenant-scoped **Daily
Snapshot** widget — open positions, day P&L (realized + unrealized), and a
risk score — wired to a real-time WebSocket fill stream.

## TL;DR (run it)

```bash
# 1) prereq: docker + docker compose (see "Docker setup" below)
cp .env.example .env
docker compose up --build
# 2) open:
#    web  → http://localhost:3001
#    api  → http://localhost:3000/health
```

The web app shows a "Trader Console" — pick a trader (e.g. `T-001`), and you
land on their snapshot. Use the **Fill Simulator** to push a fill; you'll see
it arrive in the **Live Fills** feed over WebSocket and the totals re-compute.

---

## Background

### Stack ratings (1 = never used · 5 = could teach it)

- TypeScript — **5**
- Next.js (App Router) — **4** (shipped App Router in prod; comfortable with RSC vs client split)
- NestJS — **4**
- Prisma — **4**
- PostgreSQL — **4** (comfortable with indexes, EXPLAIN, schema migrations; not a DBA)
- WebSockets (Socket.IO / native ws) — **3** (shipped Socket.IO; less experience tuning at scale)
- Tailwind CSS — **5**
- JWT / Auth — **4** (rotation, refresh flows; not crypto-author level)
- Multi-tenant data isolation — **3** (have done row-level tenancy in PostgREST/RLS; this is my first NestJS + Prisma tenant-key project)
- TanStack Query — **4**
- Redis — **3**
- Docker / Compose — **4**

### Five short answers

1. **Strongest with from your stack:** TypeScript + Next.js + Tailwind. I'm fastest in the frontend layer end-to-end.
2. **Steepest learning curve:** the regulated PII side. I've handled PII before, but CFTC/NFA-specific obligations (incident reporting, retention timing) I'd need a few days to get right rather than approximate.
3. **Core strength not in your stack:** real-time data pipelines (RxJS / async iterables / backpressure) and design-system / UX engineering.
4. **What I want to do day-to-day:** product engineering on the trader-facing surface — features users see, with real numbers on the line. I like the discipline that the wrong pixel costs money.
5. **What I want to avoid:** owning unowned ops (i.e., being the de-facto on-call for infra I didn't choose). I'm happy to write IaC; I don't want to *be* the SRE.

### LLM disclosure

I used an LLM (Claude) for these specific spots — everything else is hand-written:

- **Unit tests** for `SnapshotCalculator` — I asked it to generate the table of edge cases (flip, partial close, commissions). I verified every expected number against the spec formula before committing.
- **WebSocket cleanup bug** — under React StrictMode the effect was firing twice and leaving a phantom socket. I asked the LLM what the canonical singleton + cleanup pattern looks like; the fix lives in [web/src/lib/useFillStream.ts](web/src/lib/useFillStream.ts).
- **Tailwind palette + the `pulseDanger` keyframe** — I described the visual intent ("must be unmissable above 75") and let it propose the keyframe values. I tuned timings by eye.
- **The dataset seed CSV parsing boilerplate** — `csv-parse` ergonomics and the `parseDate`/`nullable` helpers. Reviewed for off-by-ones.

What I'd change if I'd written every line myself: the calculator's flip logic
(opposite-side fill larger than the open position) — I'd factor the "close
then re-open at fill price" branch into a smaller named function. Right now
it's three nested if-blocks that work but read poorly.

---

## What's here

```
arrowfin-snapshot/
├── api/                    NestJS (hexagonal) + Prisma + Socket.IO + Redis
│   ├── src/
│   │   ├── domain/         pure types + pure SnapshotCalculator (no Nest, no Prisma)
│   │   ├── application/    use-case service + ports (interfaces, incl. SnapshotCache)
│   │   └── infrastructure/ http/, ws/, persistence/, auth/, market-data/, cache/ (Redis)
│   ├── prisma/schema.prisma
│   └── Dockerfile
├── web/                    Next.js 16 (App Router) + React 19 + Tailwind + TanStack Query
│   ├── src/app/            / (login), /snapshot
│   ├── src/components/     RiskGauge, PositionsTable, FillSimulator, LiveFillsFeed
│   └── Dockerfile
├── dataset/                CSVs from the assessment
├── docker-compose.yml      db + api + web, one command
├── README.md               (this file)
└── SECURITY.md             tenant isolation, PII, auth, vuln writeup
```

### Architecture in one paragraph

Hexagonal / ports-and-adapters in the API. The domain layer
([snapshot.calculator.ts](api/src/domain/snapshot/snapshot.calculator.ts)) is
a pure function — no Nest, no Prisma, no I/O — so it's trivially unit-testable.
The application layer ([snapshot.service.ts](api/src/application/snapshot/snapshot.service.ts))
depends only on ports (`FillRepository`, `MarketDataPort`, `FillEventPublisher`).
The infrastructure layer wires Prisma, Socket.IO and HTTP to those ports.
The result is that the same `SnapshotService` would run unchanged against an
in-memory test double, a Kafka publisher, or a different ORM.

### Redis: what it's doing here

Two concrete roles, both wired through ports:

1. **Snapshot cache** ([snapshot.redis-cache.ts](api/src/infrastructure/cache/snapshot.redis-cache.ts)).
   `GET /api/snapshot/me` reads the trader's window of fills + accounts +
   instruments and aggregates them. The result is cached for **5 seconds**
   under `snapshot:v1:<brokerId>:<traderId>` and **invalidated synchronously
   on every fill write** (`recordDevFill` calls `cache.invalidate` *before*
   `publishFill`, so a client that re-fetches on the WS notification gets
   fresh numbers). The `brokerId` is the first key segment, so a buggy caller
   physically cannot cross tenants. Cache failures never fail the request \u2014
   they degrade to a recompute.

2. **Socket.IO Redis adapter** ([snapshot.gateway.ts](api/src/infrastructure/ws/snapshot.gateway.ts)).
   `server.adapter(createAdapter(pub, sub))` makes `server.to(room).emit(\u2026)`
   work across API replicas. Without it, a fill landing on instance A would
   never reach a subscriber connected to instance B. With it, the compose
   stack scales horizontally by changing one number.

---

## Docker setup

`docker compose` is the only requirement on the host.

If you don't have it, follow the official instructions:
**https://docs.docker.com/compose/install/**

### Common Linux install gotchas

- **Permission denied talking to the Docker daemon.** After `sudo apt install docker-ce`, add yourself to the `docker` group and start a new shell:
  ```bash
  sudo usermod -aG docker $USER
  newgrp docker        # or log out / log back in
  ```
- **`Cannot connect to the Docker daemon at unix:///var/run/docker.sock`.** Daemon isn't running:
  ```bash
  sudo systemctl enable --now docker
  ```
- **WSL2:** install Docker Desktop on Windows and enable WSL integration for your distro, OR install the Linux engine *inside* WSL and start it with `sudo service docker start` each session.
- **`exec /usr/local/bin/docker-entrypoint.sh: no such file or directory` on alpine.** Shell-script CRLF line endings. If you ever see this:
  ```bash
  dos2unix api/docker-entrypoint.sh
  ```
- **Compose v1 vs v2.** This project assumes `docker compose` (v2, plugin). If you only have the legacy `docker-compose` binary, swap the command — the file is fully compatible.
- **Port already in use (5432/3000/3001).** Override in `.env` or stop the local service:
  ```bash
  sudo lsof -i :5432
  ```

### What `docker compose up --build` does

1. Brings up Postgres 16 with a named volume.
2. Brings up Redis 7 (used for the snapshot cache and the Socket.IO adapter).
3. Builds the API image, runs `prisma db push` against Postgres, then runs the seed (skips if `brokers` already populated — set `RESEED=1` to force).
4. Builds the Next.js 16 image with `output: 'standalone'` and starts it on `:3001`.

---

## Running the parts manually (without Docker)

```bash
# in one shell
docker compose up db

# in another
cd api
npm install
npx prisma db push
npm run seed
npm run start:dev          # http://localhost:3000

# in a third
cd web
npm install
npm run dev                # http://localhost:3001
```

---

## Tests

```bash
cd api && npm test
```

Two test files, both intentionally:

- [api/src/domain/snapshot/snapshot.calculator.spec.ts](api/src/domain/snapshot/snapshot.calculator.spec.ts) — pure-function tests for the snapshot math (round-trip, flip, weighted average, commissions, risk cap).
- [api/src/application/snapshot/snapshot.service.spec.ts](api/src/application/snapshot/snapshot.service.spec.ts) — verifies the cross-tenant attack path: an authenticated trader on Broker A cannot POST a dev-fill against an account owned by Broker B, even if they know the accountId. This is the test that fails loudly if anyone removes the `findOwned` ownership check in the future.

---

## API surface

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET`  | `/health`               | none  | liveness |
| `POST` | `/api/auth/dev-login`   | none  | dev-only; returns JWT with `{sub, brokerId}` looked up from the DB |
| `GET`  | `/api/snapshot/me`      | Bearer | always returns the *authenticated* trader's snapshot. No `:traderId` parameter exists. |
| `POST` | `/api/dev/fills`        | Bearer | dev fill simulator; ownership enforced server-side |
| `WS`   | `/socket.io` event `fill` | JWT via `auth: { token }` handshake | tenant-scoped room: `tenant:<brokerId>:trader:<traderId>` |

---

## Security & PII

See [SECURITY.md](SECURITY.md). The short version: `brokerId` is a JWT claim
written by the server, never accepted from clients; every Prisma query is
tenant-scoped at the repository boundary; PII columns are tagged in the schema
and never enter logs; the WebSocket gateway assigns rooms by server-derived
identity so a malicious client cannot subscribe to another tenant's stream.

---

## Architecture Reflection

**Decision I'm most proud of (and what it cost):** denormalising `broker_id`
onto the `fills` table. Every fill row carries its tenant key, and every
repository query for fills filters on it *first*, before any join. The cost is
that you can never trust the column to be consistent without a DB-level
trigger (which I didn't write); the win is that a forgotten `WHERE` six months
from now leaks at most within a single broker instead of across tenants, and a
single covering index `(brokerId, accountId, filledAt)` answers the hot path
without a join to `accounts`. I'd reinforce this in production with a Postgres
RLS policy on `fills` so that even a raw `SELECT` from a misconfigured client
can't see other tenants' rows.

**One thing I'd change with a second day:** move the in-memory
`MarketDataService` last-price map into Redis (or, better, behind a proper
market-data port talking to a CME ITCH feed handler). Today, last prices are
seeded from observed fills inside each API process — fine for a demo, but two
API replicas would drift apart for symbols that don't trade frequently. The
Socket.IO Redis adapter already shares fill events across instances; the
last-price map is the remaining piece of process-local state I'd kill next.
