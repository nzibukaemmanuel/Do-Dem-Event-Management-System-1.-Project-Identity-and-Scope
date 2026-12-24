package com.dodem.tickets;

import com.dodem.attendees.Attendee;
import com.dodem.attendees.AttendeeRepository;
import com.dodem.bookings.Booking;
import com.dodem.bookings.BookingItem;
import com.dodem.tickets.TicketDtos.TicketDto;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class TicketService {
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();
    private final TicketRepository tickets;
    private final AttendeeRepository attendees;

    /** Issues one ticket per purchased seat. Idempotent: a booking never gets tickets twice. */
    public List<Ticket> issueFor(Booking b) {
        List<Ticket> existing = tickets.findByBookingIdOrderByIdAsc(b.getId());
        if (!existing.isEmpty()) return existing;
        List<Attendee> who = attendees.findByBookingIdOrderByPositionAsc(b.getId());
        List<Ticket> out = new ArrayList<>();
        int i = 0;
        for (BookingItem item : b.getItems()) {
            for (int n = 0; n < item.getQuantity(); n++, i++) {
                Ticket t = new Ticket();
                t.setCode(newCode());
                t.setBooking(b); t.setEvent(b.getEvent()); t.setTicketType(item.getTicketType());
                Attendee a = i < who.size() ? who.get(i) : null;
                t.setAttendeeName(a != null ? a.getName() : b.getCustomerName());
                t.setAttendeeEmail(a != null && a.getEmail() != null ? a.getEmail() : b.getCustomerEmail());
                out.add(tickets.save(t));
            }
        }
        return out;
    }

    public void cancelFor(Booking b) {
        for (Ticket t : tickets.findByBookingIdOrderByIdAsc(b.getId())) {
            if (t.getStatus() == TicketStatus.VALID) t.setStatus(TicketStatus.CANCELLED);
        }
    }

    @Transactional(readOnly = true)
    public List<TicketDto> forBooking(Long bookingId) {
        return tickets.findByBookingIdOrderByIdAsc(bookingId).stream().map(TicketService::dto).toList();
    }

    public static TicketDto dto(Ticket t) {
        return new TicketDto(t.getId(), t.getCode(), t.getAttendeeName(), t.getAttendeeEmail(), t.getStatus(),
            t.getTicketType().getId(), t.getTicketType().getName(), t.getEvent().getId(), t.getEvent().getTitle(),
            t.getEvent().getStartAt(), t.getEvent().getLocation(), t.getBooking().getReference());
    }

    private String newCode() {
        String code;
        do {
            StringBuilder sb = new StringBuilder("DD-");
            for (int i = 0; i < 20; i++) sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
            code = sb.toString();
        } while (tickets.findByCode(code).isPresent());
        return code;
    }
}
