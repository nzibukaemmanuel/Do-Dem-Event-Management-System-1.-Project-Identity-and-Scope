package com.dodem.payments.provider;

import com.dodem.common.ApiException;
import java.math.BigDecimal;
import org.springframework.stereotype.Component;

/**
 * Adapters for real gateways. They are registered so the payment architecture, configuration and
 * routing are in place, but report {@code configured() == false} until a concrete client is wired in
 * with merchant credentials. Customers are never offered a provider that is not configured.
 */
abstract class UnconfiguredGateway implements PaymentProvider {
    private final String id, label;
    UnconfiguredGateway(String id, String label) { this.id = id; this.label = label; }
    @Override public String id() { return id; }
    @Override public String label() { return label; }
    @Override public boolean configured() { return false; }
    private ApiException off() { return ApiException.unavailable(label + " is not configured on this server"); }
    @Override public Initiation initiate(String r, BigDecimal a, String c, String m, String p) { throw off(); }
    @Override public Verification verify(String ref) { throw off(); }
    @Override public void refund(String ref, BigDecimal a) { throw off(); }
}

@Component class MtnMomoProvider extends UnconfiguredGateway { MtnMomoProvider() { super("mtn-momo", "MTN Mobile Money"); } }
@Component class AirtelMoneyProvider extends UnconfiguredGateway { AirtelMoneyProvider() { super("airtel-money", "Airtel Money"); } }
@Component class CardProvider extends UnconfiguredGateway { CardProvider() { super("card", "Card payment"); } }
