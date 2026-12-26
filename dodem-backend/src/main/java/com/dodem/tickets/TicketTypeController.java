package com.dodem.tickets;

import com.dodem.security.Allow;
import com.dodem.security.CurrentUser;
import com.dodem.tickets.TicketDtos.*;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
@PreAuthorize(Allow.EVENT_MANAGE)
public class TicketTypeController {
    private final TicketTypeService service;

    @PreAuthorize(Allow.EVENT_VIEW)
    @GetMapping("/api/events/{eventId}/ticket-types")
    public List<TicketTypeDto> list(@PathVariable Long eventId) { return service.list(eventId, CurrentUser.require()); }

    @PostMapping("/api/events/{eventId}/ticket-types") @ResponseStatus(HttpStatus.CREATED)
    public TicketTypeDto create(@PathVariable Long eventId, @Valid @RequestBody TicketTypeRequest r) {
        return service.create(eventId, CurrentUser.require(), r);
    }

    @PutMapping("/api/ticket-types/{id}")
    public TicketTypeDto update(@PathVariable Long id, @Valid @RequestBody TicketTypeRequest r) {
        return service.update(id, CurrentUser.require(), r);
    }

    @PatchMapping("/api/ticket-types/{id}/active")
    public TicketTypeDto active(@PathVariable Long id, @RequestBody Map<String, Boolean> body) {
        return service.setActive(id, CurrentUser.require(), Boolean.TRUE.equals(body.get("active")));
    }

    @DeleteMapping("/api/ticket-types/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) { service.delete(id, CurrentUser.require()); }
}
