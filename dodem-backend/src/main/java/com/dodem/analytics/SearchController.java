package com.dodem.analytics;

import com.dodem.bookings.Booking;
import com.dodem.bookings.BookingRepository;
import com.dodem.events.Event;
import com.dodem.events.EventRepository;
import com.dodem.security.AuthUser;
import com.dodem.security.CurrentUser;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Header "search anything": top matches across the signed-in organizer's events and bookings. */
@RestController
@RequiredArgsConstructor
public class SearchController {
    public record Hit(Long id, String title, String subtitle) {}
    public record Results(List<Hit> events, List<Hit> bookings) {}
    private final EventRepository events;
    private final BookingRepository bookings;

    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    @GetMapping("/api/search") @Transactional(readOnly = true)
    public Results search(@RequestParam String q) {
        AuthUser u = CurrentUser.require();
        String t = q.trim().toLowerCase();
        if (t.length() < 2) return new Results(List.of(), List.of());
        String like = "%" + t + "%";
        var pg = PageRequest.of(0, 5, Sort.by("id").descending());
        List<Hit> ev = events.findAll((r, qu, cb) -> cb.and(u.isAdmin() ? cb.conjunction() : cb.equal(r.get("organizer").get("id"), u.id()),
            cb.or(cb.like(cb.lower(r.get("title")), like), cb.like(cb.lower(r.get("location")), like))), pg).stream()
            .map((Event e) -> new Hit(e.getId(), e.getTitle(), e.getLocation())).toList();
        List<Hit> bk = bookings.findAll((r, qu, cb) -> cb.and(u.isAdmin() ? cb.conjunction() : cb.equal(r.get("event").get("organizer").get("id"), u.id()),
            cb.or(cb.like(cb.lower(r.get("reference")), like), cb.like(cb.lower(r.get("customerName")), like), cb.like(cb.lower(r.get("customerEmail")), like))), pg).stream()
            .map((Booking b) -> new Hit(b.getId(), b.getReference(), b.getCustomerName())).toList();
        return new Results(ev, bk);
    }
}
