package com.dodem.payments;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PaymentRepository extends JpaRepository<Payment, Long>, JpaSpecificationExecutor<Payment> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Payment p where p.id = :id")
    Optional<Payment> findByIdForUpdate(@Param("id") Long id);

    Optional<Payment> findByProviderAndProviderRef(String provider, String providerRef);
    List<Payment> findByBookingIdOrderByIdDesc(Long bookingId);
    Optional<Payment> findFirstByBookingIdAndProviderAndStatusOrderByIdDesc(Long bookingId, String provider, PaymentStatus status);
    Optional<Payment> findFirstByBookingIdAndStatusOrderByIdDesc(Long bookingId, PaymentStatus status);
    Optional<Payment> findByIdempotencyKey(String key);
}
