package com.dodem.notifications;

import com.dodem.security.CurrentUser;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {
    public record NotificationDto(Long id, String type, String title, String body, boolean read, Instant createdAt) {}
    private final NotificationRepository repo;
    private final NotificationStream stream;

    @GetMapping
    public List<NotificationDto> list(@RequestParam(defaultValue = "20") int size) {
        return repo.findByUserIdOrderByIdDesc(CurrentUser.require().id(), PageRequest.of(0, Math.min(size, 100))).stream()
            .map(n -> new NotificationDto(n.getId(), n.getType(), n.getTitle(), n.getBody(), n.isRead(), n.getCreatedAt())).toList();
    }

    /** Server-sent events: the client keeps one connection open and refetches when "notification" arrives. */
    @GetMapping(value = "/stream", produces = org.springframework.http.MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream() { return stream.subscribe(CurrentUser.require().id()); }

    @GetMapping("/unread-count")
    public Map<String, Long> unread() { return Map.of("count", repo.countByUserIdAndReadFalse(CurrentUser.require().id())); }

    @PostMapping("/{id}/read") @Transactional
    public ResponseEntity<Void> read(@PathVariable Long id) {
        repo.findById(id).filter(n -> n.getUserId().equals(CurrentUser.require().id())).ifPresent(n -> n.setRead(true));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/read-all") @Transactional
    public ResponseEntity<Void> readAll() {
        repo.findByUserIdAndReadFalse(CurrentUser.require().id()).forEach(n -> n.setRead(true));
        return ResponseEntity.noContent().build();
    }
}
