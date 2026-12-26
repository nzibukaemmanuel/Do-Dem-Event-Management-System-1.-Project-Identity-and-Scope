package com.dodem.users;

public enum Role {
    ADMIN(1), ORGANIZER(2), ATTENDEE(3), STAFF(4), OPERATIONS(5), FINANCE(6), SUPPORT(7), CLIENT_RELATIONS(8), MARKETING(9);

    private final short id;
    Role(int id) { this.id = (short) id; }
    public short id() { return id; }

    /** Internal team members. Organizers and attendees are clients of the platform. */
    public boolean isTeam() { return this != ORGANIZER && this != ATTENDEE; }

    /** Admin and officers work across every organizer's events; which areas they reach is set per endpoint in Allow. */
    public boolean seesAllEvents() { return isTeam() && this != STAFF; }

    public static Role fromId(short id) {
        for (Role r : values()) if (r.id == id) return r;
        throw new IllegalArgumentException("Unknown role id " + id);
    }
}
