-- Events may sell in their own currency; NULL means "the platform's base currency".
ALTER TABLE events ADD COLUMN currency VARCHAR(3);

-- Admin-maintained rates: 1 unit of `currency` = rate_to_base units of the base currency.
CREATE TABLE exchange_rates (
    currency     VARCHAR(3)     PRIMARY KEY,
    rate_to_base NUMERIC(18, 8) NOT NULL CHECK (rate_to_base > 0),
    updated_at   TIMESTAMPTZ    NOT NULL DEFAULT now(),
    updated_by   BIGINT         REFERENCES users (id)
);

-- The rate is frozen when money is booked so later rate changes never rewrite history.
ALTER TABLE bookings ADD COLUMN exchange_rate NUMERIC(18, 8) NOT NULL DEFAULT 1 CHECK (exchange_rate > 0);
ALTER TABLE financial_transactions ADD COLUMN currency VARCHAR(3);
ALTER TABLE financial_transactions ADD COLUMN exchange_rate NUMERIC(18, 8) NOT NULL DEFAULT 1 CHECK (exchange_rate > 0);
