package com.dodem.events;

import com.dodem.bookings.BookingCancellationService;
import com.dodem.bookings.BookingRepository;
import com.dodem.categories.EventCategoryRepository;
import com.dodem.common.ApiException;
import com.dodem.common.AuditService;
import com.dodem.common.PageDto;
import com.dodem.events.EventDtos.*;
import com.dodem.security.AuthUser;
import com.dodem.tickets.TicketType;
import com.dodem.tickets.TicketTypeRepository;
import com.dodem.users.Role;
import com.dodem.users.User;
import com.dodem.users.UserRepository;
import com.dodem.venues.VenueRepository;
import jakarta.persistence.criteria.*;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class EventService {
    private final EventRepository events;
    private final EventCategoryRepository categories;
    private final VenueRepository venues;
    private final TicketTypeRepository ticketTypes;
    private final BookingRepository bookings;
    private final EventStaffRepository staff;
    private final EventActivityRepository activities;
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final EventMapper mapper;
    private final BookingCancellationService cancellation;
    private final AuditService audit;
    private final com.dodem.currency.CurrencyService currencies;

    // ---------- access ----------
    public Event requireOwned(Long id, AuthUser u) {
        Event e = events.findById(id).orElseThrow(() -> ApiException.notFound("Event"));
        if (!u.seesAllEvents() && !e.getOrganizer().getId().equals(u.id())) throw ApiException.forbidden("You do not manage this event");
        return e;
    }

    // ---------- organizer queries ----------
    @Transactional(readOnly = true)
    public PageDto<EventDto> search(AuthUser u, String q, String status, Long categoryId, int page, int size, String sort, boolean desc) {
        Specification<Event> spec = scope(u).and(textAndCategory(q, categoryId)).and(statusSpec(status));
        Page<Event> p = events.findAll(spec, PageRequest.of(page, Math.min(size, 100), sortFor(sort, desc)));
        return new PageDto<>(mapper.list(p.getContent()), p.getNumber(), p.getSize(), p.getTotalElements(), p.getTotalPages());
    }

    @Transactional(readOnly = true)
    public EventDto get(Long id, AuthUser u) { return mapper.detail(requireOwned(id, u)); }

    // ---------- public queries ----------
    @Transactional(readOnly = true)
    public PageDto<EventDto> publicSearch(String q, Long categoryId, String location, LocalDate date, Boolean featured,
                                          int page, int size, String sort) {
        Specification<Event> spec = (root, query, cb) -> cb.and(
            cb.equal(root.get("status"), EventStatus.PUBLISHED), cb.greaterThan(root.get("endAt"), Instant.now()));
        spec = spec.and(textAndCategory(q, categoryId));
        if (location != null && !location.isBlank()) {
            String like = "%" + location.trim().toLowerCase() + "%";
            spec = spec.and((r, qu, cb) -> cb.like(cb.lower(r.get("location")), like));
        }
        if (date != null) {
            Instant from = date.atStartOfDay().toInstant(ZoneOffset.UTC), to = from.plusSeconds(86400);
            spec = spec.and((r, qu, cb) -> cb.and(cb.lessThan(r.get("startAt"), to), cb.greaterThanOrEqualTo(r.get("endAt"), from)));
        }
        if (featured != null && featured) spec = spec.and((r, qu, cb) -> cb.isTrue(r.get("featured")));
        boolean popular = "popularity".equals(sort);
        if (popular) spec = spec.and(orderByTicketsSold());
        Pageable pg = popular ? PageRequest.of(page, Math.min(size, 50)) : PageRequest.of(page, Math.min(size, 50), Sort.by("startAt").ascending());
        Page<Event> p = events.findAll(spec, pg);
        return new PageDto<>(mapper.list(p.getContent()), p.getNumber(), p.getSize(), p.getTotalElements(), p.getTotalPages());
    }

    @Transactional(readOnly = true)
    public EventDto publicDetail(Long id) {
        Event e = events.findById(id).filter(x -> x.getStatus() == EventStatus.PUBLISHED).orElseThrow(() -> ApiException.notFound("Event"));
        return mapper.detail(e);
    }

    // ---------- commands ----------
    public EventDto create(AuthUser u, EventRequest r) {
        Event e = new Event();
        e.setOrganizer(users.getReferenceById(u.id()));
        apply(e, r, true);
        events.save(e);
        audit.log(u.id(), "EVENT_CREATED", "Event", e.getId(), e.getTitle());
        return mapper.detail(e);
    }

    public EventDto update(Long id, AuthUser u, EventRequest r) {
        Event e = requireOwned(id, u);
        if (e.getStatus() == EventStatus.CANCELLED) throw ApiException.conflict("Cancelled events cannot be edited");
        if (e.lifecycle().equals("COMPLETED")) throw ApiException.conflict("Completed events cannot be edited");
        if (r.capacity() < ticketTypes.totalQuantityForEvent(id)) throw ApiException.badRequest("Capacity cannot be lower than the total quantity of ticket types");
        apply(e, r, false);
        audit.log(u.id(), "EVENT_UPDATED", "Event", id, null);
        return mapper.detail(e);
    }

    public EventDto setFeatured(Long id, AuthUser u, boolean featured) {
        Event e = requireOwned(id, u);
        e.setFeatured(featured);
        audit.log(u.id(), featured ? "EVENT_FEATURED" : "EVENT_UNFEATURED", "Event", id, null);
        return mapper.detail(e);
    }

    public EventDto publish(Long id, AuthUser u) {
        Event e = requireOwned(id, u);
        if (e.getStatus() == EventStatus.CANCELLED) throw ApiException.conflict("Cancelled events cannot be published");
        if (!e.getEndAt().isAfter(Instant.now())) throw ApiException.badRequest("This event has already ended");
        if (ticketTypes.findByEventIdOrderByPriceAsc(id).stream().noneMatch(TicketType::isActive))
            throw ApiException.badRequest("Add at least one active ticket type before publishing");
        if (ticketTypes.totalQuantityForEvent(id) > e.getCapacity()) throw ApiException.badRequest("Ticket quantities exceed the event capacity");
        e.setStatus(EventStatus.PUBLISHED);
        audit.log(u.id(), "EVENT_PUBLISHED", "Event", id, null);
        return mapper.detail(e);
    }

    public EventDto unpublish(Long id, AuthUser u) {
        Event e = requireOwned(id, u);
        if (e.getStatus() != EventStatus.PUBLISHED) throw ApiException.conflict("Event is not published");
        if (bookings.existsByEventId(id)) throw ApiException.conflict("Events with bookings cannot be unpublished; cancel the event instead");
        e.setStatus(EventStatus.DRAFT);
        audit.log(u.id(), "EVENT_UNPUBLISHED", "Event", id, null);
        return mapper.detail(e);
    }

    public EventDto cancel(Long id, AuthUser u, String reason) {
        Event e = requireOwned(id, u);
        if (e.getStatus() == EventStatus.CANCELLED) throw ApiException.conflict("Event is already cancelled");
        e.setStatus(EventStatus.CANCELLED);
        events.flush();
        cancellation.cancelAllForEvent(e, reason == null || reason.isBlank() ? "Event cancelled by the organizer" : reason, u.id());
        audit.log(u.id(), "EVENT_CANCELLED", "Event", id, reason);
        return mapper.detail(e);
    }

    public void delete(Long id, AuthUser u) {
        Event e = requireOwned(id, u);
        if (bookings.existsByEventId(id)) throw ApiException.conflict("Events with bookings cannot be deleted; cancel the event instead");
        events.delete(e);
        audit.log(u.id(), "EVENT_DELETED", "Event", id, e.getTitle());
    }

    public EventDto duplicate(Long id, AuthUser u) {
        Event src = requireOwned(id, u);
        Event c = new Event();
        c.setOrganizer(src.getOrganizer()); c.setCategory(src.getCategory()); c.setVenue(src.getVenue());
        c.setTitle("Copy of " + src.getTitle()); c.setDescription(src.getDescription()); c.setBannerUrl(src.getBannerUrl());
        c.setLocation(src.getLocation()); c.setTimezone(src.getTimezone()); c.setCurrency(src.getCurrency()); c.setStartAt(src.getStartAt()); c.setEndAt(src.getEndAt());
        c.setCapacity(src.getCapacity()); c.setSalesStartAt(src.getSalesStartAt()); c.setSalesEndAt(src.getSalesEndAt());
        c.setCancellationPolicy(src.getCancellationPolicy()); c.setStatus(EventStatus.DRAFT);
        events.save(c);
        for (TicketType t : ticketTypes.findByEventIdOrderByPriceAsc(id)) {
            TicketType n = new TicketType();
            n.setEvent(c); n.setName(t.getName()); n.setDescription(t.getDescription()); n.setPrice(t.getPrice());
            n.setTotalQuantity(t.getTotalQuantity()); n.setMaxPerBooking(t.getMaxPerBooking());
            n.setSalesStartAt(t.getSalesStartAt()); n.setSalesEndAt(t.getSalesEndAt()); n.setActive(t.isActive());
            ticketTypes.save(n);
        }
        audit.log(u.id(), "EVENT_DUPLICATED", "Event", c.getId(), "from " + id);
        return mapper.detail(c);
    }

    // ---------- staff ----------
    @Transactional(readOnly = true)
    public List<StaffDto> staff(Long eventId, AuthUser u) {
        requireOwned(eventId, u);
        return staff.findByEventId(eventId).stream().map(s -> users.findById(s.getUserId()).orElseThrow())
            .map(x -> new StaffDto(x.getId(), x.getEmail(), x.getFullName())).toList();
    }

    public StaffDto addStaff(Long eventId, AuthUser u, StaffRequest r) {
        requireOwned(eventId, u);
        User s = users.findByEmailIgnoreCase(r.email().trim()).orElse(null);
        if (s == null) {
            if (u.role() != Role.ADMIN && u.role() != Role.ORGANIZER)
                throw ApiException.forbidden("Only an admin can create accounts; enter the email of an existing check-in officer");
            if (r.fullName() == null || r.fullName().isBlank() || r.password() == null)
                throw ApiException.badRequest("Name and password (min 8 characters) are required to create a new staff account");
            s = new User();
            s.setEmail(r.email().trim().toLowerCase()); s.setFullName(r.fullName().trim());
            s.setPasswordHash(encoder.encode(r.password())); s.setRole(Role.STAFF);
            users.save(s);
        } else if (s.getRole() != Role.STAFF) {
            throw ApiException.conflict("That email belongs to a non-staff account");
        }
        if (!staff.existsByEventIdAndUserId(eventId, s.getId())) staff.save(new EventStaff(eventId, s.getId()));
        audit.log(u.id(), "STAFF_ASSIGNED", "Event", eventId, s.getEmail());
        return new StaffDto(s.getId(), s.getEmail(), s.getFullName());
    }

    public void removeStaff(Long eventId, Long userId, AuthUser u) {
        requireOwned(eventId, u);
        staff.deleteById(new EventStaff.Key(eventId, userId));
        activities.findByEventIdOrderByStartsAtAsc(eventId).forEach(a -> a.getStaffIds().remove(userId));
        audit.log(u.id(), "STAFF_REMOVED", "Event", eventId, String.valueOf(userId));
    }

    // ---------- activities ----------
    @Transactional(readOnly = true)
    public List<ActivityDto> activities(Long eventId, AuthUser u) {
        requireOwned(eventId, u);
        return activities.findByEventIdOrderByStartsAtAsc(eventId).stream().map(this::dto).toList();
    }

    public ActivityDto addActivity(Long eventId, AuthUser u, ActivityRequest r) {
        requireOwned(eventId, u);
        EventActivity a = new EventActivity();
        a.setEventId(eventId);
        fill(a, r);
        assign(a, r.staffIds());
        return dto(activities.save(a));
    }

    public ActivityDto updateActivity(Long eventId, Long id, AuthUser u, ActivityRequest r) {
        requireOwned(eventId, u);
        EventActivity a = activities.findById(id).filter(x -> x.getEventId().equals(eventId)).orElseThrow(() -> ApiException.notFound("Activity"));
        fill(a, r);
        assign(a, r.staffIds());
        return dto(a);
    }

    public void deleteActivity(Long eventId, Long id, AuthUser u) {
        requireOwned(eventId, u);
        activities.findById(id).filter(x -> x.getEventId().equals(eventId)).ifPresent(activities::delete);
    }

    private static void fill(EventActivity a, ActivityRequest r) {
        if (r.endsAt() != null && r.endsAt().isBefore(r.startsAt())) throw ApiException.badRequest("Activity end must not be before its start");
        a.setTitle(r.title().trim()); a.setDescription(r.description()); a.setStartsAt(r.startsAt()); a.setEndsAt(r.endsAt());
    }

    /** Only people already on the event's team can be put on one of its activities. */
    private void assign(EventActivity a, java.util.Set<Long> ids) {
        if (ids == null) return;
        if (!ids.stream().allMatch(id -> id != null && staff.existsByEventIdAndUserId(a.getEventId(), id)))
            throw ApiException.badRequest("Activities can only be assigned to this event's team members");
        a.getStaffIds().clear();
        a.getStaffIds().addAll(ids);
    }

    private ActivityDto dto(EventActivity a) {
        List<StaffDto> team = users.findAllById(a.getStaffIds()).stream()
            .map(x -> new StaffDto(x.getId(), x.getEmail(), x.getFullName()))
            .sorted(java.util.Comparator.comparing(StaffDto::fullName, String.CASE_INSENSITIVE_ORDER)).toList();
        return new ActivityDto(a.getId(), a.getEventId(), a.getTitle(), a.getDescription(), a.getStartsAt(), a.getEndsAt(), team);
    }

    // ---------- helpers ----------
    private void apply(Event e, EventRequest r, boolean creating) {
        if (!r.endAt().isAfter(r.startAt())) throw ApiException.badRequest("End must be after the start");
        if (creating && !r.endAt().isAfter(Instant.now())) throw ApiException.badRequest("Event must end in the future");
        if (r.salesStartAt() != null && r.salesEndAt() != null && !r.salesEndAt().isAfter(r.salesStartAt()))
            throw ApiException.badRequest("Ticket sales end must be after sales start");
        if (r.salesEndAt() != null && r.salesEndAt().isAfter(r.endAt())) throw ApiException.badRequest("Ticket sales cannot end after the event ends");
        e.setCategory(categories.findById(r.categoryId()).orElseThrow(() -> ApiException.badRequest("Unknown category")));
        e.setVenue(r.venueId() == null ? null : venues.findById(r.venueId()).orElseThrow(() -> ApiException.badRequest("Unknown venue")));
        e.setTitle(r.title().trim()); e.setDescription(r.description());
        String loc = r.location();
        if ((loc == null || loc.isBlank()) && e.getVenue() != null) loc = e.getVenue().getName() + ", " + e.getVenue().getCity();
        e.setLocation(loc);
        if (r.timezone() != null && !r.timezone().isBlank()) {
            try { e.setTimezone(java.time.ZoneId.of(r.timezone().trim()).getId()); }
            catch (java.time.DateTimeException ex) { throw ApiException.badRequest("Unknown time zone: " + r.timezone()); }
        } else if (e.getTimezone() == null) e.setTimezone("UTC");
        String cur = com.dodem.currency.CurrencyService.normalize(r.currency());
        if (cur != null && cur.equals(currencies.base())) cur = null;
        if (cur != null) currencies.rateToBase(cur);   // refuses a currency the admin has not priced
        if (r.currency() != null || e.getId() == null) {
            if (e.getId() != null && !java.util.Objects.equals(cur, e.getCurrency()) && bookings.existsByEventId(e.getId()))
                throw ApiException.conflict("The currency cannot change once the event has bookings");
            e.setCurrency(cur);
        }
        e.setStartAt(r.startAt()); e.setEndAt(r.endAt()); e.setCapacity(r.capacity());
        e.setSalesStartAt(r.salesStartAt()); e.setSalesEndAt(r.salesEndAt());
        e.setCancellationPolicy(r.cancellationPolicy());
        if (r.bannerUrl() != null) e.setBannerUrl(r.bannerUrl().isBlank() ? null : r.bannerUrl());
        if (r.featured() != null) e.setFeatured(r.featured());
    }

    private static Specification<Event> scope(AuthUser u) {
        return u.seesAllEvents() ? (r, q, cb) -> cb.conjunction() : (r, q, cb) -> cb.equal(r.get("organizer").get("id"), u.id());
    }

    private static Specification<Event> textAndCategory(String q, Long categoryId) {
        return (r, qu, cb) -> {
            List<Predicate> ps = new ArrayList<>();
            if (q != null && !q.isBlank()) {
                String like = "%" + q.trim().toLowerCase() + "%";
                ps.add(cb.or(cb.like(cb.lower(r.get("title")), like), cb.like(cb.lower(r.get("location")), like)));
            }
            if (categoryId != null) ps.add(cb.equal(r.get("category").get("id"), categoryId));
            return cb.and(ps.toArray(new Predicate[0]));
        };
    }

    private static Specification<Event> statusSpec(String status) {
        if (status == null || status.isBlank()) return (r, q, cb) -> cb.conjunction();
        return (r, q, cb) -> {
            Instant now = Instant.now();
            Predicate pub = cb.equal(r.get("status"), EventStatus.PUBLISHED);
            return switch (status.toUpperCase()) {
                case "DRAFT" -> cb.equal(r.get("status"), EventStatus.DRAFT);
                case "CANCELLED" -> cb.equal(r.get("status"), EventStatus.CANCELLED);
                case "PUBLISHED" -> pub;
                case "UPCOMING" -> cb.and(pub, cb.greaterThan(r.get("startAt"), now));
                case "ONGOING" -> cb.and(pub, cb.lessThanOrEqualTo(r.get("startAt"), now), cb.greaterThan(r.get("endAt"), now));
                case "COMPLETED" -> cb.and(pub, cb.lessThanOrEqualTo(r.get("endAt"), now));
                default -> throw ApiException.badRequest("Unknown status filter");
            };
        };
    }

    private static Sort sortFor(String sort, boolean desc) {
        String f = switch (sort == null ? "" : sort) {
            case "title" -> "title"; case "createdAt" -> "createdAt"; case "capacity" -> "capacity"; default -> "startAt";
        };
        return desc ? Sort.by(f).descending() : Sort.by(f).ascending();
    }

    private static Specification<Event> orderByTicketsSold() {
        return (root, query, cb) -> {
            if (query.getResultType() != Long.class && query.getResultType() != long.class) {
                Subquery<Long> sq = query.subquery(Long.class);
                Root<com.dodem.tickets.Ticket> t = sq.from(com.dodem.tickets.Ticket.class);
                sq.select(cb.count(t)).where(cb.equal(t.get("event"), root), cb.notEqual(t.get("status"), com.dodem.tickets.TicketStatus.CANCELLED));
                query.orderBy(cb.desc(sq), cb.asc(root.get("startAt")));
            }
            return cb.conjunction();
        };
    }
}
