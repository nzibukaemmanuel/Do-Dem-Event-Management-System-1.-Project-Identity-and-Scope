package com.dodem.booking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.dodem.bookings.*;
import com.dodem.bookings.BookingDtos.*;
import com.dodem.categories.EventCategoryRepository;
import com.dodem.checkin.CheckInService;
import com.dodem.common.ApiException;
import com.dodem.events.*;
import com.dodem.payments.PaymentService;
import com.dodem.payments.PaymentStatus;
import com.dodem.payments.provider.SandboxPaymentProvider;
import com.dodem.security.AuthUser;
import com.dodem.tickets.*;
import com.dodem.users.*;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;

/** Integration tests against real PostgreSQL + Redis (Testcontainers): inventory integrity, payments, check-in. */
@SpringBootTest
@Import(com.dodem.TestcontainersConfigurationHolder.class)
@TestPropertySource(properties = {"dodem.payments.webhook-secret=test-webhook-secret", "dodem.payments.sandbox-enabled=true"})
class BookingFlowIT {
    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
    @Autowired UserRepository users;
    @Autowired EventRepository events;
    @Autowired EventCategoryRepository categories;
    @Autowired TicketTypeRepository types;
    @Autowired TicketRepository tickets;
    @Autowired BookingService bookingService;
    @Autowired BookingRepository bookings;
    @Autowired BookingCancellationService cancellation;
    @Autowired PaymentService payments;
    @Autowired SandboxPaymentProvider sandbox;
    @Autowired CheckInService checkIn;
    @Autowired com.dodem.events.EventStaffRepository staffRepo;

    User organizer, staff;
    Event event;
    TicketType type;

    @BeforeEach
    void setup() {
        organizer = user("org" + UUID.randomUUID() + "@t.test", Role.ORGANIZER);
        staff = user("staff" + UUID.randomUUID() + "@t.test", Role.STAFF);
        event = new Event();
        event.setOrganizer(organizer); event.setCategory(categories.findAll().get(0)); event.setTitle("IT Event"); event.setLocation("Test Hall");
        event.setStartAt(Instant.now().plus(Duration.ofDays(10))); event.setEndAt(Instant.now().plus(Duration.ofDays(10)).plusSeconds(7200));
        event.setCapacity(10); event.setStatus(EventStatus.PUBLISHED);
        events.save(event);
        type = new TicketType();
        type.setEvent(event); type.setName("Regular"); type.setPrice(new BigDecimal("20.00")); type.setTotalQuantity(10); type.setMaxPerBooking(5);
        types.save(type);
        staffRepo.save(new EventStaff(event.getId(), staff.getId()));
    }

    private User user(String email, Role role) {
        User u = new User();
        u.setEmail(email); u.setFullName("Test " + role); u.setPasswordHash("x"); u.setRole(role);
        return users.save(u);
    }

    private CheckoutRequest req(int qty, String email) {
        return new CheckoutRequest(event.getId(), List.of(new CheckoutItem(type.getId(), qty)), "Buyer", email, null, null);
    }

    @Test
    void neverOversellsUnderConcurrentBookings() throws Exception {
        int threads = 40;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch go = new CountDownLatch(1);
        AtomicInteger ok = new AtomicInteger(), rejected = new AtomicInteger();
        List<Future<?>> fs = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            int n = i;
            fs.add(pool.submit(() -> {
                go.await();
                try { bookingService.create(req(1, "c" + n + "@t.test"), null); ok.incrementAndGet(); }
                catch (ApiException e) { rejected.incrementAndGet(); }
                return null;
            }));
        }
        go.countDown();
        for (Future<?> f : fs) f.get(60, TimeUnit.SECONDS);
        pool.shutdown();
        assertThat(ok.get()).as("exactly the capacity is sold").isEqualTo(10);
        assertThat(rejected.get()).isEqualTo(30);
        long held = jdbc.queryForObject("select coalesce(sum(bi.quantity),0) from booking_items bi join bookings b on b.id=bi.booking_id where b.event_id=?", Long.class, event.getId());
        assertThat(held).isEqualTo(10);
    }

    @Test
    void serverRecalculatesPriceAndRespectsLimits() {
        BookingDto b = bookingService.create(req(3, "p@t.test"), null);
        assertThat(b.totalAmount()).isEqualByComparingTo("60.00");
        assertThat(b.status()).isEqualTo(BookingStatus.PENDING);
        assertThat(b.tickets()).isEmpty();
        assertThatThrownBy(() -> bookingService.create(req(6, "q@t.test"), null)).isInstanceOf(ApiException.class); // max per booking 5
    }

    @Test
    void ticketsOnlyAfterVerifiedPaymentAndPaymentIsIdempotent() {
        BookingDto b = bookingService.create(req(2, "pay@t.test"), null);
        var init = payments.initiate(b.reference(), "pay@t.test", "sandbox", "CARD", null, null);
        assertThat(payments.initiate(b.reference(), "pay@t.test", "sandbox", "CARD", null, null).paymentId()).isEqualTo(init.paymentId());

        payments.verify(b.reference(), "pay@t.test"); // gateway has not approved yet
        assertThat(bookings.findByReference(b.reference()).orElseThrow().getStatus()).isEqualTo(BookingStatus.PENDING);
        assertThat(tickets.findByBookingIdOrderByIdAsc(b.id())).isEmpty();

        sandbox.complete(init.providerRef(), true);
        payments.verify(b.reference(), "pay@t.test");
        payments.verify(b.reference(), "pay@t.test"); // replay must not issue tickets twice
        Booking saved = bookings.findByReference(b.reference()).orElseThrow();
        assertThat(saved.getStatus()).isEqualTo(BookingStatus.CONFIRMED);
        assertThat(saved.getPaymentStatus()).isEqualTo(PaymentStatus.SUCCESSFUL);
        assertThat(tickets.findByBookingIdOrderByIdAsc(b.id())).hasSize(2).allMatch(t -> t.getCode().startsWith("DD-"));
    }

    @Test
    void foreignCurrencyBookingFreezesItsRateAndReportsInBaseCurrency() {
        jdbc.update("insert into exchange_rates(currency, rate_to_base) values ('EUR', 2.5) on conflict (currency) do update set rate_to_base = 2.5");
        event.setCurrency("EUR"); events.save(event);
        BookingDto b = bookingService.create(req(1, "eur@t.test"), null);
        assertThat(b.currency()).isEqualTo("EUR");
        var init = payments.initiate(b.reference(), "eur@t.test", "sandbox", "CARD", null, null);
        sandbox.complete(init.providerRef(), true);
        payments.verify(b.reference(), "eur@t.test");

        // an admin changing the rate afterwards must not rewrite what was already booked
        jdbc.update("update exchange_rates set rate_to_base = 9 where currency = 'EUR'");
        var row = jdbc.queryForMap("select ft.currency, ft.exchange_rate, ft.amount from financial_transactions ft join payments p on p.id = ft.payment_id join bookings bk on bk.id = p.booking_id where bk.reference = ?", b.reference());
        assertThat(row.get("currency")).isEqualTo("EUR");
        assertThat((BigDecimal) row.get("exchange_rate")).isEqualByComparingTo("2.5");
        assertThat(bookings.findByReference(b.reference()).orElseThrow().getExchangeRate()).isEqualByComparingTo("2.5");
    }

    @Test
    void currencyWithoutAnExchangeRateCannotBeSold() {
        jdbc.update("delete from exchange_rates where currency = 'JPY'");
        event.setCurrency("JPY"); events.save(event);
        assertThatThrownBy(() -> bookingService.create(req(1, "jpy@t.test"), null)).isInstanceOf(ApiException.class).hasMessageContaining("exchange rate");
    }

    @Test
    void failedPaymentCreatesNoTicketsAndCanBeRetried() {
        BookingDto b = bookingService.create(req(1, "fail@t.test"), null);
        var init = payments.initiate(b.reference(), "fail@t.test", "sandbox", "CARD", null, null);
        sandbox.complete(init.providerRef(), false);
        payments.verify(b.reference(), "fail@t.test");
        assertThat(tickets.findByBookingIdOrderByIdAsc(b.id())).isEmpty();
        assertThat(bookings.findByReference(b.reference()).orElseThrow().getStatus()).isEqualTo(BookingStatus.PENDING);
        var retry = payments.initiate(b.reference(), "fail@t.test", "sandbox", "CARD", null, null);
        assertThat(retry.paymentId()).isNotEqualTo(init.paymentId());
    }

    @Test
    void webhookWithBadSignatureIsRejected() {
        assertThatThrownBy(() -> payments.webhook("sandbox", "SBX-x", "SUCCESSFUL", "10", "deadbeef")).isInstanceOf(ApiException.class);
    }

    @Test
    void expiredReservationReleasesInventory() {
        BookingDto b = bookingService.create(req(5, "exp@t.test"), null);
        Booking saved = bookings.findById(b.id()).orElseThrow();
        saved.setExpiresAt(Instant.now().minusSeconds(5));
        bookings.save(saved);
        bookingService.expire(b.id());
        assertThat(bookings.findById(b.id()).orElseThrow().getStatus()).isEqualTo(BookingStatus.EXPIRED);
        assertThat(bookingService.create(req(5, "again@t.test"), null).status()).isEqualTo(BookingStatus.PENDING);
    }

    @Test
    void ticketCanOnlyBeCheckedInOnceAndOnlyByAssignedStaff() throws Exception {
        BookingDto b = bookingService.create(req(1, "door@t.test"), null);
        var init = payments.initiate(b.reference(), "door@t.test", "sandbox", "CARD", null, null);
        sandbox.complete(init.providerRef(), true);
        payments.verify(b.reference(), "door@t.test");
        String code = tickets.findByBookingIdOrderByIdAsc(b.id()).get(0).getCode();
        AuthUser staffUser = new AuthUser(staff.getId(), staff.getEmail(), Role.STAFF);

        ExecutorService pool = Executors.newFixedThreadPool(8);
        List<Future<CheckInService.Outcome>> r = new ArrayList<>();
        for (int i = 0; i < 8; i++) r.add(pool.submit(() -> checkIn.validate(code, event.getId(), staffUser)));
        long successes = 0;
        for (var f : r) if (f.get(30, TimeUnit.SECONDS).success()) successes++;
        pool.shutdown();
        assertThat(successes).isEqualTo(1);

        AuthUser stranger = new AuthUser(user("x" + UUID.randomUUID() + "@t.test", Role.STAFF).getId(), "x", Role.STAFF);
        assertThatThrownBy(() -> checkIn.validate(code, event.getId(), stranger)).isInstanceOf(ApiException.class);
    }

    @Test
    void cancelledAndRefundedBookingTicketsAreRejectedAtTheDoor() {
        BookingDto b = bookingService.create(req(1, "ref@t.test"), null);
        var init = payments.initiate(b.reference(), "ref@t.test", "sandbox", "CARD", null, null);
        sandbox.complete(init.providerRef(), true);
        payments.verify(b.reference(), "ref@t.test");
        String code = tickets.findByBookingIdOrderByIdAsc(b.id()).get(0).getCode();
        cancellation.cancel(b.id(), "test", organizer.getId(), false);
        Booking saved = bookings.findById(b.id()).orElseThrow();
        assertThat(saved.getStatus()).isEqualTo(BookingStatus.REFUNDED);
        var out = checkIn.validate(code, event.getId(), new AuthUser(staff.getId(), staff.getEmail(), Role.STAFF));
        assertThat(out.success()).isFalse();
        assertThat(out.result()).isEqualTo(CheckInService.Result.CANCELLED);
    }
}
