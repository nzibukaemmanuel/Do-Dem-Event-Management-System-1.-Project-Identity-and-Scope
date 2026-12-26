package com.dodem.security;

/** Who may call what. STAFF is the check-in officer. Organizers are further limited to their own events by the services. */
public final class Allow {
    private Allow() {}

    public static final String EVENT_VIEW = "hasAnyRole('ADMIN','ORGANIZER','OPERATIONS','FINANCE','SUPPORT','MARKETING')";
    public static final String EVENT_MANAGE = "hasAnyRole('ADMIN','ORGANIZER','OPERATIONS')";
    /** Creating, duplicating, cancelling (refunds every booking) and deleting events. */
    public static final String EVENT_OWN = "hasAnyRole('ADMIN','ORGANIZER')";
    public static final String EVENT_FEATURE = "hasAnyRole('ADMIN','MARKETING')";
    public static final String BANNER = "hasAnyRole('ADMIN','ORGANIZER','OPERATIONS','MARKETING')";
    public static final String PROMOTION = "hasAnyRole('ADMIN','ORGANIZER','MARKETING')";
    public static final String MONEY = "hasAnyRole('ADMIN','ORGANIZER','FINANCE')";
    public static final String BOOKING_VIEW = "hasAnyRole('ADMIN','ORGANIZER','FINANCE','SUPPORT')";
    public static final String BOOKING_CANCEL = "hasAnyRole('ADMIN','ORGANIZER','SUPPORT')";
    public static final String ATTENDEES = "hasAnyRole('ADMIN','ORGANIZER','OPERATIONS','SUPPORT','STAFF')";
    public static final String CLIENTS = "hasAnyRole('ADMIN','CLIENT_RELATIONS')";
    public static final String CURRENCY = "hasAnyRole('ADMIN','FINANCE')";
}
