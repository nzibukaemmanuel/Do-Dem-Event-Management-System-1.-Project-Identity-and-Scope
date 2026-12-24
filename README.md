# Do-Dem — Event Management & Ticket Booking

Angular 20+ frontend, Spring Boot (Java 21) backend, PostgreSQL, Redis.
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

Swagger UI: http://localhost:8090/swagger-ui.html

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
cd dodem-backend && ./mvnw test -Dtest='JwtServiceTest,BookingFlowIT,DodemBackendApplicationTests'   # needs Docker (Testcontainers)
cd dodem-frontend && npx ng test --watch=false && npx ng build
cd e2e && npm ci && BASE_URL=http://localhost npx playwright test   # full stack must be running (incl. axe a11y checks)
```

`BookingFlowIT` covers: no overselling under concurrent bookings, server-side price recalculation,
tickets issued only after a verified payment, idempotent verification, failed-payment retry, webhook
signature checks, reservation expiry, single check-in under concurrent scans, staff assignment.

## Business rules enforced server-side

Inventory is locked (event row, then ticket types in id order) and never oversold; prices are always
recomputed on the server; tickets exist only after a payment verified with the provider; payment
confirmation is idempotent; one check-in per ticket; paid cancellations are refunded in full;
attendee self-cancel is blocked inside the cutoff window (24h).

## Payments — what is and is not real

- `sandbox` is a **simulated gateway for development** (state in Redis). Disable with `PAYMENT_SANDBOX=false` in production.
- MTN MoMo, Airtel Money and Card adapters are **registered but not implemented**: without credentials
  they respond 503. A real integration must implement `PaymentProvider.initiate/verify/refund` and
  set `configured()`.
- Webhooks: `POST /api/payments/webhook/{provider}` with `X-Signature` = HMAC-SHA256(`providerRef|status|amount`, `PAYMENT_WEBHOOK_SECRET`), then re-verified against the provider.
- Email and SMS senders are **logging stubs** (`Mailer`, `SmsSender`); plug in SMTP/SMS providers to deliver.

## Configuration

`JWT_SECRET`, `DB_URL/DB_USERNAME/DB_PASSWORD`, `REDIS_HOST`, `CORS_ORIGINS`, `CURRENCY`,
`PAYMENT_PROVIDER`, `PAYMENT_SANDBOX`, `PAYMENT_WEBHOOK_SECRET`, `UPLOAD_DIR`, `SEED_DEMO_DATA`.

## Operations

- **Health / metrics:** `GET /actuator/health` is public (used by the Docker healthcheck). `/actuator/metrics` and
  `/actuator/prometheus` require an ADMIN bearer token; point Prometheus at the latter with that token.
- **Structured logs:** set `LOGGING_STRUCTURED_FORMAT_CONSOLE=ecs` (or `logstash`) on the backend for JSON logs ready for aggregation.
- **Backups:** `scripts/backup.sh` writes a Postgres dump and the uploaded files to `backups/<timestamp>/` (keeps the last 14);
  `scripts/restore.sh backups/<timestamp>` restores one. Schedule `backup.sh` with cron or your platform's scheduler and copy `backups/` off the host.

## Behaviour notes

- Each event has its own **time zone**; start/end times are entered, shown to attendees and printed on tickets in that zone.
  Ticket-type sales windows and schedule activities are still entered in the organizer's browser time zone.
- The platform uses a **single currency** (`CURRENCY`), stored on every booking and payment. Per-event currencies would make
  revenue totals mix currencies, so they need exchange-rate handling before they can be added.
- Events with sold tickets cannot be deleted (cancel them instead); the Delete action is hidden for them.
- The notification badge refreshes every 30 s while the tab is visible.
- Accessibility: automated WCAG 2.x A/AA checks (axe) run in the browser test suite; accessible colour tokens are `--dd-primary-text`, `--dd-primary-strong`.
