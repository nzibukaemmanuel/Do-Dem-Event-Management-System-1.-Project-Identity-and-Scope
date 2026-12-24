package com.dodem.checkin;

import com.dodem.bookings.BookingStatus;
import com.dodem.common.AuditService;
import com.dodem.events.Event;
import com.dodem.events.EventRepository;
import com.dodem.events.EventStaffRepository;
import com.dodem.events.EventStatus;
import com.dodem.security.AuthUser;
import com.dodem.tickets.*;
import com.dodem.tickets.TicketDtos.TicketDto;
import com.dodem.users.Role;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class CheckInService {
    public enum Result { CHECKED_IN, ALREADY_CHECKED_IN, WRONG_EVENT, CANCELLED, INVALID }
    public record Stats(long total, long checkedIn, long remaining, double percentage) {}
    public record Outcome(boolean success, Result result, String message, TicketDto ticket, Instant checkedAt, Stats stats) {}
    public record DoorEvent(Long id, String title, Instant startAt, Instant endAt, String location, String timezone) {}

    private final TicketRepository tickets;
    private final CheckInRepository checkIns;
    private final EventAccess access;
    private final EventRepository events;
    private final EventStaffRepository staff;
    private final AuditService audit;

    /**
     * Validates a scanned code and checks the attendee in. The ticket row is locked for the duration of the
     * transaction and check_ins.ticket_id is unique, so concurrent scans of one ticket yield exactly one success.
     */
    public Outcome validate(String rawCode, Long eventId, AuthUser u) {
        access.requireDoorAccess(eventId, u);
        String code = rawCode == null ? "" : rawCode.trim().toUpperCase();
        Ticket t = tickets.findByCodeForUpdate(code).orElse(null);
        if (t == null) return out(false, Result.INVALID, "Ticket not found. This code is not valid.", null, null, eventId);
        TicketDto dto = TicketService.dto(t);
        if (!t.getEvent().getId().equals(eventId))
            return out(false, Result.WRONG_EVENT, "This ticket is for a different event: " + t.getEvent().getTitle(), dto, null, eventId);
        if (t.getStatus() == TicketStatus.CANCELLED || t.getBooking().getStatus() != BookingStatus.CONFIRMED)
            return out(false, Result.CANCELLED, "This ticket has been cancelled or refunded.", dto, null, eventId);
        if (t.getStatus() == TicketStatus.CHECKED_IN) {
            Instant at = checkIns.findByTicketId(t.getId()).map(CheckIn::getCheckedAt).orElse(null);
            return out(false, Result.ALREADY_CHECKED_IN, "This ticket was already used.", dto, at, eventId);
        }
        if (t.getEvent().getStatus() != EventStatus.PUBLISHED) return out(false, Result.INVALID, "This event is not active.", dto, null, eventId);
        CheckIn c = new CheckIn();
        c.setTicketId(t.getId()); c.setEventId(eventId); c.setStaffId(u.id());
        checkIns.saveAndFlush(c);
        t.setStatus(TicketStatus.CHECKED_IN);
        audit.log(u.id(), "TICKET_CHECKED_IN", "Ticket", t.getId(), t.getCode());
        return out(true, Result.CHECKED_IN, "Welcome, " + t.getAttendeeName() + "!", TicketService.dto(t), c.getCheckedAt(), eventId);
    }

    @Transactional(readOnly = true)
    public Stats stats(Long eventId, AuthUser u) {
        access.requireDoorAccess(eventId, u);
        return compute(eventId);
    }

    @Transactional(readOnly = true)
    public List<DoorEvent> myEvents(AuthUser u) {
        List<Event> list;
        if (u.role() == Role.STAFF) list = staff.findByUserId(u.id()).stream().map(s -> events.findById(s.getEventId()).orElse(null)).filter(java.util.Objects::nonNull).toList();
        else list = events.findAll((r, q, cb) -> u.isAdmin() ? cb.conjunction() : cb.equal(r.get("organizer").get("id"), u.id()));
        Instant horizon = Instant.now().minusSeconds(86400);
        return list.stream().filter(e -> e.getStatus() == EventStatus.PUBLISHED && e.getEndAt().isAfter(horizon))
            .sorted(java.util.Comparator.comparing(Event::getStartAt))
            .map(e -> new DoorEvent(e.getId(), e.getTitle(), e.getStartAt(), e.getEndAt(), e.getLocation(), e.getTimezone())).toList();
    }

    private Outcome out(boolean ok, Result r, String msg, TicketDto t, Instant at, Long eventId) {
        return new Outcome(ok, r, msg, t, at, compute(eventId));
    }

    private Stats compute(Long eventId) {
        long total = tickets.countByEventIdAndStatusNot(eventId, TicketStatus.CANCELLED);
        long in = tickets.countByEventIdAndStatus(eventId, TicketStatus.CHECKED_IN);
        return new Stats(total, in, total - in, total == 0 ? 0 : Math.round(in * 1000.0 / total) / 10.0);
    }
}
