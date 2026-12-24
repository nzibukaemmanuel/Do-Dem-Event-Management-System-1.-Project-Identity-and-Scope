package com.dodem.notifications;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** Holds the open server-sent-event connections of this instance, keyed by user id. */
@Slf4j
@Component
public class NotificationStream {
    static final long TIMEOUT_MS = 30 * 60 * 1000L;   // clients reconnect transparently
    private final Map<Long, List<SseEmitter>> emitters = new ConcurrentHashMap<>();

    public SseEmitter subscribe(Long userId) {
        SseEmitter emitter = new SseEmitter(TIMEOUT_MS);
        emitters.computeIfAbsent(userId, k -> new CopyOnWriteArrayList<>()).add(emitter);
        Runnable cleanup = () -> remove(userId, emitter);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(e -> cleanup.run());
        try { emitter.send(SseEmitter.event().name("ready").data("ok")); }
        catch (IOException | IllegalStateException e) { cleanup.run(); }
        return emitter;
    }

    /** Pushes a "notification" event telling the user's open tabs to refresh their badge. */
    public void publish(Long userId, Notification n) {
        List<SseEmitter> list = emitters.get(userId);
        if (list == null) return;
        for (SseEmitter e : list) {
            try { e.send(SseEmitter.event().name("notification").data(Map.of("id", n.getId(), "type", n.getType(), "title", n.getTitle()))); }
            catch (IOException | IllegalStateException ex) { remove(userId, e); }
        }
    }

    /** Comments keep proxies from closing idle connections. */
    @Scheduled(fixedDelay = 25_000)
    void heartbeat() {
        emitters.forEach((uid, list) -> list.forEach(e -> {
            try { e.send(SseEmitter.event().comment("keep-alive")); }
            catch (IOException | IllegalStateException ex) { remove(uid, e); }
        }));
    }

    public int connections() { return emitters.values().stream().mapToInt(List::size).sum(); }

    private void remove(Long userId, SseEmitter e) {
        emitters.computeIfPresent(userId, (k, l) -> { l.remove(e); return l.isEmpty() ? null : l; });
    }
}
