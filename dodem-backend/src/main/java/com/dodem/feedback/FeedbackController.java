package com.dodem.feedback;

import com.dodem.bookings.BookingStatus;
import com.dodem.common.ApiException;
import com.dodem.common.AuditService;
import com.dodem.common.PageDto;
import com.dodem.events.Event;
import com.dodem.events.EventRepository;
import com.dodem.events.EventStatus;
import com.dodem.notifications.NotificationService;
import com.dodem.security.AuthUser;
import com.dodem.security.CurrentUser;
import com.dodem.tickets.TicketRepository;
import com.dodem.tickets.TicketStatus;
import com.dodem.users.User;
import com.dodem.users.UserRepository;
import jakarta.persistence.criteria.Predicate;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class FeedbackController {
    public record SubmitRequest(@NotNull Long eventId, @Min(1) @Max(5) int rating, @Size(max = 2000) String comment) {}
    public record RespondRequest(@NotBlank @Size(max = 2000) String response) {}
    public record FeedbackDto(Long id, Long eventId, String eventTitle, String customerName, int rating, String comment, String response, Instant createdAt) {}
    public record EventRating(Long eventId, String eventTitle, double average, long count) {}
    public record Summary(double average, long count, List<EventRating> perEvent) {}
    public record Eligible(Long eventId, String title, Instant endAt) {}
    public record PublicSummary(double average, long count, List<FeedbackDto> latest) {}

    private final FeedbackRepository repo;
    private final EventRepository events;
    private final UserRepository users;
    private final TicketRepository tickets;
    private final NotificationService notifications;
    private final AuditService audit;

    // ----- attendee -----
    @PostMapping("/api/feedback") @ResponseStatus(HttpStatus.CREATED) @Transactional
    public FeedbackDto submit(@Valid @RequestBody SubmitRequest r) {
        AuthUser u = CurrentUser.require();
        Event e = events.findById(r.eventId()).orElseThrow(() -> ApiException.notFound("Event"));
        if (!attended(u.id(), e)) throw ApiException.forbidden("You can review an event once you have attended it");
        if (repo.existsByEventIdAndUserId(e.getId(), u.id())) throw ApiException.conflict("You have already reviewed this event");
        Feedback f = new Feedback();
        f.setEventId(e.getId()); f.setUserId(u.id()); f.setRating((short) r.rating());
        f.setComment(r.comment() == null || r.comment().isBlank() ? null : r.comment().trim());
        repo.save(f);
        notifications.notify(e.getOrganizer().getId(), null, null, "FEEDBACK", "New feedback for " + e.getTitle(), r.rating() + "/5" + (f.getComment() == null ? "" : ": " + f.getComment()));
        return dto(f, Map.of(e.getId(), e.getTitle()), Map.of(u.id(), users.findById(u.id()).map(User::getFullName).orElse("Attendee")));
    }

    @GetMapping("/api/me/feedback/eligible") @Transactional(readOnly = true)
    public List<Eligible> eligible() {
        AuthUser u = CurrentUser.require();
        Set<Long> eventIds = tickets.findAll((r, q, cb) -> cb.and(cb.equal(r.get("booking").get("userId"), u.id()),
            cb.equal(r.get("booking").get("status"), BookingStatus.CONFIRMED))).stream().map(t -> t.getEvent().getId()).collect(Collectors.toSet());
        return events.findAllById(eventIds).stream().filter(e -> attended(u.id(), e) && !repo.existsByEventIdAndUserId(e.getId(), u.id()))
            .map(e -> new Eligible(e.getId(), e.getTitle(), e.getEndAt())).toList();
    }

    @GetMapping("/api/me/feedback") @Transactional(readOnly = true)
    public List<FeedbackDto> mine() {
        AuthUser u = CurrentUser.require();
        List<Feedback> list = repo.findByUserIdOrderByIdDesc(u.id());
        return list.stream().map(f -> dto(f, titles(list), names(list))).toList();
    }

    // ----- organizer -----
    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    @GetMapping("/api/feedback") @Transactional(readOnly = true)
    public PageDto<FeedbackDto> list(@RequestParam(required = false) String q, @RequestParam(required = false) Long eventId,
                                     @RequestParam(required = false) Integer rating, @RequestParam(defaultValue = "0") int page,
                                     @RequestParam(defaultValue = "10") int size) {
        AuthUser u = CurrentUser.require();
        Set<Long> mine = myEventIds(u);
        if (eventId != null && !mine.contains(eventId)) throw ApiException.forbidden("You do not manage this event");
        Specification<Feedback> spec = (r, qu, cb) -> {
            List<Predicate> ps = new ArrayList<>();
            ps.add(eventId != null ? cb.equal(r.get("eventId"), eventId) : mine.isEmpty() ? cb.disjunction() : r.get("eventId").in(mine));
            if (rating != null) ps.add(cb.equal(r.get("rating"), rating.shortValue()));
            if (q != null && !q.isBlank()) {
                String like = "%" + q.trim().toLowerCase() + "%";
                ps.add(cb.or(cb.like(cb.lower(r.get("comment")), like), cb.like(cb.lower(r.get("response")), like)));
            }
            return cb.and(ps.toArray(new Predicate[0]));
        };
        var p = repo.findAll(spec, PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100), Sort.by("id").descending()));
        Map<Long, String> titles = titles(p.getContent()), names = names(p.getContent());
        return PageDto.of(p.map(f -> dto(f, titles, names)));
    }

    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    @GetMapping("/api/feedback/summary") @Transactional(readOnly = true)
    public Summary summary() {
        Set<Long> mine = myEventIds(CurrentUser.require());
        List<Feedback> all = mine.isEmpty() ? List.of() : repo.findAll((r, q, cb) -> r.get("eventId").in(mine));
        Map<Long, String> titles = events.findAllById(mine).stream().collect(Collectors.toMap(Event::getId, Event::getTitle));
        List<EventRating> per = all.stream().collect(Collectors.groupingBy(Feedback::getEventId)).entrySet().stream()
            .map(en -> new EventRating(en.getKey(), titles.get(en.getKey()), avg(en.getValue()), en.getValue().size())).toList();
        return new Summary(avg(all), all.size(), per);
    }

    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    @PutMapping("/api/feedback/{id}/response") @Transactional
    public FeedbackDto respond(@PathVariable Long id, @Valid @RequestBody RespondRequest r) {
        Feedback f = owned(id);
        f.setResponse(r.response().trim());
        notifications.notify(f.getUserId(), null, null, "FEEDBACK_RESPONSE", "The organizer replied to your feedback", f.getResponse());
        return dto(f, titles(List.of(f)), names(List.of(f)));
    }

    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    @DeleteMapping("/api/feedback/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    public void delete(@PathVariable Long id) {
        Feedback f = owned(id);
        repo.delete(f);
        audit.log(CurrentUser.require().id(), "FEEDBACK_DELETED", "Feedback", id, null);
    }

    // ----- public -----
    @GetMapping("/api/public/events/{eventId}/feedback") @Transactional(readOnly = true)
    public PublicSummary publicSummary(@PathVariable Long eventId) {
        List<Feedback> list = repo.findByEventIdOrderByIdDesc(eventId);
        Map<Long, String> titles = titles(list), names = names(list);
        return new PublicSummary(avg(list), list.size(), list.stream().filter(f -> f.getComment() != null).limit(5)
            .map(f -> dto(f, titles, names)).toList());
    }

    // ----- helpers -----
    private boolean attended(Long userId, Event e) {
        if (e.getStatus() != EventStatus.PUBLISHED) return false;
        if (tickets.existsByBookingUserIdAndEventIdAndStatus(userId, e.getId(), TicketStatus.CHECKED_IN)) return true;
        return !e.getEndAt().isAfter(Instant.now()) && tickets.exists((r, q, cb) -> cb.and(cb.equal(r.get("booking").get("userId"), userId),
            cb.equal(r.get("event").get("id"), e.getId()), cb.equal(r.get("booking").get("status"), BookingStatus.CONFIRMED)));
    }

    private Set<Long> myEventIds(AuthUser u) {
        return events.findAll((r, q, cb) -> u.isAdmin() ? cb.conjunction() : cb.equal(r.get("organizer").get("id"), u.id()))
            .stream().map(Event::getId).collect(Collectors.toSet());
    }

    private Feedback owned(Long id) {
        AuthUser u = CurrentUser.require();
        Feedback f = repo.findById(id).orElseThrow(() -> ApiException.notFound("Feedback"));
        if (!myEventIds(u).contains(f.getEventId())) throw ApiException.forbidden("You do not manage this event");
        return f;
    }

    private Map<Long, String> titles(List<Feedback> list) {
        return events.findAllById(list.stream().map(Feedback::getEventId).collect(Collectors.toSet())).stream().collect(Collectors.toMap(Event::getId, Event::getTitle));
    }

    private Map<Long, String> names(List<Feedback> list) {
        return users.findAllById(list.stream().map(Feedback::getUserId).collect(Collectors.toSet())).stream().collect(Collectors.toMap(User::getId, User::getFullName));
    }

    private static FeedbackDto dto(Feedback f, Map<Long, String> titles, Map<Long, String> names) {
        return new FeedbackDto(f.getId(), f.getEventId(), titles.get(f.getEventId()), names.getOrDefault(f.getUserId(), "Attendee"),
            f.getRating(), f.getComment(), f.getResponse(), f.getCreatedAt());
    }

    private static double avg(List<Feedback> l) {
        return l.isEmpty() ? 0 : Math.round(l.stream().mapToInt(Feedback::getRating).average().orElse(0) * 10) / 10.0;
    }
}
