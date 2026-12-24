package com.dodem.config;

import java.math.BigDecimal;
import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("dodem")
public record AppProperties(Security security, Booking booking, Storage storage, Payments payments, Seed seed) {
    public record Security(String jwtSecret, Duration accessTokenTtl, Duration refreshTokenTtl, String allowedOrigins, RateLimit rateLimit) {}
    public record RateLimit(boolean enabled, int authPerMinute, int bookingPerMinute) {}
    public record Booking(Duration reservationTtl, BigDecimal serviceFeePercent, BigDecimal taxPercent,
                          Duration cancellationCutoff, String currency) {}
    public record Storage(String uploadDir, String type, S3 s3) {}
    public record S3(String bucket, String region, String endpoint, String accessKey, String secretKey, boolean pathStyle) {}
    public record Payments(String defaultProvider, String webhookSecret, boolean sandboxEnabled) {}
    public record Seed(boolean enabled) {}
}
