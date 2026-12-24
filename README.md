# Do-Dem – Event Management & Ticket Booking

| Part | Stack |
|---|---|
| `dodem-frontend/` | Angular (standalone, signals, SCSS) |
| `dodem-backend/` | Java 21, Spring Boot 4.2, JPA, Spring Security + JWT, Flyway, springdoc |
| Infra | PostgreSQL 17, Redis 7, Nginx, Docker Compose |

## Run the infrastructure
```bash
cp .env.example .env        # then set JWT_SECRET (>= 32 chars) and DB_PASSWORD
docker compose up -d postgres redis
```

## Backend
```bash
cd dodem-backend
./mvnw spring-boot:run      # Flyway applies db/migration on startup
```
Swagger UI: http://localhost:8080/swagger-ui.html

## Frontend
```bash
cd dodem-frontend
npm install && npm start    # http://localhost:4200
```

## Full stack
```bash
docker compose up --build   # app on http://localhost
```

## Status
See the phase checklist in the project brief. Phase 1 (foundation) is in place:
project skeletons, module packages, core PostgreSQL schema (`V1__core_schema.sql`),
Docker Compose, Dockerfiles, Nginx, design tokens.

Payment providers are configuration-driven (`PAYMENT_PROVIDER`); none are assumed connected.
