package com.dodem.bookings;

import com.dodem.bookings.BookingDtos.BookingDto;
import com.dodem.common.ApiException;
import com.dodem.common.Csv;
import com.dodem.common.PageDto;
import com.dodem.payments.PaymentStatus;
import com.dodem.security.AuthUser;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class BookingQueryService {
    private final BookingRepository bookings;
    private final BookingMapper mapper;

    public record Filter(String q, Long eventId, BookingStatus status, PaymentStatus paymentStatus, LocalDate from, LocalDate to) {}

    public PageDto<BookingDto> search(AuthUser u, Filter f, int page, int size) {
        var p = bookings.findAll(spec(u, f), PageRequest.of(page, Math.min(size, 100), Sort.by("createdAt").descending()));
        return PageDto.of(p.map(b -> mapper.dto(b, false)));
    }

    public BookingDto organizerGet(Long id, AuthUser u) {
        Booking b = bookings.findById(id).orElseThrow(() -> ApiException.notFound("Booking"));
        assertOrganizes(b, u);
        return mapper.dto(b, true);
    }

    public Booking organizerBooking(Long id, AuthUser u) {
        Booking b = bookings.findById(id).orElseThrow(() -> ApiException.notFound("Booking"));
        assertOrganizes(b, u);
        return b;
    }

    public ResponseEntity<byte[]> export(AuthUser u, Filter f) {
        List<Booking> all = bookings.findAll(spec(u, f), Sort.by("createdAt").descending());
        List<List<Object>> rows = all.stream().map(b -> List.<Object>of(b.getReference(), b.getEvent().getTitle(), b.getCustomerName(),
            b.getCustomerEmail(), b.ticketCount(), b.getTotalAmount(), b.getCurrency(), b.getStatus(), b.getPaymentStatus(), b.getCreatedAt())).toList();
        return Csv.response("bookings.csv", List.of("Reference", "Event", "Customer", "Email", "Tickets", "Total", "Currency", "Status", "Payment", "Booked at"), rows);
    }

    // ----- attendee side -----
    public PageDto<BookingDto> mine(AuthUser u, String scope, int page, int size) {
        Specification<Booking> s = (r, q, cb) -> {
            List<Predicate> ps = new ArrayList<>();
            ps.add(cb.equal(r.get("userId"), u.id()));
            Instant now = Instant.now();
            if ("upcoming".equals(scope)) { ps.add(cb.greaterThan(r.get("event").get("endAt"), now)); ps.add(cb.equal(r.get("status"), BookingStatus.CONFIRMED)); }
            if ("past".equals(scope)) ps.add(cb.lessThanOrEqualTo(r.get("event").get("endAt"), now));
            return cb.and(ps.toArray(new Predicate[0]));
        };
        return PageDto.of(bookings.findAll(s, PageRequest.of(page, Math.min(size, 50), Sort.by("createdAt").descending())).map(b -> mapper.dto(b, true)));
    }

    public Booking ownBooking(Long id, AuthUser u) {
        Booking b = bookings.findById(id).orElseThrow(() -> ApiException.notFound("Booking"));
        if (b.getUserId() == null || !b.getUserId().equals(u.id())) throw ApiException.notFound("Booking"); // do not reveal others' bookings
        return b;
    }

    public BookingDto ownGet(Long id, AuthUser u) { return mapper.dto(ownBooking(id, u), true); }

    /** Guest/anonymous lookup: reference AND email must match. */
    public Booking byReferenceAndEmail(String reference, String email) {
        Booking b = bookings.findByReference(reference.trim().toUpperCase()).orElseThrow(() -> ApiException.notFound("Booking"));
        if (email == null || !b.getCustomerEmail().equalsIgnoreCase(email.trim())) throw ApiException.notFound("Booking");
        return b;
    }

    public BookingDto publicGet(String reference, String email) { return mapper.dto(byReferenceAndEmail(reference, email), true); }

    private void assertOrganizes(Booking b, AuthUser u) {
        if (!u.seesAllEvents() && !b.getEvent().getOrganizer().getId().equals(u.id())) throw ApiException.forbidden("You do not manage this booking's event");
    }

    private Specification<Booking> spec(AuthUser u, Filter f) {
        return (r, q, cb) -> {
            List<Predicate> ps = new ArrayList<>();
            if (!u.seesAllEvents()) ps.add(cb.equal(r.get("event").get("organizer").get("id"), u.id()));
            if (f.eventId() != null) ps.add(cb.equal(r.get("event").get("id"), f.eventId()));
            if (f.status() != null) ps.add(cb.equal(r.get("status"), f.status()));
            if (f.paymentStatus() != null) ps.add(cb.equal(r.get("paymentStatus"), f.paymentStatus()));
            if (f.from() != null) ps.add(cb.greaterThanOrEqualTo(r.get("createdAt"), f.from().atStartOfDay().toInstant(ZoneOffset.UTC)));
            if (f.to() != null) ps.add(cb.lessThan(r.get("createdAt"), f.to().plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC)));
            if (f.q() != null && !f.q().isBlank()) {
                String like = "%" + f.q().trim().toLowerCase() + "%";
                ps.add(cb.or(cb.like(cb.lower(r.get("reference")), like), cb.like(cb.lower(r.get("customerName")), like),
                    cb.like(cb.lower(r.get("customerEmail")), like)));
            }
            return cb.and(ps.toArray(new Predicate[0]));
        };
    }
}
