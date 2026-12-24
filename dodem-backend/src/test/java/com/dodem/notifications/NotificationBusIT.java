package com.dodem.notifications;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;

import com.dodem.notifications.NotificationStream.Event;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;

/** Two "instances" (two buses on one Redis) must both see an event published by either. */
@SpringBootTest
@Import(com.dodem.TestcontainersConfigurationHolder.class)
class NotificationBusIT {
    @Autowired StringRedisTemplate redis;
    @Autowired RedisConnectionFactory factory;

    @Test
    void eventPublishedOnOneInstanceReachesEveryInstance() {
        NotificationStream a = mock(NotificationStream.class), b = mock(NotificationStream.class);
        NotificationBus busA = new NotificationBus(redis, factory, a), busB = new NotificationBus(redis, factory, b);
        busA.subscribe(); busB.subscribe();
        try {
            Event ev = new Event(42L, 7L, "NEW_BOOKING", "New booking");
            busA.publish(ev);
            verify(a, timeout(5000)).deliver(ev);
            verify(b, timeout(5000)).deliver(ev);
        } finally { busA.close(); busB.close(); }
    }

    @Test
    void malformedMessagesAreIgnored() throws Exception {
        NotificationStream s = mock(NotificationStream.class);
        NotificationBus bus = new NotificationBus(redis, factory, s);
        bus.subscribe();
        try {
            redis.convertAndSend(NotificationBus.CHANNEL, "not json");
            Thread.sleep(500);
            verify(s, never()).deliver(any());
        } finally { bus.close(); }
    }
}
