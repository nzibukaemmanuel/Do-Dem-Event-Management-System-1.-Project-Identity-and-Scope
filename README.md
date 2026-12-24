# Do-Dem — Event Management & Ticket Booking

Angular 22 frontend, Spring Boot (Java 21) backend, PostgreSQL, Redis.
Roles: **Admin, Organizer, Attendee, Staff**.

## Quick start (Docker)

```bash
cp .env.example .env          # set JWT_SECRET (>= 32 chars)
SEED_DEMO_DATA=true docker compose up --build
```

- App: http://localhost  (nginx → Angular, proxies `/api` to the backend)
- Postgres is published on **5433**, backend listens on **8090** inside the compose network.
- `SEED_DEMO_DATA=true` loads demo users/events on an empty database only.

## Local development

```bash
docker compose up -d postgres redis
cd dodem-backend && ./mvnw spring-boot:run "-Dspring-boot.run.arguments=--dodem.seed.enabled=true"   # API :8090
cd dodem-frontend && npm ci && npx ng serve                                                           # UI  :4200 (proxy → :8090)
```

Swagger UI: http://localhost:8090/swagger-ui.html (enabled by default for local runs; **off** in `docker-compose.yml` unless `SWAGGER_ENABLED=true`).

### Demo logins (only when seeding is enabled)

| Role | Email | Password |
|---|---|---|
| Admin | admin@dodem.test | Admin@1234 |
| Organizer | organizer@dodem.test | Organizer@1234 |
| Staff | staff@dodem.test | Staff@1234 |
| Attendee | attendee@dodem.test | Attendee@1234 |

Do not enable seeding in production.

## Tests

```bash
cd dodem-backend && ./mvnw test                      # unit tests + Testcontainers integration tests (needs Docker)
cd dodem-frontend && npx ng test --watch=false && npx ng build
# end to end: start the stack with the relaxed rate limits the suite needs, then run Playwright
docker compose -f docker-compose.yml -f docker-compose.e2e.yml up -d --build
cd e2e && npm ci && BASE_URL=http://localhost npx playwright test
```

- `BookingFlowIT`: no overselling under concurrent bookings, server-side price recalculation, tickets only after a verified payment,
  idempotent verification, failed-payment retry, webhook signatures, reservation expiry, single check-in under concurrent scans,
  staff assignment, frozen exchange rates, refusal of unpriced currencies.
- Unit tests cover rate limiting, CORS parsing, audit logging, error mapping, image validation, file stores, currency maths and the
  three payment adapters (against a local mock gateway). `S3FileStoreIT` runs against an S3-compatible container.
- Playwright covers auth, booking, the organizer flow, gallery, invoices, inbox, feedback, admin users, camera and staff check-in
  (fake camera + generated QR video), live notifications, multi-currency, security headers, time-zone display, the skip link and
  axe WCAG 2.x A/AA scans of 20+ pages. `docker-compose.e2e.yml` only raises rate limits for the test run; never use it in production.

## Business rules enforced server-side

Inventory is locked (event row, then ticket types in id order) and never oversold; prices are always
recomputed on the server; tickets exist only after a payment verified with the provider; payment
confirmation is idempotent; one check-in per ticket; paid cancellations are refunded in full;
attendee self-cancel is blocked inside the cutoff window (24h).

## Payments — what is and is not verified

- `sandbox` is a **simulated gateway for development** (state in Redis). Set `PAYMENT_SANDBOX=false` in production.
- **MTN MoMo** (Collection request-to-pay), **Airtel Money** (USSD push) and **Card** (hosted Stripe Checkout, so card data never reaches this
  server) are implemented against the providers' documented REST APIs. A gateway is offered to customers only when its credentials are set:
  `MOMO_SUBSCRIPTION_KEY/API_USER/API_KEY`, `AIRTEL_CLIENT_ID/CLIENT_SECRET` (+ `AIRTEL_COUNTRY`), `STRIPE_SECRET_KEY`. Base URLs are overridable.
- **These adapters are tested only against a local mock server. They have not been run against the live or sandbox gateways**, because that needs
  merchant credentials. Expect to adjust field names or status mappings during first contact with each provider's sandbox.
  MoMo refunds are not automated (the Collection product has none): the API says so and the refund must be made in the MoMo portal.
- Webhooks: `POST /api/payments/webhook/{provider}` with `X-Signature` = HMAC-SHA256(`providerRef|status|amount`, `PAYMENT_WEBHOOK_SECRET`), then re-verified against the provider.
- Email and SMS senders are **logging stubs** (`Mailer`, `SmsSender`); plug in SMTP/SMS providers to deliver.

## Configuration

| Area | Variables |
|---|---|
| Core | `JWT_SECRET`, `DB_URL/DB_USERNAME/DB_PASSWORD`, `REDIS_HOST`, `CURRENCY` (base currency), `SEED_DEMO_DATA`, `PUBLIC_URL` |
| Security | `CORS_ORIGINS` (explicit http(s) origins only), `RATE_LIMIT_ENABLED`, `RATE_LIMIT_AUTH` (per IP per minute, default 20), `RATE_LIMIT_BOOKING` (default 30), `NGINX_AUTH_RATE`/`NGINX_AUTH_BURST`, `SWAGGER_ENABLED` |
| Payments | `PAYMENT_PROVIDER`, `PAYMENT_SANDBOX`, `PAYMENT_WEBHOOK_SECRET`, plus the gateway variables above |
| Storage | `STORAGE_TYPE=local\|s3`, `UPLOAD_DIR`, `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_PATH_STYLE` |
| Ops | `MANAGEMENT_PORT` (default 8091), `BACKUP_INTERVAL_HOURS`, `BACKUP_KEEP`, `GRAFANA_PASSWORD` |

## Operations

Optional services are compose **profiles**:

```bash
docker compose --profile monitoring up -d     # Prometheus :9091 and Grafana :3000 (dashboard "Do-Dem overview", 9 alert rules)
docker compose --profile backup up -d         # scheduled Postgres + uploads backups into the `backups` volume
docker compose --profile s3 up -d             # SeaweedFS S3 endpoint; run the backend with STORAGE_TYPE=s3 and the S3_* variables
```

- **Health / metrics** are served on a separate **management port (8091)** that is not published to the host. `/actuator/health`,
  `/actuator/info` and `/actuator/prometheus` are open there, so Prometheus scrapes inside the compose network without a token.
  On the public port `/actuator/**` requires an ADMIN token. Business counters appear as `dodem_business_events_total{action}`.
- **Rate limiting:** Redis-backed per-IP limits on login/register/refresh and on guest booking (429 + `Retry-After`; fails open if Redis is down),
  plus an nginx `limit_req` on `/api/auth/`. nginx overwrites `X-Forwarded-For`, so clients cannot spoof their address; adjust this if you put
  another proxy or load balancer in front.
- **Security headers:** CSP (no inline scripts), HSTS, `nosniff`, frame denial, referrer and permissions policies, set by nginx. HSTS only means something once the site is served over HTTPS.
- **Backups:** `scripts/backup.sh` / `restore.sh`; the `backup` profile runs them on a schedule. `scripts/verify-backup.sh` restores the latest
  backup into a scratch database and compares row counts of ten core tables with the live database. Copy `backups/` off the host.
- **Structured logs:** set `LOGGING_STRUCTURED_FORMAT_CONSOLE=ecs` (or `logstash`) for JSON logs.
- **Load test:** `node scripts/loadtest.mjs` (public read paths through nginx; one run measured about 620 req/s with p95 ≈ 200 ms on a developer laptop, not a capacity claim).

## Behaviour notes

- Each event has its own **time zone**; start/end times, ticket-type sales windows and schedule activities are entered and shown in it.
  The UI uses its own zone-aware date pipe, because Angular's `DatePipe` ignores IANA zone ids.
- **Multiple currencies:** an event can sell in any currency an admin has priced (**Currencies** page: 1 unit = N base currency). Each booking
  freezes the rate in force when it is made, and financial reports add up the converted base amount, so later rate changes never rewrite history.
  The currency of an event cannot change once it has bookings. Rates are entered by hand; there is no automatic rate feed.
- Events with sold tickets cannot be deleted (cancel them instead); the Delete action is hidden for them.
- **Live notifications:** the header badge updates over a server-sent-events stream (`GET /api/notifications/stream`, bearer token, read with
  `fetch` because `EventSource` cannot send headers). Connections are held per backend instance, so with several instances a user is only
  pushed events raised on the instance their stream is attached to; the 30 s poll covers that and dropped connections.
- **Accessibility:** automated WCAG 2.x A/AA checks (axe) run in the browser suite; there is a skip link and landmarks, and colour tokens
  `--dd-primary-text`, `--dd-primary-strong` are AA-safe. **No manual screen-reader testing (NVDA, JAWS, VoiceOver) has been done**; automated
  checks catch only part of what a screen-reader user would meet.
- **Not done / needs your input:** real payment-gateway credentials and sandbox runs, real email/SMS delivery, a domain with HTTPS, and
  multi-instance fan-out for live notifications (e.g. Redis pub/sub).
