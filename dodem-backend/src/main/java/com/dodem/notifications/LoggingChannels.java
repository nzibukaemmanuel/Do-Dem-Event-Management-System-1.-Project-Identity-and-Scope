package com.dodem.notifications;

import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Default channels: no provider is assumed connected, so messages are logged (never silently dropped). */
@Slf4j
@Configuration
public class LoggingChannels {
    @Bean @ConditionalOnMissingBean(Mailer.class)
    Mailer loggingMailer() { return (to, subject, body) -> log.info("EMAIL to={} subject=\"{}\"", to, subject); }

    @Bean @ConditionalOnMissingBean(SmsSender.class)
    SmsSender loggingSms() { return (phone, msg) -> log.info("SMS to={} text=\"{}\"", phone, msg); }
}
