package com.dodem.messaging;

import com.dodem.common.ApiException;
import com.dodem.common.PageDto;
import com.dodem.security.CurrentUser;
import java.time.Instant;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/inbox")
@RequiredArgsConstructor
public class InboxController {
    public record MessageDto(Long id, String sender, String subject, String body, boolean read, Instant createdAt) {
        static MessageDto of(Message m) { return new MessageDto(m.getId(), m.getSenderName(), m.getSubject(), m.getBody(), m.isRead(), m.getCreatedAt()); }
    }
    private final MessageRepository repo;

    @GetMapping @Transactional(readOnly = true)
    public PageDto<MessageDto> list(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "false") boolean unread,
                                    @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return PageDto.of(repo.search(CurrentUser.require().id(), q.trim().toLowerCase(), unread,
            PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), 100))).map(MessageDto::of));
    }

    @GetMapping("/unread-count")
    public Map<String, Long> unread() { return Map.of("count", repo.countByRecipientIdAndReadFalse(CurrentUser.require().id())); }

    @GetMapping("/{id}") @Transactional
    public MessageDto open(@PathVariable Long id) {
        Message m = mine(id);
        m.setRead(true);
        return MessageDto.of(m);
    }

    @PostMapping("/{id}/read") @Transactional
    public MessageDto markRead(@PathVariable Long id) { Message m = mine(id); m.setRead(true); return MessageDto.of(m); }

    @PostMapping("/{id}/unread") @Transactional
    public MessageDto markUnread(@PathVariable Long id) { Message m = mine(id); m.setRead(false); return MessageDto.of(m); }

    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) @Transactional
    public void delete(@PathVariable Long id) { repo.delete(mine(id)); }

    private Message mine(Long id) {
        return repo.findById(id).filter(m -> m.getRecipientId().equals(CurrentUser.require().id()))
            .orElseThrow(() -> ApiException.notFound("Message"));
    }
}
