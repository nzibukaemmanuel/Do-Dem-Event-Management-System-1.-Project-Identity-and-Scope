package com.dodem.notifications;

import com.dodem.messaging.Message;
import com.dodem.messaging.MessageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Slf4j
@Service
@RequiredArgsConstructor
public class NotificationService {
    private final NotificationRepository notifications;
    private final MessageRepository messages;
    private final Mailer mailer;
    private final SmsSender sms;
    private final NotificationBus bus;

    /**
     * Notifies a registered user (bell + inbox) and/or an email address / phone.
     * Delivery failures on external channels never break the business transaction.
     */
    @Transactional
    public void notify(Long userId, String email, String phone, String type, String title, String body) {
        if (userId != null) {
            Notification n = new Notification();
            n.setUserId(userId); n.setType(type); n.setTitle(title); n.setBody(body);
            notifications.save(n);
            pushAfterCommit(userId, n);
            Message m = new Message();
            m.setRecipientId(userId); m.setSenderName("Do-Dem"); m.setSubject(title); m.setBody(body == null ? "" : body);
            messages.save(m);
        }
        try { if (email != null && !email.isBlank()) mailer.send(email, title, body); }
        catch (RuntimeException e) { log.warn("Email delivery failed: {}", e.getMessage()); }
        try { if (phone != null && !phone.isBlank()) sms.send(phone, title); }
        catch (RuntimeException e) { log.warn("SMS delivery failed: {}", e.getMessage()); }
    }

    /** Live push only once the row is committed, so clients never refetch before it is visible. */
    private void pushAfterCommit(Long userId, Notification n) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { bus.publish(new NotificationStream.Event(userId, n.getId(), n.getType(), n.getTitle())); }
            });
        } else bus.publish(new NotificationStream.Event(userId, n.getId(), n.getType(), n.getTitle()));
    }
}
