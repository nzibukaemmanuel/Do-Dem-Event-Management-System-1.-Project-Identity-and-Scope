package com.dodem.financials;

import com.dodem.payments.Payment;
import java.math.BigDecimal;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class FinancialService {
    private final FinancialTransactionRepository repo;

    public FinancialTransaction record(TxType type, Long eventId, Payment payment, BigDecimal amount, String description) {
        FinancialTransaction t = new FinancialTransaction();
        t.setType(type); t.setEventId(eventId); t.setPaymentId(payment == null ? null : payment.getId());
        t.setAmount(amount); t.setDescription(description);
        return repo.save(t);
    }
}
