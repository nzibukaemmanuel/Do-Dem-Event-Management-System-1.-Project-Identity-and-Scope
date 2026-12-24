-- Rates stay manual unless an admin switches a currency to automatic updates; a manual edit switches it back off.
ALTER TABLE exchange_rates ADD COLUMN auto_update BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE exchange_rates ADD COLUMN source VARCHAR(10) NOT NULL DEFAULT 'MANUAL';
