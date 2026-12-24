package com.dodem.checkin;

import com.dodem.checkin.CheckInService.*;
import com.dodem.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/checkin")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN','ORGANIZER','STAFF')")
public class CheckInController {
    public record ScanRequest(@NotNull Long eventId, @NotBlank String code) {}
    private final CheckInService service;

    @GetMapping("/events")
    public List<DoorEvent> events() { return service.myEvents(CurrentUser.require()); }

    @GetMapping("/events/{eventId}/stats")
    public Stats stats(@PathVariable Long eventId) { return service.stats(eventId, CurrentUser.require()); }

    @PostMapping("/validate")
    public Outcome validate(@Valid @RequestBody ScanRequest r) { return service.validate(r.code(), r.eventId(), CurrentUser.require()); }
}
