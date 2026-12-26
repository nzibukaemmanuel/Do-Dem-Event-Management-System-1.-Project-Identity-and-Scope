-- Set for accounts created with a temporary password; cleared when the owner chooses their own.
ALTER TABLE users ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT FALSE;
