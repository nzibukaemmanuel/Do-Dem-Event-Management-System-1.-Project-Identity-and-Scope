package com.dodem.attendees;

import com.dodem.security.Allow;
import com.dodem.checkin.EventAccess;
import com.dodem.common.PageDto;
import com.dodem.security.CurrentUser;
import com.dodem.tickets.Ticket;
import com.dodem.tickets.TicketDtos.TicketDto;
import com.dodem.tickets.TicketRepository;
import com.dodem.tickets.TicketService;
import jakarta.persistence.criteria.Predicate;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Attendee roster of an event, for the organizer and the event's assigned door staff. */
@RestController
@RequiredArgsConstructor
public class AttendeeController {
    private final TicketRepository tickets;
    private final EventAccess access;

    @PreAuthorize(Allow.ATTENDEES)
    @GetMapping("/api/events/{eventId}/attendees") @Transactional(readOnly = true)
    public PageDto<TicketDto> roster(@PathVariable Long eventId, @RequestParam(required = false) String q,
                                     @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        access.requireDoorAccess(eventId, CurrentUser.require());
        Specification<Ticket> spec = (r, qu, cb) -> {
            List<Predicate> ps = new ArrayList<>();
            ps.add(cb.equal(r.get("event").get("id"), eventId));
            if (q != null && !q.isBlank()) {
                String like = "%" + q.trim().toLowerCase() + "%";
                ps.add(cb.or(cb.like(cb.lower(r.get("attendeeName")), like), cb.like(cb.lower(r.get("attendeeEmail")), like),
                    cb.like(cb.lower(r.get("code")), like), cb.like(cb.lower(r.get("booking").get("reference")), like)));
            }
            return cb.and(ps.toArray(new Predicate[0]));
        };
        return PageDto.of(tickets.findAll(spec, PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100), Sort.by("id").descending()))
            .map(TicketService::dto));
    }
}
