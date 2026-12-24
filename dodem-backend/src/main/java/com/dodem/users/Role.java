package com.dodem.users;

public enum Role {
    ADMIN(1), ORGANIZER(2), ATTENDEE(3), STAFF(4);

    private final short id;
    Role(int id) { this.id = (short) id; }
    public short id() { return id; }

    public static Role fromId(short id) {
        for (Role r : values()) if (r.id == id) return r;
        throw new IllegalArgumentException("Unknown role id " + id);
    }
}
