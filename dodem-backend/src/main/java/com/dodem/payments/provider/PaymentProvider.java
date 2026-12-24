package com.dodem.payments.provider;

import com.dodem.payments.PaymentStatus;
import java.math.BigDecimal;

/**
 * Port for a payment gateway. Implementations must be authoritative in {@link #verify}: the backend
 * never trusts a client-supplied or webhook-supplied status, it asks the gateway.
 */
public interface PaymentProvider {
    String id();
    String label();
    boolean configured();

    Initiation initiate(String reference, BigDecimal amount, String currency, String method, String customerPhone);
    Verification verify(String providerRef);
    void refund(String providerRef, BigDecimal amount);

    record Initiation(String providerRef, String instructions, String redirectUrl) {}
    record Verification(PaymentStatus status, BigDecimal amount) {}
}
