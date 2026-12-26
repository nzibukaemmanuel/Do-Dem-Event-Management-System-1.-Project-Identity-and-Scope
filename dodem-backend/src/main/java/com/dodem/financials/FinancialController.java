package com.dodem.financials;

import com.dodem.security.Allow;
import com.dodem.common.ApiException;
import com.dodem.common.AuditService;
import com.dodem.common.Csv;
import com.dodem.common.PageDto;
import com.dodem.events.Event;
import com.dodem.events.EventRepository;
import com.dodem.payments.PaymentRepository;
import com.dodem.payments.PaymentStatus;
import com.dodem.security.AuthUser;
import com.dodem.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/financials")
@RequiredArgsConstructor
@PreAuthorize(Allow.MONEY)
public class FinancialController {
    public record Money(String label, Long id, BigDecimal amount) {}
    public record Summary(BigDecimal totalRevenue, BigDecimal totalRefunds, BigDecimal totalExpenses, BigDecimal netRevenue, BigDecimal netProfit,
                          BigDecimal ticketRevenue, BigDecimal pendingPayments, long successfulPayments, BigDecimal successfulAmount,
                          List<Money> revenuePerEvent, List<Money> revenuePerMonth, String currency) {}
    public record TxDto(Long id, TxType type, BigDecimal amount, String description, Long eventId, String eventTitle, Instant occurredAt,
                         String currency, BigDecimal baseAmount) {}
    public record ExpenseRequest(Long eventId, @NotNull @DecimalMin("0.01") @Digits(integer = 10, fraction = 2) BigDecimal amount,
                                 @NotBlank @Size(max = 255) String description, LocalDate date) {}

    private final FinancialTransactionRepository txs;
    private final EventRepository events;
    private final PaymentRepository payments;
    private final AuditService audit;
    private final com.dodem.config.AppProperties props;
    private final com.dodem.currency.CurrencyService currencies;

    @GetMapping("/summary") @Transactional(readOnly = true)
    public Summary summary(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                           @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                           @RequestParam(required = false) Long eventId) {
        AuthUser u = CurrentUser.require();
        List<FinancialTransaction> list = load(u, from, to, eventId, null);
        BigDecimal rev = sum(list, TxType.REVENUE), ref = sum(list, TxType.REFUND), exp = sum(list, TxType.EXPENSE);
        Map<Long, String> titles = titles(list);
        List<Money> perEvent = list.stream().filter(t -> t.getEventId() != null && t.getType() != TxType.EXPENSE)
            .collect(Collectors.groupingBy(FinancialTransaction::getEventId, Collectors.reducing(BigDecimal.ZERO,
                t -> t.getType() == TxType.REVENUE ? t.baseAmount() : t.baseAmount().negate(), BigDecimal::add)))
            .entrySet().stream().map(en -> new Money(titles.getOrDefault(en.getKey(), "Event " + en.getKey()), en.getKey(), en.getValue()))
            .sorted(Comparator.comparing(Money::amount).reversed()).toList();
        TreeMap<String, BigDecimal> months = new TreeMap<>();
        for (FinancialTransaction t : list) {
            if (t.getType() == TxType.EXPENSE) continue;
            String k = YearMonth.from(t.getOccurredAt().atZone(ZoneOffset.UTC)).toString();
            months.merge(k, t.getType() == TxType.REVENUE ? t.baseAmount() : t.baseAmount().negate(), BigDecimal::add);
        }
        var paySpec = payments.findAll((r, q, cb) -> cb.and(
            u.seesAllEvents() ? cb.conjunction() : cb.equal(r.get("booking").get("event").get("organizer").get("id"), u.id()),
            eventId == null ? cb.conjunction() : cb.equal(r.get("booking").get("event").get("id"), eventId)));
        BigDecimal pending = paySpec.stream().filter(p -> p.getStatus() == PaymentStatus.PENDING
            && p.getBooking().getStatus() == com.dodem.bookings.BookingStatus.PENDING).map(FinancialController::baseOf).reduce(BigDecimal.ZERO, BigDecimal::add);
        List<com.dodem.payments.Payment> ok = paySpec.stream().filter(p -> p.getStatus() == PaymentStatus.SUCCESSFUL
            || p.getStatus() == PaymentStatus.PARTIALLY_REFUNDED || p.getStatus() == PaymentStatus.REFUNDED).toList();
        return new Summary(rev, ref, exp, rev.subtract(ref), rev.subtract(ref).subtract(exp), rev, pending, ok.size(),
            ok.stream().map(FinancialController::baseOf).reduce(BigDecimal.ZERO, BigDecimal::add), perEvent,
            months.entrySet().stream().map(en -> new Money(en.getKey(), null, en.getValue())).toList(), props.booking().currency());
    }

    @GetMapping("/transactions") @Transactional(readOnly = true)
    public PageDto<TxDto> transactions(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                       @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                       @RequestParam(required = false) Long eventId, @RequestParam(required = false) TxType type,
                                       @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        List<FinancialTransaction> list = load(CurrentUser.require(), from, to, eventId, type);
        Map<Long, String> titles = titles(list);
        int s = Math.min(Math.max(size, 1), 100), p = Math.max(page, 0);
        List<TxDto> all = list.stream().map(t -> dto(t, titles)).toList();
        List<TxDto> slice = all.subList(Math.min(p * s, all.size()), Math.min(p * s + s, all.size()));
        return PageDto.of(new PageImpl<>(slice, PageRequest.of(p, s), all.size()));
    }

    @GetMapping("/export") @Transactional(readOnly = true)
    public ResponseEntity<byte[]> export(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                         @RequestParam(required = false) Long eventId, @RequestParam(required = false) TxType type) {
        List<FinancialTransaction> list = load(CurrentUser.require(), from, to, eventId, type);
        Map<Long, String> titles = titles(list);
        return Csv.response("transactions.csv", List.of("Date", "Type", "Event", "Description", "Amount", "Currency", "Amount (" + currencies.base() + ")"),
            list.stream().map(t -> List.<Object>of(t.getOccurredAt(), t.getType(), titles.getOrDefault(t.getEventId(), ""),
                t.getDescription() == null ? "" : t.getDescription(), t.getAmount(),
                t.getCurrency() == null ? currencies.base() : t.getCurrency(), t.baseAmount())).toList());
    }

    @PostMapping("/expenses") @ResponseStatus(HttpStatus.CREATED) @Transactional
    public TxDto addExpense(@Valid @RequestBody ExpenseRequest r) {
        AuthUser u = CurrentUser.require();
        if (r.eventId() != null) {
            Event e = events.findById(r.eventId()).orElseThrow(() -> ApiException.notFound("Event"));
            if (!u.seesAllEvents() && !e.getOrganizer().getId().equals(u.id())) throw ApiException.forbidden("You do not manage this event");
        } else if (!u.seesAllEvents()) throw ApiException.badRequest("Select the event this expense belongs to");
        FinancialTransaction t = new FinancialTransaction();
        if (r.eventId() != null) {   // an event's expenses are entered in the event's own currency
            String cur = currencies.effective(events.findById(r.eventId()).orElseThrow().getCurrency());
            t.setCurrency(cur); t.setExchangeRate(currencies.rateToBase(cur));
        }
        t.setType(TxType.EXPENSE); t.setEventId(r.eventId()); t.setAmount(r.amount()); t.setDescription(r.description().trim());
        if (r.date() != null) t.setOccurredAt(r.date().atStartOfDay().toInstant(ZoneOffset.UTC));
        txs.save(t);
        audit.log(u.id(), "EXPENSE_ADDED", "FinancialTransaction", t.getId(), r.amount().toPlainString());
        return dto(t, titles(List.of(t)));
    }

    @DeleteMapping("/expenses/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    public void deleteExpense(@PathVariable Long id) {
        AuthUser u = CurrentUser.require();
        FinancialTransaction t = txs.findById(id).filter(x -> x.getType() == TxType.EXPENSE).orElseThrow(() -> ApiException.notFound("Expense"));
        if (!u.seesAllEvents()) {
            Event e = t.getEventId() == null ? null : events.findById(t.getEventId()).orElse(null);
            if (e == null || !e.getOrganizer().getId().equals(u.id())) throw ApiException.forbidden("You do not manage this expense");
        }
        txs.delete(t);
        audit.log(u.id(), "EXPENSE_DELETED", "FinancialTransaction", id, null);
    }

    private List<FinancialTransaction> load(AuthUser u, LocalDate from, LocalDate to, Long eventId, TxType type) {
        Instant f = (from == null ? LocalDate.of(2000, 1, 1) : from).atStartOfDay().toInstant(ZoneOffset.UTC);
        Instant t = (to == null ? LocalDate.now().plusYears(5) : to.plusDays(1)).atStartOfDay().toInstant(ZoneOffset.UTC);
        List<FinancialTransaction> list = u.seesAllEvents() ? txs.inRangeAll(f, t) : txs.inRangeForOrganizer(u.id(), f, t);
        return list.stream().filter(x -> eventId == null || eventId.equals(x.getEventId())).filter(x -> type == null || x.getType() == type)
            .sorted(Comparator.comparing(FinancialTransaction::getOccurredAt).reversed()).toList();
    }

    private Map<Long, String> titles(List<FinancialTransaction> list) {
        Set<Long> ids = list.stream().map(FinancialTransaction::getEventId).filter(Objects::nonNull).collect(Collectors.toSet());
        return events.findAllById(ids).stream().collect(Collectors.toMap(Event::getId, Event::getTitle));
    }

    private TxDto dto(FinancialTransaction t, Map<Long, String> titles) {
        return new TxDto(t.getId(), t.getType(), t.getAmount(), t.getDescription(), t.getEventId(), titles.get(t.getEventId()), t.getOccurredAt(),
            t.getCurrency() == null ? currencies.base() : t.getCurrency(), t.baseAmount());
    }

    private static BigDecimal sum(List<FinancialTransaction> list, TxType type) {
        return list.stream().filter(t -> t.getType() == type).map(FinancialTransaction::baseAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /** A payment's amount in the base currency, at the rate frozen on its booking. */
    private static BigDecimal baseOf(com.dodem.payments.Payment p) {
        return com.dodem.currency.CurrencyService.toBase(p.getAmount(), p.getBooking().getExchangeRate());
    }
}
