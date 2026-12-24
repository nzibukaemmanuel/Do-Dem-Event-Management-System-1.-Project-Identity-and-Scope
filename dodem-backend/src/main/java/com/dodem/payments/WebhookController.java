package com.dodem.payments;

import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Gateway callback. Authenticated by HMAC signature; the gateway is then asked for the authoritative status. */
@RestController
@RequiredArgsConstructor
public class WebhookController {
    private final PaymentService payments;

    @PostMapping("/api/payments/webhook/{provider}")
    public ResponseEntity<Void> receive(@PathVariable String provider, @RequestBody Map<String, String> body,
                                        @RequestHeader(value = "X-Signature", required = false) String signature) {
        payments.webhook(provider, body.getOrDefault("providerRef", ""), body.getOrDefault("status", ""),
            body.getOrDefault("amount", ""), signature);
        return ResponseEntity.ok().build();
    }
}
