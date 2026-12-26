-- Which of an event's team members work each scheduled activity.
CREATE TABLE activity_staff (
    activity_id BIGINT NOT NULL REFERENCES event_activities (id) ON DELETE CASCADE,
    user_id     BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    PRIMARY KEY (activity_id, user_id)
);
