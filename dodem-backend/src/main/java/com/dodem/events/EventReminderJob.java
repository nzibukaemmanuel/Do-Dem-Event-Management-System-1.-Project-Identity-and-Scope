package com.dodem.events;

import com.dodem.bookings.Booking;
import com.dodem.bookings.BookingRepository;
import com.dodem.bookings.BookingStatus;
import com.dodem.notifications.NotificationService;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Sends "starts tomorrow" reminders for events that begin inside the next 15-minute slot of the 24h mark. */
@Component
@RequiredArgsConstructor
public class EventReminderJob {
    private final EventRepository events;
    private final BookingRepository bookings;
    private final NotificationService notifications;

    @Scheduled(cron = "0 */15 * * * *")
    @Transactional
    public void remind() {
        Instant from = Instant.now().plus(Duration.ofHours(24)), to = from.plus(Duration.ofMinutes(15));
        for (Event e : events.findByStatusAndStartAtBetween(EventStatus.PUBLISHED, from, to)) {
            List<Booking> list = bookings.findByEventIdAndStatusIn(e.getId(), List.of(BookingStatus.CONFIRMED));
            for (Booking b : list) notifications.notify(b.getUserId(), b.getCustomerEmail(), b.getCustomerPhone(), "EVENT_REMINDER",
                "Reminder: " + e.getTitle() + " starts tomorrow", "Booking " + b.getReference() + " - " + e.getTitle() + " at " + e.getLocation() + ".");
        }
    }
}
