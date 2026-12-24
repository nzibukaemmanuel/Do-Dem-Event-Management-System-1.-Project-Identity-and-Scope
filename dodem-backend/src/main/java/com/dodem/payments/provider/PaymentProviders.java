package com.dodem.payments.provider;

import com.dodem.common.ApiException;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

@Component
public class PaymentProviders {
    private final Map<String, PaymentProvider> byId;

    public PaymentProviders(List<PaymentProvider> providers) {
        this.byId = providers.stream().collect(Collectors.toMap(PaymentProvider::id, Function.identity()));
    }

    public PaymentProvider get(String id) {
        PaymentProvider p = byId.get(id);
        if (p == null) throw ApiException.badRequest("Unknown payment provider");
        if (!p.configured()) throw ApiException.unavailable(p.label() + " is not available");
        return p;
    }

    public List<PaymentProvider> available() { return byId.values().stream().filter(PaymentProvider::configured).toList(); }

    /** For refunds/verification of an already-recorded payment, independent of current availability. */
    public PaymentProvider lookup(String id) {
        PaymentProvider p = byId.get(id);
        if (p == null) throw ApiException.badRequest("Unknown payment provider");
        return p;
    }
}
