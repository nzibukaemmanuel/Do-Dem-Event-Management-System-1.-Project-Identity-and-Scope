package com.dodem.analytics;

import com.dodem.config.AppProperties;
import com.dodem.events.Event;
import com.dodem.events.EventDtos.EventDto;
import com.dodem.events.EventMapper;
import com.dodem.events.EventRepository;
import com.dodem.events.EventStatus;
import com.dodem.financials.FinancialTransaction;
import com.dodem.financials.FinancialTransactionRepository;
import com.dodem.financials.TxType;
import com.dodem.security.AuthUser;
import com.dodem.tickets.InventoryService;
import com.dodem.tickets.TicketType;
import com.dodem.tickets.TicketTypeRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import java.math.BigDecimal;
import java.time.*;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Every number here is derived from transactional records at request time. Nothing is cached or hard-coded. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AnalyticsService {
    public record Overview(long upcomingEvents, long totalBookings, long ticketsSold) {}
    public record TicketSales(long total, long sold, long reserved, long available, String period) {}
    public record Point(String month, String label, BigDecimal revenue, BigDecimal profit) {}
    public record RevenueSeries(BigDecimal totalRevenue, BigDecimal totalProfit, String currency, List<Point> points) {}
    public record Popular(String category, long events, long ticketsSold, double percentage) {}

    private static final String CONFIRMED = "com.dodem.bookings.BookingStatus.CONFIRMED";

    private final EntityManager em;
    private final EventRepository events;
    private final EventMapper mapper;
    private final TicketTypeRepository types;
    private final InventoryService inventory;
    private final FinancialTransactionRepository txs;
    private final AppProperties props;

    public Overview overview(AuthUser u) {
        long upcoming = count("select count(e) from Event e where e.status = com.dodem.events.EventStatus.PUBLISHED and e.startAt > :now",
            "e.organizer.id", u, Map.of("now", Instant.now()));
        long bookings = count("select count(b) from Booking b where b.status = " + CONFIRMED, "b.event.organizer.id", u, Map.of());
        long tickets = count("select count(t) from Ticket t where t.status <> com.dodem.tickets.TicketStatus.CANCELLED", "t.event.organizer.id", u, Map.of());
        return new Overview(upcoming, bookings, tickets);
    }

    public TicketSales ticketSales(AuthUser u, String period) {
        int days = switch (period == null ? "" : period) { case "week" -> 7; case "year" -> 365; default -> 30; };
        Instant from = Instant.now().minus(Duration.ofDays(days));
        long sold = count("select count(t) from Ticket t where t.status <> com.dodem.tickets.TicketStatus.CANCELLED and t.booking.status = " + CONFIRMED
            + " and t.booking.createdAt >= :from", "t.event.organizer.id", u, Map.of("from", from));
        List<Event> live = events.findAll((r, q, cb) -> cb.and(cb.equal(r.get("status"), EventStatus.PUBLISHED), cb.greaterThan(r.get("endAt"), Instant.now()),
            u.isAdmin() ? cb.conjunction() : cb.equal(r.get("organizer").get("id"), u.id())));
        List<TicketType> all = live.stream().flatMap(e -> types.findByEventIdOrderByPriceAsc(e.getId()).stream()).filter(TicketType::isActive).toList();
        var counts = inventory.counts(all.stream().map(TicketType::getId).toList());
        long reserved = counts.values().stream().mapToLong(InventoryService.Counts::reserved).sum();
        long available = all.stream().mapToLong(t -> Math.max(0, t.getTotalQuantity() - counts.get(t.getId()).held())).sum();
        return new TicketSales(sold + reserved + available, sold, reserved, available, period);
    }

    public RevenueSeries revenue(AuthUser u, int months, LocalDate fromDate, LocalDate toDate) {
        YearMonth end = toDate != null ? YearMonth.from(toDate) : YearMonth.now(ZoneOffset.UTC);
        YearMonth start = fromDate != null ? YearMonth.from(fromDate) : end.minusMonths(Math.min(Math.max(months, 1), 36) - 1L);
        if (start.isAfter(end)) start = end;
        Instant f = start.atDay(1).atStartOfDay().toInstant(ZoneOffset.UTC), t = end.plusMonths(1).atDay(1).atStartOfDay().toInstant(ZoneOffset.UTC);
        List<FinancialTransaction> list = u.isAdmin() ? txs.inRangeAll(f, t) : txs.inRangeForOrganizer(u.id(), f, t);
        Map<YearMonth, BigDecimal[]> acc = new TreeMap<>();
        for (YearMonth m = start; !m.isAfter(end); m = m.plusMonths(1)) acc.put(m, new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
        for (FinancialTransaction x : list) {
            BigDecimal[] a = acc.get(YearMonth.from(x.getOccurredAt().atZone(ZoneOffset.UTC)));
            if (a == null) continue;
            switch (x.getType()) {
                case REVENUE -> { a[0] = a[0].add(x.baseAmount()); a[1] = a[1].add(x.baseAmount()); }
                case REFUND -> { a[0] = a[0].subtract(x.baseAmount()); a[1] = a[1].subtract(x.baseAmount()); }
                case EXPENSE -> a[1] = a[1].subtract(x.baseAmount());
            }
        }
        List<Point> pts = acc.entrySet().stream().map(en -> new Point(en.getKey().toString(),
            en.getKey().getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH), en.getValue()[0], en.getValue()[1])).toList();
        return new RevenueSeries(pts.stream().map(Point::revenue).reduce(BigDecimal.ZERO, BigDecimal::add),
            pts.stream().map(Point::profit).reduce(BigDecimal.ZERO, BigDecimal::add), props.booking().currency(), pts);
    }

    public List<Popular> popular(AuthUser u) {
        Map<String, Long> eventCount = new LinkedHashMap<>(), sold = new HashMap<>();
        for (Object[] r : rows("select e.category.name, count(e) from Event e where e.status <> com.dodem.events.EventStatus.DRAFT", "e.organizer.id", u,
            " group by e.category.name")) eventCount.put((String) r[0], (Long) r[1]);
        for (Object[] r : rows("select t.event.category.name, count(t) from Ticket t where t.status <> com.dodem.tickets.TicketStatus.CANCELLED",
            "t.event.organizer.id", u, " group by t.event.category.name")) sold.put((String) r[0], (Long) r[1]);
        long totalSold = sold.values().stream().mapToLong(Long::longValue).sum(), totalEvents = eventCount.values().stream().mapToLong(Long::longValue).sum();
        return eventCount.entrySet().stream().map(en -> {
            long s = sold.getOrDefault(en.getKey(), 0L);
            double pct = totalSold > 0 ? s * 100.0 / totalSold : totalEvents > 0 ? en.getValue() * 100.0 / totalEvents : 0;
            return new Popular(en.getKey(), en.getValue(), s, Math.round(pct * 10) / 10.0);
        }).sorted(Comparator.comparingLong(Popular::ticketsSold).reversed().thenComparing(Comparator.comparingLong(Popular::events).reversed())).toList();
    }

    public EventDto upcomingEvent(AuthUser u) {
        var page = events.findAll((r, q, cb) -> cb.and(cb.equal(r.get("status"), EventStatus.PUBLISHED), cb.greaterThan(r.get("startAt"), Instant.now()),
            u.isAdmin() ? cb.conjunction() : cb.equal(r.get("organizer").get("id"), u.id())), PageRequest.of(0, 1, Sort.by("startAt").ascending()));
        return page.isEmpty() ? null : mapper.detail(page.getContent().get(0));
    }

    // ---- helpers: append an organizer scope clause for non-admins ----
    private long count(String jpql, String scopePath, AuthUser u, Map<String, Object> params) {
        TypedQuery<Long> q = em.createQuery(jpql + (u.isAdmin() ? "" : " and " + scopePath + " = :oid"), Long.class);
        params.forEach(q::setParameter);
        if (!u.isAdmin()) q.setParameter("oid", u.id());
        return q.getSingleResult();
    }

    private List<Object[]> rows(String jpql, String scopePath, AuthUser u, String tail) {
        var q = em.createQuery(jpql + (u.isAdmin() ? "" : " and " + scopePath + " = :oid") + tail, Object[].class);
        if (!u.isAdmin()) q.setParameter("oid", u.id());
        return q.getResultList();
    }
}
