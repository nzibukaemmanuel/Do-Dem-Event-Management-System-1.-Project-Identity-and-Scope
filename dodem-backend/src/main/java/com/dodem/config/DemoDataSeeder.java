package com.dodem.config;

import com.dodem.bookings.*;
import com.dodem.categories.EventCategory;
import com.dodem.categories.EventCategoryRepository;
import com.dodem.checkin.CheckIn;
import com.dodem.checkin.CheckInRepository;
import com.dodem.events.*;
import com.dodem.feedback.Feedback;
import com.dodem.feedback.FeedbackRepository;
import com.dodem.financials.FinancialService;
import com.dodem.financials.FinancialTransaction;
import com.dodem.financials.FinancialTransactionRepository;
import com.dodem.financials.TxType;
import com.dodem.invoices.InvoiceService;
import com.dodem.messaging.Message;
import com.dodem.messaging.MessageRepository;
import com.dodem.payments.Payment;
import com.dodem.payments.PaymentRepository;
import com.dodem.payments.PaymentStatus;
import com.dodem.tickets.*;
import com.dodem.users.Role;
import com.dodem.users.User;
import com.dodem.users.UserRepository;
import com.dodem.venues.Venue;
import com.dodem.venues.VenueRepository;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Optional demo data (SEED_DEMO_DATA=true). Never enable in production: it creates accounts with
 * well-known passwords. Writes real rows through the same repositories/services the app uses.
 */
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "dodem.seed.enabled", havingValue = "true")
public class DemoDataSeeder implements ApplicationRunner {
    private final UserRepository users;
    private final PasswordEncoder encoder;
    private final VenueRepository venues;
    private final EventCategoryRepository categories;
    private final EventRepository events;
    private final EventStaffRepository staffRepo;
    private final TicketTypeRepository types;
    private final BookingRepository bookings;
    private final TicketService ticketService;
    private final TicketRepository tickets;
    private final PaymentRepository payments;
    private final FinancialTransactionRepository txs;
    private final InvoiceService invoices;
    private final CheckInRepository checkIns;
    private final FeedbackRepository feedback;
    private final MessageRepository messages;
    private final AppProperties props;
    private final Random rnd = new Random(42);

    @Override @Transactional
    public void run(ApplicationArguments args) {
        if (users.count() > 0) { log.info("Seed skipped: database already has users"); return; }
        User admin = user("admin@dodem.test", "Admin@1234", "Platform Admin", Role.ADMIN);
        User org = user("organizer@dodem.test", "Organizer@1234", "Tife Becca", Role.ORGANIZER);
        User staff = user("staff@dodem.test", "Staff@1234", "Kofi Door", Role.STAFF);
        User ama = user("attendee@dodem.test", "Attendee@1234", "Ama Mensah", Role.ATTENDEE);
        List<User> crowd = new ArrayList<>(List.of(ama));
        for (String n : List.of("Kwame Boateng", "Efua Owusu", "Yaw Asante", "Abena Darko", "Kojo Mensah", "Esi Quaye", "Nana Adjei", "Akosua Frimpong"))
            crowd.add(user(n.toLowerCase().replace(' ', '.') + "@example.test", "Attendee@1234", n, Role.ATTENDEE));

        Venue sunset = venue("Sunset Park", "Los Angeles", "USA", 5000), sky = venue("SkyDome Stadium", "Toronto", "Canada", 20000),
            plaza = venue("Gourmet Plaza", "San Francisco", "USA", 1500), vogue = venue("Vogue Hall", "Los Angeles", "USA", 800),
            hub = venue("Tech Hub", "Accra", "Ghana", 600);

        Event[] all = {
            event(org, "Music", sunset, "Rhythm & Beats Music Festival", "Immerse yourself in electrifying performances by top artists across three stages, with food trucks and a silent disco.", "photo-1470229722913-7c0e2dbbafd3", 24, 3000, true, 30, 25, 60, 120),
            event(org, "Sports", sky, "Champions League Screening Night", "Watch the final on a giant screen with thousands of fans, live commentary and fan-zone games.", "photo-1522778119026-d647f0596c20", 5, 4000, true, 12, 25, 40, 90),
            event(org, "Food & Culinary", plaza, "Culinary Delights Festival", "Taste dishes from 40 chefs, join live cooking classes and meet the makers.", "photo-1555939594-58d7cb561ad1", 3, 1200, true, 45, 30, 30, 80),
            event(org, "Art", vogue, "Artistry Unveiled: Modern Art Expo", "A curated exhibition of modern painters and sculptors with guided tours.", "photo-1536924940846-227afb31e2a5", 4, 600, false, 60, 20, 25, 70),
            event(org, "Technology", hub, "Panel Discussion: Tech Beyond 2029", "Leaders discuss AI, fintech and the next decade of African tech.", "photo-1540575467063-178a50c2df87", 2, 400, false, 8, 15, 15, 60),
            event(org, "Music", sunset, "Echo Beats Live Concert", "An evening of live music from rising stars.", "photo-1493225457124-a3eb161ffa5f", 4, 900, false, 18, 30, 35, 70),
            event(org, "Fashion", vogue, "Fashion Showcase: Spring Trends", "The runway show of the season with 20 designers.", "photo-1558769132-cb1aea458c5e", 3, 500, false, 21, 40, 50, 80),
            event(org, "Music", sunset, "Jazz Under the Stars", "Open-air jazz night with a sunset dinner option.", "photo-1511192336575-5a79af67a629", 3, 700, false, -35, 35, 45, 75),
            event(org, "Conferences", hub, "Startup Founders Summit", "Two days of talks and investor meetings.", "photo-1505373877841-8d25f7d46678", 2, 500, false, -70, 40, 90, 85),
            event(org, "Sports", sky, "City Marathon Expo", "Race packet pickup, gear expo and pasta party.", "photo-1452626038306-9aae5e071dd3", 3, 800, false, -120, 15, 25, 80),
            event(org, "Food & Culinary", plaza, "Street Food Carnival", "A weekend of street food from around the world.", "photo-1504674900247-0877df9cc836", 3, 900, false, -165, 20, 25, 85),
        };
        staffRepo.save(new EventStaff(all[0].getId(), staff.getId()));
        staffRepo.save(new EventStaff(all[1].getId(), staff.getId()));
        staffRepo.save(new EventStaff(all[7].getId(), staff.getId()));

        Instant now = Instant.now();
        for (Event e : all) {
            List<TicketType> ts = types.findByEventIdOrderByPriceAsc(e.getId());
            boolean past = e.getEndAt().isBefore(now);
            int target = (int) (e.getCapacity() * (past ? 0.5 : 0.22) * (0.7 + rnd.nextDouble() * 0.6));
            int soldTotal = 0;
            Instant salesOpen = past ? e.getStartAt().minus(Duration.ofDays(40)) : now.minus(Duration.ofDays(45 + rnd.nextInt(60)));
            Instant salesClose = past ? e.getStartAt() : now;
            while (soldTotal < Math.min(target, 160)) {
                TicketType t = ts.get(rnd.nextInt(ts.size()));
                int qty = 1 + rnd.nextInt(4);
                User buyer = crowd.get(rnd.nextInt(crowd.size()));
                long span = Math.max(1, Duration.between(salesOpen, salesClose).toMinutes());
                Instant when = salesOpen.plus(Duration.ofMinutes((long) (rnd.nextDouble() * span)));
                booking(e, t, qty, buyer, when, past);
                soldTotal += qty;
            }
            if (!past) { // one booking for the demo attendee on every upcoming event
                booking(e, ts.get(0), 2, ama, now.minus(Duration.ofDays(2)), false);
            }
            if (past) {
                booking(e, ts.get(0), 1, ama, e.getStartAt().minus(Duration.ofDays(10)), true);
                for (User u : crowd) if (rnd.nextInt(3) > 0) {
                    Feedback f = new Feedback();
                    f.setEventId(e.getId()); f.setUserId(u.getId()); f.setRating((short) (3 + rnd.nextInt(3)));
                    f.setComment(List.of("Great atmosphere and well organised!", "Loved it, will come again.", "Good event, queues were long.",
                        "Fantastic experience from start to finish.").get(rnd.nextInt(4)));
                    f.setCreatedAt(e.getEndAt().plus(Duration.ofDays(1 + rnd.nextInt(5))));
                    try { feedback.save(f); } catch (RuntimeException ignored) { }
                }
            }
            expense(e, "Venue hire", 400 + rnd.nextInt(1200), past ? e.getStartAt().minus(Duration.ofDays(5)) : now.minus(Duration.ofDays(10)));
            expense(e, "Marketing", 150 + rnd.nextInt(500), past ? e.getStartAt().minus(Duration.ofDays(20)) : now.minus(Duration.ofDays(20)));
        }
        message(org, "Welcome to Do-Dem", "Your organizer workspace is ready. Create an event, add ticket types, then publish it.");
        message(org, "Tip: invite door staff", "Open an event and add staff accounts so they can scan tickets at the entrance.");
        message(ama, "Welcome to Do-Dem", "Browse events, book tickets and keep them all in one place.");
        log.info("Demo data seeded. Logins: organizer@dodem.test / Organizer@1234, admin@dodem.test / Admin@1234, staff@dodem.test / Staff@1234, attendee@dodem.test / Attendee@1234");
    }

    private User user(String email, String pw, String name, Role role) {
        User u = new User();
        u.setEmail(email); u.setPasswordHash(encoder.encode(pw)); u.setFullName(name); u.setRole(role);
        return users.save(u);
    }

    private Venue venue(String name, String city, String country, int cap) {
        Venue v = new Venue();
        v.setName(name); v.setCity(city); v.setCountry(country); v.setCapacity(cap); v.setAddress(name + ", " + city);
        return venues.save(v);
    }

    private Event event(User org, String category, Venue venue, String title, String desc, String photo, int durHours, int capacity,
                        boolean featured, int startInDays, int basePrice, int vipPrice, int pct) {
        EventCategory c = categories.findAll().stream().filter(x -> x.getName().equals(category)).findFirst().orElseThrow();
        Event e = new Event();
        e.setOrganizer(org); e.setCategory(c); e.setVenue(venue); e.setTitle(title); e.setDescription(desc);
        e.setBannerUrl("https://images.unsplash.com/" + photo + "?auto=format&fit=crop&w=1200&q=70");
        e.setLocation(venue.getName() + ", " + venue.getCity());
        e.setTimezone(zoneFor(venue.getCity()));
        Instant start = Instant.now().plus(Duration.ofDays(startInDays)).truncatedTo(java.time.temporal.ChronoUnit.HOURS).plus(Duration.ofHours(18 - 12));
        e.setStartAt(start); e.setEndAt(start.plus(Duration.ofHours(durHours))); e.setCapacity(capacity); e.setFeatured(featured);
        e.setCancellationPolicy("Free cancellation up to 24 hours before the event starts. Refunds go back to the original payment method.");
        e.setStatus(EventStatus.PUBLISHED);
        events.save(e);
        tt(e, "Regular", "General admission", basePrice, (int) (capacity * 0.6), 8);
        tt(e, "VIP", "Priority entry and lounge access", vipPrice * 2, (int) (capacity * 0.25), 6);
        tt(e, "Early Bird", "Limited discounted tickets", Math.max(5, basePrice - 8), (int) (capacity * 0.1), 4);
        return e;
    }

    private static String zoneFor(String city) {
        return switch (city) {
            case "Los Angeles", "San Francisco" -> "America/Los_Angeles";
            case "Toronto" -> "America/Toronto";
            case "Accra" -> "Africa/Accra";
            default -> "UTC";
        };
    }

    private void tt(Event e, String name, String desc, int price, int qty, int max) {
        TicketType t = new TicketType();
        t.setEvent(e); t.setName(name); t.setDescription(desc); t.setPrice(BigDecimal.valueOf(price)); t.setTotalQuantity(qty); t.setMaxPerBooking(max);
        types.save(t);
    }

    private void booking(Event e, TicketType t, int qty, User buyer, Instant when, boolean past) {
        Booking b = new Booking();
        b.setReference("DD-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8).toUpperCase());
        b.setEvent(e); b.setUserId(buyer.getId()); b.setCustomerName(buyer.getFullName()); b.setCustomerEmail(buyer.getEmail());
        BigDecimal sub = t.getPrice().multiply(BigDecimal.valueOf(qty));
        b.setSubtotal(sub); b.setTotalAmount(sub); b.setCurrency(props.booking().currency());
        b.setStatus(BookingStatus.CONFIRMED); b.setPaymentStatus(PaymentStatus.SUCCESSFUL);
        b.setCreatedAt(when);
        BookingItem i = new BookingItem();
        i.setBooking(b); i.setTicketType(t); i.setQuantity(qty); i.setUnitPrice(t.getPrice());
        b.getItems().add(i);
        bookings.save(b);
        Payment p = new Payment();
        p.setBooking(b); p.setProvider("sandbox"); p.setMethod("CARD"); p.setProviderRef("SBX-SEED-" + b.getReference());
        p.setIdempotencyKey("seed-" + b.getReference()); p.setAmount(sub); p.setCurrency(b.getCurrency());
        p.setStatus(PaymentStatus.SUCCESSFUL); p.setVerifiedAt(when); p.setCreatedAt(when);
        payments.save(p);
        FinancialTransaction ft = new FinancialTransaction();
        ft.setType(TxType.REVENUE); ft.setEventId(e.getId()); ft.setPaymentId(p.getId()); ft.setAmount(sub);
        ft.setDescription("Booking " + b.getReference()); ft.setOccurredAt(when);
        txs.save(ft);
        invoices.createFor(b);
        for (Ticket tk : ticketService.issueFor(b)) {
            tk.setCreatedAt(when);
            if (past && rnd.nextInt(100) < 85) {
                tk.setStatus(TicketStatus.CHECKED_IN);
                CheckIn c = new CheckIn();
                c.setTicketId(tk.getId()); c.setEventId(e.getId()); c.setStaffId(e.getOrganizer().getId()); c.setCheckedAt(e.getStartAt().plusSeconds(600 + rnd.nextInt(3000)));
                checkIns.save(c);
            }
        }
    }

    private void expense(Event e, String what, int amount, Instant when) {
        FinancialTransaction t = new FinancialTransaction();
        t.setType(TxType.EXPENSE); t.setEventId(e.getId()); t.setAmount(BigDecimal.valueOf(amount)); t.setDescription(what + " - " + e.getTitle());
        t.setOccurredAt(when);
        txs.save(t);
    }

    private void message(User to, String subject, String body) {
        Message m = new Message();
        m.setRecipientId(to.getId()); m.setSenderName("Do-Dem Team"); m.setSubject(subject); m.setBody(body);
        messages.save(m);
    }
}
