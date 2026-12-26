package com.dodem.payments;

import com.dodem.security.Allow;
import com.dodem.common.PageDto;
import com.dodem.security.AuthUser;
import com.dodem.security.CurrentUser;
import jakarta.persistence.criteria.Predicate;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

/** Organizer/admin view of payments for their events. */
@RestController
@RequiredArgsConstructor
public class PaymentController {
    public record PaymentDto(Long id, String bookingReference, String customer, String eventTitle, String provider, String method,
                             BigDecimal amount, BigDecimal refundedAmount, String currency, PaymentStatus status, Instant createdAt) {}
    private final PaymentRepository repo;

    @PreAuthorize(Allow.MONEY)
    @GetMapping("/api/payments") @Transactional(readOnly = true)
    public PageDto<PaymentDto> list(@RequestParam(required = false) PaymentStatus status, @RequestParam(required = false) Long eventId,
                                    @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        AuthUser u = CurrentUser.require();
        var spec = (org.springframework.data.jpa.domain.Specification<Payment>) (r, q, cb) -> {
            List<Predicate> ps = new ArrayList<>();
            if (!u.seesAllEvents()) ps.add(cb.equal(r.get("booking").get("event").get("organizer").get("id"), u.id()));
            if (status != null) ps.add(cb.equal(r.get("status"), status));
            if (eventId != null) ps.add(cb.equal(r.get("booking").get("event").get("id"), eventId));
            return cb.and(ps.toArray(new Predicate[0]));
        };
        return PageDto.of(repo.findAll(spec, PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100), Sort.by("id").descending()))
            .map(p -> new PaymentDto(p.getId(), p.getBooking().getReference(), p.getBooking().getCustomerName(), p.getBooking().getEvent().getTitle(),
                p.getProvider(), p.getMethod(), p.getAmount(), p.getRefundedAmount(), p.getCurrency(), p.getStatus(), p.getCreatedAt())));
    }
}
