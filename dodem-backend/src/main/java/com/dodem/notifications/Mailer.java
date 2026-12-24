package com.dodem.notifications;

/** Outbound email port. Swap the implementation (SMTP, SES, SendGrid...) by defining another bean. */
public interface Mailer {
    void send(String to, String subject, String body);
}
