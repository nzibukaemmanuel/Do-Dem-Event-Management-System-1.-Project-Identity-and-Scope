package com.dodem.bookings;

import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class ReservationExpiryJob {
    private final BookingRepository bookings;
    private final BookingService service;

    @Scheduled(fixedDelayString = "PT30S")
    public void releaseExpired() {
        bookings.findByStatusAndExpiresAtBefore(BookingStatus.PENDING, Instant.now()).forEach(b -> service.expire(b.getId()));
    }
}
