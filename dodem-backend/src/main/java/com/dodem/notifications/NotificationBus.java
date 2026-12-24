package com.dodem.notifications;

import com.dodem.notifications.NotificationStream.Event;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Fans notification events out to every backend instance through Redis pub/sub, so a user's open stream
 * receives them whichever instance raised the notification. If Redis is unreachable the event is delivered
 * to this instance's own streams only (the client's slow poll covers the rest).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class NotificationBus {
    static final String CHANNEL = "dodem:notifications";
    private static final JsonMapper JSON = JsonMapper.builder().build();

    private final StringRedisTemplate redis;
    private final RedisConnectionFactory connectionFactory;
    private final NotificationStream stream;
    private RedisMessageListenerContainer container;

    @PostConstruct
    void subscribe() {
        container = new RedisMessageListenerContainer();
        container.setConnectionFactory(connectionFactory);
        container.afterPropertiesSet();
        container.addMessageListener((message, pattern) -> {
            try { stream.deliver(JSON.readValue(new String(message.getBody(), java.nio.charset.StandardCharsets.UTF_8), Event.class)); }
            catch (RuntimeException e) { log.warn("Ignoring malformed notification message: {}", e.getMessage()); }
        }, new ChannelTopic(CHANNEL));
        container.start();
    }

    @PreDestroy
    void close() { try { if (container != null) container.destroy(); } catch (Exception e) { log.debug("listener container shutdown: {}", e.getMessage()); } }

    public void publish(Event e) {
        try { redis.convertAndSend(CHANNEL, JSON.writeValueAsString(e)); }
        catch (RuntimeException ex) {
            log.warn("Redis unavailable, delivering notification locally only: {}", ex.getMessage());
            stream.deliver(e);
        }
    }
}
