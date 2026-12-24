CREATE TABLE booking_attendees (
    id         BIGSERIAL PRIMARY KEY,
    booking_id BIGINT       NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
    position   INTEGER      NOT NULL,
    name       VARCHAR(150) NOT NULL,
    email      VARCHAR(255)
);
CREATE INDEX idx_booking_attendees_booking ON booking_attendees (booking_id);

CREATE TABLE event_activities (
    id          BIGSERIAL PRIMARY KEY,
    event_id    BIGINT       NOT NULL REFERENCES events (id) ON DELETE CASCADE,
    title       VARCHAR(200) NOT NULL,
    description VARCHAR(500),
    starts_at   TIMESTAMPTZ  NOT NULL,
    ends_at     TIMESTAMPTZ,
    CONSTRAINT chk_activity_dates CHECK (ends_at IS NULL OR ends_at >= starts_at)
);
CREATE INDEX idx_event_activities_event ON event_activities (event_id);

ALTER TABLE bookings ADD COLUMN cancel_reason VARCHAR(255);
