package com.dodem.common;

import io.micrometer.core.instrument.MeterRegistry;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Persists an audit trail for critical operations. Joins the caller's transaction. */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuditService {
    private final JdbcTemplate jdbc;
    private final MeterRegistry meters;

    public void log(Long actorId, String action, String entity, Object entityId, String detail) {
        // one counter per audited action (a small fixed set), exported to Prometheus as dodem_business_events_total{action=...}
        meters.counter("dodem.business.events", "action", action).increment();
        log.info("AUDIT actor={} action={} entity={}#{} {}", actorId, action, entity, entityId, detail == null ? "" : detail);
        jdbc.update("INSERT INTO audit_log (actor_id, action, entity, entity_id, detail) VALUES (?,?,?,?,?)",
            actorId, action, entity, entityId == null ? null : String.valueOf(entityId),
            detail == null ? null : detail.substring(0, Math.min(detail.length(), 500)));
    }
}
