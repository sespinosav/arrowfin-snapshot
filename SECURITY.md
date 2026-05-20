# SECURITY.md

Threat-modelled, not checklist. Every claim below points at a real line of code.

---

## 1. Auth model

**REST.** Client calls `POST /api/auth/dev-login` with a `traderId`. The server
looks up the trader, mints a JWT with `{ sub: traderId, brokerId }` — **the
`brokerId` claim is read from the DB row, not from the request body** — and
returns it. The frontend stores the token in `localStorage` and sends it as
`Authorization: Bearer <jwt>` on every API call. The
[`JwtAuthGuard`](api/src/infrastructure/auth/jwt-auth.guard.ts) verifies the
signature and expiry and attaches `{ traderId, brokerId }` to the request as a
`TraderPrincipal`. Controllers read identity *only* from that principal via
the [`@CurrentTrader()`](api/src/infrastructure/auth/current-trader.decorator.ts)
decorator. There is no endpoint anywhere that takes a `:traderId` path param —
this is intentional (see §4).

> In production, `dev-login` is replaced by SSO/OIDC (Auth0 / Okta / Cognito);
> the JWT structure and the server-side `brokerId` lookup do not change.
> `localStorage` becomes an httpOnly, `Secure`, `SameSite=Strict` cookie so XSS
> can't read the token.

**WebSocket.** Socket.IO clients connect with `auth: { token }` in the
handshake. The [`SnapshotGateway.handleConnection`](api/src/infrastructure/ws/snapshot.gateway.ts)
verifies the same JWT with the same `JwtService`, derives `(brokerId,
traderId)` from the verified payload, and **joins the socket to a single
server-named room: `tenant:<brokerId>:trader:<traderId>`**. Clients never name
the room they join — there is no `client.emit('subscribe', { room })` handler
anywhere. A trader on broker B who somehow obtains a colleague's `traderId`
still cannot land in their room because the prefix encodes a different
`brokerId`. If JWT verification throws, we emit a single `auth_error` event
and `client.disconnect(true)` — no protocol echo, no retry hint.

**What stops a logged-in trader from subscribing to another tenant's stream:**
they have no API to ask. The room name is computed from the verified JWT, and
the publisher (`SnapshotGateway.publishFill`) only emits with `.to(roomKey(...))`
— never `.broadcast`, never namespace-wide. To leak across tenants, an attacker
would have to forge a JWT, which requires the `JWT_SECRET`.

**Note on the Socket.IO Redis adapter.** The gateway uses
[`@socket.io/redis-adapter`](api/src/infrastructure/ws/snapshot.gateway.ts) so
`server.to(room).emit(…)` fans out across API replicas through Redis pub/sub.
The adapter publishes by *room name* — it does not bypass auth or membership.
Each replica still verifies the JWT on connection and joins the socket to the
server-named tenant room. A foreign replica cannot leak to a trader because
delivery is gated by local room membership, and a malicious actor with Redis
access would have to inject a packet on `socket.io#/<room>` *and* be on the
same Redis instance — in prod we'd put Redis on a private subnet with
`requirepass` + TLS.

---

## 2. Tenant isolation

**Where it's enforced.** At the *repository* boundary. Every method that takes
a tenant key takes it as a parameter (not a global request context), and
every Prisma query includes `brokerId` in the `where` clause. See:

- [`FillPrismaRepository.listForTraderInWindow`](api/src/infrastructure/persistence/fill.prisma.repository.ts): `where: { brokerId, account: { traderId, brokerId }, … }` — note `brokerId` is asserted **on both `fills` and `accounts`**, not just one.
- [`AccountPrismaRepository.findOwned`](api/src/infrastructure/persistence/account.prisma.repository.ts): `findFirst({ where: { id, brokerId, traderId } })` — the only way to get an `Account` by id requires *both* tenant and trader ownership; this is what blocks the dev-fill IDOR.
- [`SnapshotRedisCache`](api/src/infrastructure/cache/snapshot.redis-cache.ts): the cache key is `snapshot:v1:<brokerId>:<traderId>` and is built *inside* the adapter from the parameters — callers cannot pass a pre-built key. A caller bug that passed the wrong `brokerId` could only return cache entries for *that* broker, never cross over.

**Schema-level defence-in-depth.** The `fills` table carries `broker_id` as a
denormalised column — not derived through `account → broker` at query time.
This means:
- A forgotten join `(WHERE broker_id = ?)` six months from now leaks data
  *within* a single broker instead of *across* brokers — much smaller blast
  radius.
- The composite index `(broker_id, account_id, filled_at)` makes the
  tenant-scoped time window the cheapest query the planner can build. The
  index appears on line 119 of [api/prisma/schema.prisma](api/prisma/schema.prisma)
  and matches the hot path verbatim.

**What catches a missing `WHERE broker_id = ?` six months from now:**

1. **CI test** — [`snapshot.service.spec.ts`](api/src/application/snapshot/snapshot.service.spec.ts)
   asserts that `recordDevFill('BRK-A', …, accountId-belongs-to-BRK-B)` throws
   `ForbiddenException` and does **not** call `fills.create`. If anyone
   loosens `findOwned`, that test fails.
2. **Code review** — repository interfaces in `application/ports/` all take
   `brokerId` as the first positional argument. A reviewer sees a new repo
   method without it and pushes back.
3. **What I'd add in prod (didn't):** PostgreSQL Row-Level Security policies
   on `traders`, `accounts`, `fills`. The connection sets `SET LOCAL
   app.current_broker = '…'` per request and the RLS policy filters at the
   storage engine. Then *even raw SQL* can't leak across tenants.

---

## 3. PII handling

**What I classified as PII in this dataset:** `first_name`, `last_name`,
`email`, `phone`, `dob`, `ssn_last4`, `address_line1`, `city`, `state`,
`postal_code`, `tax_id_hash`, and — importantly — `notes` and `audit_notes`,
because both columns in the sample data contain unstructured leaked PII
("Called Sarah at 555-0142…", "backup email …", "Withdrawal of $12500
processed 2026-02-15"). Those two columns are marked `/// PII` and `/// Internal only — never expose to API` in [the Prisma schema](api/prisma/schema.prisma) so a future engineer running `git grep "/// PII"` sees them immediately.

**What leaves the backend:** the snapshot endpoint returns *only* IDs, account
numbers, balances, instrument symbols, and numbers. No name, no email, no
address. The dev-login response returns a deliberately truncated display name
(`"Sarah C."`, not `"Sarah Chen"`, and never email) so the UI has something to
show without us shipping a full PII record over the wire. Grep the codebase
for `firstName` / `lastName` / `email` — outside the seed script and the
single line in `auth.controller.ts` that builds the display name, you'll find
nothing.

**What I logged vs. redacted.** The application logger only ever emits IDs
and event names. Examples from the codebase:

- `dev-login traderId=T-001 brokerId=BRK-ARWP` — no name, no email.
- `dev-fill brokerId=… traderId=… acct=… sym=…` — no price detail in the log line.
- `ws connect sid=… traderId=… brokerId=…` — connection telemetry only.
- The `notes` / `audit_notes` columns are **never read** by any service code.
  They exist in the schema for migration compatibility but a future
  `select: { notes: true }` would need to be added deliberately.

**DB vs. WebSocket.** A fill that flows over WebSocket today contains only
trade primitives: `{ id, accountId, instrumentSymbol, side, quantity, price,
filledAt }`. None of those are PII. If the requirement ever became "push the
trader's name on every fill for display", I would *not* put the name in the
WebSocket payload — I'd keep the WS schema PII-free and let the client
resolve trader identity from a separate, cached `/me` endpoint. WebSocket
frames are easier to leak (browser devtools, transparent proxies, third-party
analytics extensions) than a single JSON REST call.

If `ssn_last4` were ever surfaced (for, say, a withdrawal verification flow),
it would live in a separate microservice with its own DB user, KMS-encrypted
column, and audit log on every read.

---

## 4. One vulnerability I didn't introduce — IDOR

**Class:** Insecure Direct Object Reference.

**Where the prevention lives:**
[api/src/infrastructure/http/snapshot.controller.ts](api/src/infrastructure/http/snapshot.controller.ts)

```ts
@Get('me')
getMine(@CurrentTrader() me: TraderPrincipal) {
  return this.snapshot.getTraderSnapshot(me.brokerId, me.traderId);
}
```

The snapshot endpoint is `GET /api/snapshot/me` — there is **no `:traderId`
parameter** anywhere in the surface. A client cannot ask for "the snapshot of
trader T-009" because the API has no syntax for that question. The
authenticated trader's id comes from the verified JWT via `@CurrentTrader()`.

The classical IDOR mistake would have been:
```ts
@Get(':traderId')
get(@Param('traderId') id: string) { return this.snapshot.getTraderSnapshot(???, id); }
```
…where someone forgets to assert `id === req.user.traderId`. By removing the
parameter entirely I removed the chance to forget the check.

The same pattern repeats on `POST /api/dev/fills`: the body names an
`accountId`, and the service immediately calls
`accounts.findOwned(brokerId, traderId, accountId)` — which returns `null`
unless *both* the tenant and the trader match. We return a uniform
`403 Forbidden` rather than `404` so attackers can't distinguish "account
doesn't exist" from "exists but belongs to someone else" — closing an
enumeration channel.

---

## 5. What I'd do in production but didn't

Specific, in priority order:

- **Per-trader rate limits on REST + WebSocket.** `@nestjs/throttler` with a
  Redis store keyed by `brokerId:traderId` (Redis is already running in this
  stack), plus a Socket.IO middleware that drops connections exceeding N
  reconnects/min. Today a misbehaving client (or a credential-stuffing attempt
  against `dev-login`) is unmetered.
- **Structured audit log to an append-only sink.** Every authenticated request
  + every WS room join + every dev-fill insertion writes a row to an
  immutable audit table (or, better, an external service like AWS QLDB).
  Includes `(actor traderId, actor brokerId, action, target, timestamp,
  request id)`. Today we log to stdout — fine for the assessment, but stdout
  is not an audit log.
- **KMS-encrypted PII columns at rest** (`pgcrypto` + KMS-managed DEK, or
  AWS RDS with a KMS-encrypted instance and column-level encryption for
  `ssn_last4` and `tax_id_hash`). Today these are plaintext in Postgres.
- **Replace `localStorage` token with an httpOnly cookie.** XSS today reads the
  token. With httpOnly + `Secure` + `SameSite=Strict` + a CSRF token, the same
  XSS gets you nothing.
- **Row-Level Security on `traders`, `accounts`, `fills`.** As discussed in
  §2: the connection sets `SET LOCAL app.current_broker = $1` and Postgres
  enforces tenancy below the ORM. Defence in depth.
- **Structured PII redaction in logs.** A logger middleware that strips known
  PII keys (`firstName`, `lastName`, `email`, `phone`, `ssnLast4`, …) from
  any object emitted at any log level. Today I rely on convention; a redaction
  layer makes it enforceable.
- **JWT rotation + refresh tokens** with a server-side revocation list in
  Redis. Today a stolen JWT is valid for its full `JWT_EXPIRES_IN`.
- **Helmet CSP tightening.** Currently `helmet()` defaults. In prod I'd lock
  `connect-src` to the API origin only — that stops an XSS payload from
  exfiltrating to `attacker.com`.
- **Secrets out of `.env`** and into AWS Secrets Manager / Vault, with
  rotation on `JWT_SECRET`.
