package com.dodem.clients;

import com.dodem.clients.ClientDtos.*;
import com.dodem.security.CurrentUser;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/admin/clients")
public class ClientController {
    private final ClientService service;

    @GetMapping public List<ClientDto> list() { return service.list(); }

    @GetMapping("/{userId}") public ClientDto get(@PathVariable Long userId) { return service.get(userId); }

    @GetMapping("/{userId}/events")
    public List<ClientEventDto> events(@PathVariable Long userId) { return service.events(CurrentUser.require(), userId); }

    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    public CreatedClient create(@Valid @RequestBody CreateClientRequest r) { return service.create(CurrentUser.require(), r); }

    @PutMapping("/{userId}")
    public ClientDto update(@PathVariable Long userId, @Valid @RequestBody UpdateClientRequest r) {
        return service.update(CurrentUser.require(), userId, r);
    }
}
