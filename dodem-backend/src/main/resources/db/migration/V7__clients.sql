-- Clients: the organisations that own events on the platform. One profile per organizer account.
CREATE TABLE clients (
    id            BIGSERIAL PRIMARY KEY,
    user_id       BIGINT       NOT NULL UNIQUE REFERENCES users (id),
    company_name  VARCHAR(200) NOT NULL,
    contact_email VARCHAR(255),
    website       VARCHAR(255),
    country       VARCHAR(80),
    address       VARCHAR(255),
    notes         TEXT,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),
    created_by    BIGINT       REFERENCES users (id)
);
-- Existing organizer accounts become clients named after their owner, so nothing is left out.
INSERT INTO clients (user_id, company_name, contact_email)
SELECT u.id, u.full_name, u.email FROM users u WHERE u.role_id = 2;
