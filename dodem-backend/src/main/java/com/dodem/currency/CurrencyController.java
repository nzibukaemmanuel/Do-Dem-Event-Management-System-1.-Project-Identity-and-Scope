package com.dodem.currency;

import com.dodem.security.Allow;
import com.dodem.security.CurrentUser;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/currencies")
@RequiredArgsConstructor
public class CurrencyController {
    public record RateDto(String currency, BigDecimal rateToBase, Instant updatedAt, boolean autoUpdate, String source) {}
    public record Overview(String base, List<RateDto> rates, boolean feedEnabled) {}
    public record RateRequest(@NotNull BigDecimal rateToBase, Boolean autoUpdate) {}

    private final CurrencyService currencies;
    private final RateFeed feed;

    /** Everyone signed in can read the rates; organizers need them to pick an event currency. */
    @GetMapping
    public Overview overview() {
        return new Overview(currencies.base(), currencies.all().stream().map(CurrencyController::dto).toList(), feed.enabled());
    }

    @PutMapping("/{code}") @PreAuthorize(Allow.CURRENCY)
    public RateDto set(@PathVariable String code, @RequestBody RateRequest r) {
        return dto(currencies.setRate(code, r.rateToBase(), CurrentUser.require().id(), r.autoUpdate()));
    }

    /** Runs the feed now (admin). Only currencies switched to automatic are touched. */
    @PostMapping("/refresh") @PreAuthorize(Allow.CURRENCY)
    public RateFeed.Result refresh() { return feed.refresh(); }

    @DeleteMapping("/{code}") @PreAuthorize(Allow.CURRENCY)
    public ResponseEntity<Void> remove(@PathVariable String code) {
        currencies.remove(code);
        return ResponseEntity.noContent().build();
    }

    private static RateDto dto(ExchangeRate r) { return new RateDto(r.getCurrency(), r.getRateToBase(), r.getUpdatedAt(), r.isAutoUpdate(), r.getSource()); }
}
