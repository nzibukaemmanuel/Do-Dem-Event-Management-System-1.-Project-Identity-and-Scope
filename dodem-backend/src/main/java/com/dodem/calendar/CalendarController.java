package com.dodem.calendar;

import com.dodem.security.Allow;
import com.dodem.events.Event;
import com.dodem.events.EventActivity;
import com.dodem.events.EventActivityRepository;
import com.dodem.events.EventRepository;
import com.dodem.security.AuthUser;
import com.dodem.security.CurrentUser;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
@PreAuthorize(Allow.EVENT_MANAGE)
public class CalendarController {
    public record CalendarItem(String kind, Long id, Long eventId, String title, Instant startAt, Instant endAt, String status,
                               String category, String location, String timezone) {}

    private final EventRepository events;
    private final EventActivityRepository activities;

    /** Events (and scheduled activities) overlapping [from, to), straight from the event records. */
    @GetMapping("/api/calendar") @Transactional(readOnly = true)
    public List<CalendarItem> range(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
                                    @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to) {
        AuthUser u = CurrentUser.require();
        List<Event> list = events.findAll((r, q, cb) -> cb.and(cb.lessThan(r.get("startAt"), to), cb.greaterThanOrEqualTo(r.get("endAt"), from),
            u.seesAllEvents() ? cb.conjunction() : cb.equal(r.get("organizer").get("id"), u.id())));
        List<CalendarItem> out = new ArrayList<>();
        for (Event e : list) out.add(new CalendarItem("EVENT", e.getId(), e.getId(), e.getTitle(), e.getStartAt(), e.getEndAt(),
            e.lifecycle(), e.getCategory().getName(), e.getLocation(), e.getTimezone()));
        if (!list.isEmpty()) {
            for (EventActivity a : activities.findByEventIdInAndStartsAtBetween(list.stream().map(Event::getId).toList(), from, to)) {
                String title = list.stream().filter(e -> e.getId().equals(a.getEventId())).findFirst().map(Event::getTitle).orElse("");
                out.add(new CalendarItem("ACTIVITY", a.getId(), a.getEventId(), a.getTitle() + " · " + title, a.getStartsAt(), a.getEndsAt(),
                    "ACTIVITY", null, null, zoneOf(list, a.getEventId())));
            }
        }
        out.sort(Comparator.comparing(CalendarItem::startAt));
        return out;
    }

    private static String zoneOf(List<Event> list, Long eventId) {
        return list.stream().filter(e -> e.getId().equals(eventId)).findFirst().map(Event::getTimezone).orElse("UTC");
    }
}
