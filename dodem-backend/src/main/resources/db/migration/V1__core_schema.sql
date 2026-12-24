-- Do-Dem core schema. Statistics (sold, revenue, check-in %) are DERIVED from these
-- transactional tables and are intentionally not stored.

CREATE TABLE roles (
    id   SMALLINT PRIMARY KEY,
    name VARCHAR(30) NOT NULL UNIQUE
);
INSERT INTO roles (id, name) VALUES
    (1, 'ADMIN'), (2, 'ORGANIZER'), (3, 'ATTENDEE'), (4, 'STAFF');

CREATE TABLE users (
    id            BIGSERIAL PRIMARY KEY,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    full_name     VARCHAR(150) NOT NULL,
    phone         VARCHAR(30),
    avatar_url    VARCHAR(500),
    role_id       SMALLINT     NOT NULL REFERENCES roles (id),
    enabled       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_users_role ON users (role_id);

CREATE TABLE refresh_tokens (
    id         BIGSERIAL PRIMARY KEY,
    user_id    BIGINT       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    token_hash VARCHAR(64)  NOT NULL UNIQUE,   -- SHA-256 of the opaque token
    expires_at TIMESTAMPTZ  NOT NULL,
    revoked    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_refresh_user ON refresh_tokens (user_id);

CREATE TABLE event_categories (
    id    BIGSERIAL PRIMARY KEY,
    name  VARCHAR(80) NOT NULL UNIQUE,
    slug  VARCHAR(80) NOT NULL UNIQUE
);
INSERT INTO event_categories (name, slug) VALUES
    ('Music', 'music'), ('Sports', 'sports'), ('Fashion', 'fashion'),
    ('Food & Culinary', 'food-culinary'), ('Technology', 'technology'),
    ('Conferences', 'conferences'), ('Art', 'art');

CREATE TABLE venues (
    id         BIGSERIAL PRIMARY KEY,
    name       VARCHAR(150) NOT NULL,
    address    VARCHAR(255),
    city       VARCHAR(100) NOT NULL,
    country    VARCHAR(100),
    capacity   INTEGER CHECK (capacity IS NULL OR capacity > 0),
    created_by BIGINT REFERENCES users (id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_venues_city ON venues (city);

CREATE TABLE events (
    id                  BIGSERIAL PRIMARY KEY,
    organizer_id        BIGINT        NOT NULL REFERENCES users (id),
    category_id         BIGINT        NOT NULL REFERENCES event_categories (id),
    venue_id            BIGINT        REFERENCES venues (id),
    title               VARCHAR(200)  NOT NULL,
    description         TEXT,
    banner_url          VARCHAR(500),
    location            VARCHAR(255),
    start_at            TIMESTAMPTZ   NOT NULL,
    end_at              TIMESTAMPTZ   NOT NULL,
    capacity            INTEGER       NOT NULL CHECK (capacity > 0),
    sales_start_at      TIMESTAMPTZ,
    sales_end_at        TIMESTAMPTZ,
    cancellation_policy TEXT,
    status              VARCHAR(20)   NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT','PUBLISHED','CANCELLED')),
    featured            BOOLEAN       NOT NULL DEFAULT FALSE,
    created_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CONSTRAINT chk_event_dates CHECK (end_at > start_at),
    CONSTRAINT chk_sales_dates CHECK (sales_end_at IS NULL OR sales_start_at IS NULL OR sales_end_at > sales_start_at)
);
-- Upcoming / Ongoing / Completed are derived from start_at/end_at + status, not stored.
CREATE INDEX idx_events_organizer ON events (organizer_id);
CREATE INDEX idx_events_status_start ON events (status, start_at);
CREATE INDEX idx_events_category ON events (category_id);

CREATE TABLE event_images (
    id         BIGSERIAL PRIMARY KEY,
    event_id   BIGINT       NOT NULL REFERENCES events (id) ON DELETE CASCADE,
    url        VARCHAR(500) NOT NULL,
    album      VARCHAR(100),
    caption    VARCHAR(255),
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_event_images_event ON event_images (event_id);

CREATE TABLE event_staff (
    event_id BIGINT NOT NULL REFERENCES events (id) ON DELETE CASCADE,
    user_id  BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    PRIMARY KEY (event_id, user_id)
);

CREATE TABLE ticket_types (
    id               BIGSERIAL PRIMARY KEY,
    event_id         BIGINT         NOT NULL REFERENCES events (id) ON DELETE CASCADE,
    name             VARCHAR(100)   NOT NULL,
    description      VARCHAR(500),
    price            NUMERIC(12, 2) NOT NULL CHECK (price >= 0),
    total_quantity   INTEGER        NOT NULL CHECK (total_quantity > 0),
    max_per_booking  INTEGER        NOT NULL DEFAULT 10 CHECK (max_per_booking > 0),
    sales_start_at   TIMESTAMPTZ,
    sales_end_at     TIMESTAMPTZ,
    active           BOOLEAN        NOT NULL DEFAULT TRUE,
    version          BIGINT         NOT NULL DEFAULT 0,
    created_at       TIMESTAMPTZ    NOT NULL DEFAULT now(),
    CONSTRAINT uq_ticket_type_name UNIQUE (event_id, name)
);
CREATE INDEX idx_ticket_types_event ON ticket_types (event_id);

CREATE TABLE bookings (
    id             BIGSERIAL PRIMARY KEY,
    reference      VARCHAR(20)    NOT NULL UNIQUE,
    event_id       BIGINT         NOT NULL REFERENCES events (id),
    user_id        BIGINT         REFERENCES users (id),   -- null for guest checkout
    customer_name  VARCHAR(150)   NOT NULL,
    customer_email VARCHAR(255)   NOT NULL,
    customer_phone VARCHAR(30),
    subtotal       NUMERIC(12, 2) NOT NULL CHECK (subtotal >= 0),
    fees           NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (fees >= 0),
    total_amount   NUMERIC(12, 2) NOT NULL CHECK (total_amount >= 0),
    currency       VARCHAR(3)      NOT NULL DEFAULT 'GHS',
    status         VARCHAR(20)    NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING','CONFIRMED','CANCELLED','EXPIRED','REFUNDED')),
    payment_status VARCHAR(25)    NOT NULL DEFAULT 'PENDING'
        CHECK (payment_status IN ('PENDING','SUCCESSFUL','FAILED','REFUNDED','PARTIALLY_REFUNDED')),
    expires_at     TIMESTAMPTZ,                              -- reservation hold
    created_at     TIMESTAMPTZ    NOT NULL DEFAULT now(),
    updated_at     TIMESTAMPTZ    NOT NULL DEFAULT now()
);
CREATE INDEX idx_bookings_event ON bookings (event_id);
CREATE INDEX idx_bookings_user ON bookings (user_id);
CREATE INDEX idx_bookings_status_expiry ON bookings (status, expires_at);

CREATE TABLE booking_items (
    id             BIGSERIAL PRIMARY KEY,
    booking_id     BIGINT         NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
    ticket_type_id BIGINT         NOT NULL REFERENCES ticket_types (id),
    quantity       INTEGER        NOT NULL CHECK (quantity > 0),
    unit_price     NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),  -- price snapshot
    CONSTRAINT uq_booking_item UNIQUE (booking_id, ticket_type_id)
);
CREATE INDEX idx_booking_items_type ON booking_items (ticket_type_id);

-- Individual issued tickets (created only after payment verification / free booking)
CREATE TABLE tickets (
    id             BIGSERIAL PRIMARY KEY,
    code           VARCHAR(40)  NOT NULL UNIQUE,   -- value encoded in the QR
    booking_id     BIGINT       NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
    event_id       BIGINT       NOT NULL REFERENCES events (id),
    ticket_type_id BIGINT       NOT NULL REFERENCES ticket_types (id),
    attendee_name  VARCHAR(150) NOT NULL,
    attendee_email VARCHAR(255),
    status         VARCHAR(20)  NOT NULL DEFAULT 'VALID'
        CHECK (status IN ('VALID','CHECKED_IN','CANCELLED')),
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_tickets_booking ON tickets (booking_id);
CREATE INDEX idx_tickets_event ON tickets (event_id);

CREATE TABLE check_ins (
    id         BIGSERIAL PRIMARY KEY,
    ticket_id  BIGINT      NOT NULL UNIQUE REFERENCES tickets (id),  -- one check-in per ticket
    event_id   BIGINT      NOT NULL REFERENCES events (id),
    staff_id   BIGINT      NOT NULL REFERENCES users (id),
    checked_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_checkins_event ON check_ins (event_id);

CREATE TABLE payments (
    id               BIGSERIAL PRIMARY KEY,
    booking_id       BIGINT         NOT NULL REFERENCES bookings (id),
    provider         VARCHAR(40)    NOT NULL,
    method           VARCHAR(30),                       -- CARD, MOMO, ...
    provider_ref     VARCHAR(120),
    idempotency_key  VARCHAR(120)   NOT NULL UNIQUE,
    amount           NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    refunded_amount  NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
    currency         VARCHAR(3)      NOT NULL,
    status           VARCHAR(25)    NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING','SUCCESSFUL','FAILED','REFUNDED','PARTIALLY_REFUNDED')),
    verified_at      TIMESTAMPTZ,
    created_at       TIMESTAMPTZ    NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ    NOT NULL DEFAULT now(),
    CONSTRAINT chk_refund_le_amount CHECK (refunded_amount <= amount)
);
CREATE UNIQUE INDEX uq_payment_provider_ref ON payments (provider, provider_ref) WHERE provider_ref IS NOT NULL;
CREATE INDEX idx_payments_booking ON payments (booking_id);

CREATE TABLE invoices (
    id          BIGSERIAL PRIMARY KEY,
    number      VARCHAR(30)    NOT NULL UNIQUE,
    booking_id  BIGINT         NOT NULL UNIQUE REFERENCES bookings (id),
    issue_date  DATE           NOT NULL DEFAULT CURRENT_DATE,
    due_date    DATE           NOT NULL,
    total       NUMERIC(12, 2) NOT NULL,
    created_at  TIMESTAMPTZ    NOT NULL DEFAULT now()
);

CREATE TABLE financial_transactions (
    id          BIGSERIAL PRIMARY KEY,
    event_id    BIGINT         REFERENCES events (id),
    payment_id  BIGINT         REFERENCES payments (id),
    type        VARCHAR(20)    NOT NULL CHECK (type IN ('REVENUE','REFUND','EXPENSE')),
    amount      NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    description VARCHAR(255),
    occurred_at TIMESTAMPTZ    NOT NULL DEFAULT now()
);
CREATE INDEX idx_fin_event ON financial_transactions (event_id);
CREATE INDEX idx_fin_occurred ON financial_transactions (occurred_at);

CREATE TABLE messages (
    id           BIGSERIAL PRIMARY KEY,
    recipient_id BIGINT       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    sender_name  VARCHAR(150) NOT NULL,
    subject      VARCHAR(200) NOT NULL,
    body         TEXT         NOT NULL,
    read         BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_messages_recipient ON messages (recipient_id, read);

CREATE TABLE notifications (
    id         BIGSERIAL PRIMARY KEY,
    user_id    BIGINT       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    type       VARCHAR(40)  NOT NULL,
    title      VARCHAR(200) NOT NULL,
    body       VARCHAR(500),
    read       BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_notifications_user ON notifications (user_id, read);

CREATE TABLE feedback (
    id         BIGSERIAL PRIMARY KEY,
    event_id   BIGINT      NOT NULL REFERENCES events (id) ON DELETE CASCADE,
    user_id    BIGINT      NOT NULL REFERENCES users (id),
    rating     SMALLINT    NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment    TEXT,
    response   TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_feedback_user_event UNIQUE (event_id, user_id)
);

CREATE TABLE audit_log (
    id         BIGSERIAL PRIMARY KEY,
    actor_id   BIGINT,
    action     VARCHAR(60)  NOT NULL,
    entity     VARCHAR(60),
    entity_id  VARCHAR(60),
    detail     VARCHAR(500),
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
