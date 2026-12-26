package com.dodem.checkin;

import com.dodem.common.ApiException;
import com.dodem.events.Event;
import com.dodem.events.EventRepository;
import com.dodem.events.EventStaffRepository;
import com.dodem.security.AuthUser;
import com.dodem.users.Role;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Who may work an event's door: admin, the owning organizer, or staff assigned to that event. */
@Component
@RequiredArgsConstructor
public class EventAccess {
    private final EventRepository events;
    private final EventStaffRepository staff;

    public Event requireDoorAccess(Long eventId, AuthUser u) {
        Event e = events.findById(eventId).orElseThrow(() -> ApiException.notFound("Event"));
        boolean ok = u.isAdmin()
            || u.role() == Role.OPERATIONS || u.role() == Role.SUPPORT   // attendee lists; check-in itself excludes them
            || (u.role() == Role.ORGANIZER && e.getOrganizer().getId().equals(u.id()))
            || (u.role() == Role.STAFF && staff.existsByEventIdAndUserId(eventId, u.id()));
        if (!ok) throw ApiException.forbidden("You are not assigned to this event");
        return e;
    }
}
