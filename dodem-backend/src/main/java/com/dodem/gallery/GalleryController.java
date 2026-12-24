package com.dodem.gallery;

import com.dodem.common.ApiException;
import com.dodem.common.AuditService;
import com.dodem.events.Event;
import com.dodem.events.EventDtos.EventDto;
import com.dodem.events.EventMapper;
import com.dodem.events.EventRepository;
import com.dodem.events.EventService;
import com.dodem.security.AuthUser;
import com.dodem.security.CurrentUser;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequiredArgsConstructor
public class GalleryController {
    public record ImageDto(Long id, Long eventId, String eventTitle, String url, String album, String caption, Instant createdAt) {}

    private final GalleryImageRepository images;
    private final EventRepository events;
    private final EventService eventService;
    private final EventMapper mapper;
    private final StorageService storage;
    private final AuditService audit;

    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    @GetMapping("/api/gallery") @Transactional(readOnly = true)
    public List<ImageDto> list(@RequestParam(required = false) Long eventId, @RequestParam(required = false) String album) {
        AuthUser u = CurrentUser.require();
        List<Event> mine = events.findAll((r, q, cb) -> u.isAdmin() ? cb.conjunction() : cb.equal(r.get("organizer").get("id"), u.id()));
        Map<Long, String> titles = mine.stream().collect(Collectors.toMap(Event::getId, Event::getTitle));
        if (eventId != null && !titles.containsKey(eventId)) throw ApiException.forbidden("You do not manage this event");
        List<Long> ids = eventId != null ? List.of(eventId) : mine.stream().map(Event::getId).toList();
        if (ids.isEmpty()) return List.of();
        return images.findByEventIdInOrderByIdDesc(ids).stream().filter(g -> album == null || album.isBlank() || album.equalsIgnoreCase(g.getAlbum()))
            .map(g -> new ImageDto(g.getId(), g.getEventId(), titles.get(g.getEventId()), g.getUrl(), g.getAlbum(), g.getCaption(), g.getCreatedAt())).toList();
    }

    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    @PostMapping(value = "/api/events/{eventId}/gallery", consumes = MediaType.MULTIPART_FORM_DATA_VALUE) @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public ImageDto upload(@PathVariable Long eventId, @RequestParam("file") MultipartFile file,
                           @RequestParam(required = false) String album, @RequestParam(required = false) String caption) {
        AuthUser u = CurrentUser.require();
        Event e = eventService.requireOwned(eventId, u);
        GalleryImage g = new GalleryImage();
        g.setEventId(eventId); g.setUrl("/api/files/" + storage.saveImage(file));
        g.setAlbum(album == null || album.isBlank() ? "General" : album.trim()); g.setCaption(caption);
        images.save(g);
        audit.log(u.id(), "GALLERY_UPLOAD", "GalleryImage", g.getId(), null);
        return new ImageDto(g.getId(), eventId, e.getTitle(), g.getUrl(), g.getAlbum(), g.getCaption(), g.getCreatedAt());
    }

    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    @DeleteMapping("/api/gallery/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    public void delete(@PathVariable Long id) {
        AuthUser u = CurrentUser.require();
        GalleryImage g = images.findById(id).orElseThrow(() -> ApiException.notFound("Image"));
        eventService.requireOwned(g.getEventId(), u);
        images.delete(g);
        storage.deleteByUrl(g.getUrl());
        audit.log(u.id(), "GALLERY_DELETE", "GalleryImage", id, null);
    }

    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    @PostMapping(value = "/api/events/{eventId}/banner", consumes = MediaType.MULTIPART_FORM_DATA_VALUE) @Transactional
    public EventDto banner(@PathVariable Long eventId, @RequestParam("file") MultipartFile file) {
        Event e = eventService.requireOwned(eventId, CurrentUser.require());
        e.setBannerUrl("/api/files/" + storage.saveImage(file));
        return mapper.detail(e);
    }

    /** Public, read-only. File names are random UUIDs; paths are confined to the upload directory. */
    @GetMapping("/api/files/{name:.+}")
    public ResponseEntity<Resource> file(@PathVariable String name) throws java.io.IOException {
        Path p = storage.resolve(name);
        String type = Files.probeContentType(p);
        MediaType mt = name.endsWith(".webp") ? MediaType.parseMediaType("image/webp") : type == null ? MediaType.APPLICATION_OCTET_STREAM : MediaType.parseMediaType(type);
        return ResponseEntity.ok().contentType(mt).header("X-Content-Type-Options", "nosniff")
            .cacheControl(CacheControl.maxAge(java.time.Duration.ofDays(7)).cachePublic()).body(new FileSystemResource(p));
    }
}
