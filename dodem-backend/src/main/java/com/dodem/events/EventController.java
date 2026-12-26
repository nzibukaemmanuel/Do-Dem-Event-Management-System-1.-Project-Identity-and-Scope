package com.dodem.events;

import com.dodem.security.Allow;
import com.dodem.common.PageDto;
import com.dodem.events.EventDtos.*;
import com.dodem.security.CurrentUser;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class EventController {
    private final EventService service;

    // ----- organizer / admin -----
    @PreAuthorize(Allow.EVENT_VIEW)
    @GetMapping("/api/events")
    public PageDto<EventDto> list(@RequestParam(required = false) String q, @RequestParam(required = false) String status,
                                  @RequestParam(required = false) Long categoryId, @RequestParam(defaultValue = "0") int page,
                                  @RequestParam(defaultValue = "12") int size, @RequestParam(defaultValue = "startAt") String sort,
                                  @RequestParam(defaultValue = "false") boolean desc) {
        return service.search(CurrentUser.require(), q, status, categoryId, Math.max(page, 0), Math.max(size, 1), sort, desc);
    }

    @PreAuthorize(Allow.EVENT_VIEW)
    @GetMapping("/api/events/{id}")
    public EventDto get(@PathVariable Long id) { return service.get(id, CurrentUser.require()); }

    @PreAuthorize(Allow.EVENT_OWN)
    @PostMapping("/api/events") @ResponseStatus(HttpStatus.CREATED)
    public EventDto create(@Valid @RequestBody EventRequest r) { return service.create(CurrentUser.require(), r); }

    @PreAuthorize(Allow.EVENT_MANAGE)
    @PutMapping("/api/events/{id}")
    public EventDto update(@PathVariable Long id, @Valid @RequestBody EventRequest r) { return service.update(id, CurrentUser.require(), r); }

    @PreAuthorize(Allow.EVENT_MANAGE)
    @PostMapping("/api/events/{id}/publish")
    public EventDto publish(@PathVariable Long id) { return service.publish(id, CurrentUser.require()); }

    @PreAuthorize(Allow.EVENT_MANAGE)
    @PostMapping("/api/events/{id}/unpublish")
    public EventDto unpublish(@PathVariable Long id) { return service.unpublish(id, CurrentUser.require()); }

    @PreAuthorize(Allow.EVENT_OWN)
    @PostMapping("/api/events/{id}/cancel")
    public EventDto cancel(@PathVariable Long id, @RequestBody(required = false) Map<String, String> body) {
        return service.cancel(id, CurrentUser.require(), body == null ? null : body.get("reason"));
    }

    @PreAuthorize(Allow.EVENT_OWN)
    @PostMapping("/api/events/{id}/duplicate") @ResponseStatus(HttpStatus.CREATED)
    public EventDto duplicate(@PathVariable Long id) { return service.duplicate(id, CurrentUser.require()); }

    @PreAuthorize(Allow.EVENT_OWN)
    @DeleteMapping("/api/events/{id}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) { service.delete(id, CurrentUser.require()); }

    @PreAuthorize(Allow.EVENT_FEATURE)
    @PutMapping("/api/events/{id}/featured")
    public EventDto featured(@PathVariable Long id, @RequestBody FeaturedRequest r) {
        return service.setFeatured(id, CurrentUser.require(), r.featured());
    }

    // ----- staff -----
    @PreAuthorize(Allow.EVENT_MANAGE)
    @GetMapping("/api/events/{id}/staff")
    public List<StaffDto> staff(@PathVariable Long id) { return service.staff(id, CurrentUser.require()); }

    @PreAuthorize(Allow.EVENT_MANAGE)
    @PostMapping("/api/events/{id}/staff") @ResponseStatus(HttpStatus.CREATED)
    public StaffDto addStaff(@PathVariable Long id, @Valid @RequestBody StaffRequest r) { return service.addStaff(id, CurrentUser.require(), r); }

    @PreAuthorize(Allow.EVENT_MANAGE)
    @DeleteMapping("/api/events/{id}/staff/{userId}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeStaff(@PathVariable Long id, @PathVariable Long userId) { service.removeStaff(id, userId, CurrentUser.require()); }

    // ----- schedule activities -----
    @PreAuthorize(Allow.EVENT_MANAGE)
    @GetMapping("/api/events/{id}/activities")
    public List<ActivityDto> activities(@PathVariable Long id) { return service.activities(id, CurrentUser.require()); }

    @PreAuthorize(Allow.EVENT_MANAGE)
    @PostMapping("/api/events/{id}/activities") @ResponseStatus(HttpStatus.CREATED)
    public ActivityDto addActivity(@PathVariable Long id, @Valid @RequestBody ActivityRequest r) { return service.addActivity(id, CurrentUser.require(), r); }

    @PreAuthorize(Allow.EVENT_MANAGE)
    @PutMapping("/api/events/{id}/activities/{aid}")
    public ActivityDto updateActivity(@PathVariable Long id, @PathVariable Long aid, @Valid @RequestBody ActivityRequest r) {
        return service.updateActivity(id, aid, CurrentUser.require(), r);
    }

    @PreAuthorize(Allow.EVENT_MANAGE)
    @DeleteMapping("/api/events/{id}/activities/{aid}") @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteActivity(@PathVariable Long id, @PathVariable Long aid) { service.deleteActivity(id, aid, CurrentUser.require()); }

    // ----- public -----
    @GetMapping("/api/public/events")
    public PageDto<EventDto> publicList(@RequestParam(required = false) String q, @RequestParam(required = false) Long categoryId,
                                        @RequestParam(required = false) String location,
                                        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                                        @RequestParam(required = false) Boolean featured,
                                        @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "12") int size,
                                        @RequestParam(defaultValue = "date") String sort) {
        return service.publicSearch(q, categoryId, location, date, featured, Math.max(page, 0), Math.max(size, 1), sort);
    }

    @GetMapping("/api/public/events/{id}")
    public EventDto publicGet(@PathVariable Long id) { return service.publicDetail(id); }
}
