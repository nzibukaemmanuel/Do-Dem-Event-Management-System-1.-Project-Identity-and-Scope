package com.dodem.venues;

import com.dodem.security.Allow;
import com.dodem.common.ApiException;
import com.dodem.security.AuthUser;
import com.dodem.security.CurrentUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class VenueController {
    public record VenueDto(Long id, String name, String address, String city, String country, Integer capacity) {
        static VenueDto of(Venue v) { return new VenueDto(v.getId(), v.getName(), v.getAddress(), v.getCity(), v.getCountry(), v.getCapacity()); }
    }
    public record VenueRequest(@NotBlank @Size(max = 150) String name, @Size(max = 255) String address,
                               @NotBlank @Size(max = 100) String city, @Size(max = 100) String country,
                               @Positive Integer capacity) {}

    private final VenueRepository repo;

    @GetMapping("/api/public/venues")
    public List<VenueDto> list() { return repo.findAllByOrderByNameAsc().stream().map(VenueDto::of).toList(); }

    @PreAuthorize(Allow.EVENT_MANAGE)
    @PostMapping("/api/venues") @ResponseStatus(HttpStatus.CREATED) @Transactional
    public VenueDto create(@Valid @RequestBody VenueRequest r) {
        Venue v = new Venue();
        apply(v, r);
        v.setCreatedBy(CurrentUser.require().id());
        return VenueDto.of(repo.save(v));
    }

    @PreAuthorize(Allow.EVENT_MANAGE)
    @PutMapping("/api/venues/{id}") @Transactional
    public VenueDto update(@PathVariable Long id, @Valid @RequestBody VenueRequest r) {
        Venue v = repo.findById(id).orElseThrow(() -> ApiException.notFound("Venue"));
        assertCanEdit(v);
        apply(v, r);
        return VenueDto.of(v);
    }

    @PreAuthorize(Allow.EVENT_MANAGE)
    @DeleteMapping("/api/venues/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    public void delete(@PathVariable Long id) {
        Venue v = repo.findById(id).orElseThrow(() -> ApiException.notFound("Venue"));
        assertCanEdit(v);
        try { repo.delete(v); repo.flush(); }
        catch (DataIntegrityViolationException e) { throw ApiException.conflict("Venue is used by events and cannot be deleted"); }
    }

    private static void assertCanEdit(Venue v) {
        AuthUser u = CurrentUser.require();
        if (!u.isAdmin() && u.role() != com.dodem.users.Role.OPERATIONS && !u.id().equals(v.getCreatedBy())) throw ApiException.forbidden("You can only change venues you created");
    }

    private static void apply(Venue v, VenueRequest r) {
        v.setName(r.name().trim()); v.setAddress(r.address()); v.setCity(r.city().trim());
        v.setCountry(r.country()); v.setCapacity(r.capacity());
    }
}
