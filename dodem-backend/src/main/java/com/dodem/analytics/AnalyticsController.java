package com.dodem.analytics;

import com.dodem.events.EventDtos.EventDto;
import com.dodem.security.CurrentUser;
import java.time.LocalDate;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/analytics")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
public class AnalyticsController {
    private final AnalyticsService service;

    @GetMapping("/overview")
    public AnalyticsService.Overview overview() { return service.overview(CurrentUser.require()); }

    @GetMapping("/ticket-sales")
    public AnalyticsService.TicketSales ticketSales(@RequestParam(defaultValue = "month") String period) {
        return service.ticketSales(CurrentUser.require(), period);
    }

    @GetMapping("/revenue")
    public AnalyticsService.RevenueSeries revenue(@RequestParam(defaultValue = "8") int months,
                                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                                  @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return service.revenue(CurrentUser.require(), months, from, to);
    }

    @GetMapping("/popular")
    public List<AnalyticsService.Popular> popular() { return service.popular(CurrentUser.require()); }

    @GetMapping("/upcoming-event")
    public EventDto upcoming() { return service.upcomingEvent(CurrentUser.require()); }
}
