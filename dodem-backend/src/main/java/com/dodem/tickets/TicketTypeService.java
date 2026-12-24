package com.dodem.tickets;

import com.dodem.common.ApiException;
import com.dodem.common.AuditService;
import com.dodem.events.Event;
import com.dodem.events.EventService;
import com.dodem.security.AuthUser;
import com.dodem.tickets.TicketDtos.*;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class TicketTypeService {
    private final TicketTypeRepository types;
    private final EventService events;
    private final InventoryService inventory;
    private final AuditService audit;

    @Transactional(readOnly = true)
    public List<TicketTypeDto> list(Long eventId, AuthUser u) {
        events.requireOwned(eventId, u);
        return inventory.dtos(types.findByEventIdOrderByPriceAsc(eventId));
    }

    public TicketTypeDto create(Long eventId, AuthUser u, TicketTypeRequest r) {
        Event e = events.requireOwned(eventId, u);
        if (types.existsByEventIdAndNameIgnoreCase(eventId, r.name().trim())) throw ApiException.conflict("A ticket type with this name already exists");
        TicketType t = new TicketType();
        t.setEvent(e);
        fill(t, r, e, 0);
        if (types.totalQuantityForEvent(eventId) + t.getTotalQuantity() > e.getCapacity())
            throw ApiException.badRequest("Total ticket quantity would exceed the event capacity of " + e.getCapacity());
        types.save(t);
        audit.log(u.id(), "TICKET_TYPE_CREATED", "TicketType", t.getId(), t.getName());
        return inventory.dtos(List.of(t)).get(0);
    }

    public TicketTypeDto update(Long id, AuthUser u, TicketTypeRequest r) {
        TicketType t = types.findById(id).orElseThrow(() -> ApiException.notFound("Ticket type"));
        Event e = events.requireOwned(t.getEvent().getId(), u);
        long held = inventory.counts(List.of(id)).get(id).held();
        long othersTotal = types.totalQuantityForEvent(e.getId()) - t.getTotalQuantity();
        if (othersTotal + r.totalQuantity() > e.getCapacity())
            throw ApiException.badRequest("Total ticket quantity would exceed the event capacity of " + e.getCapacity());
        fill(t, r, e, held);
        audit.log(u.id(), "TICKET_TYPE_UPDATED", "TicketType", id, null);
        return inventory.dtos(List.of(t)).get(0);
    }

    public TicketTypeDto setActive(Long id, AuthUser u, boolean active) {
        TicketType t = types.findById(id).orElseThrow(() -> ApiException.notFound("Ticket type"));
        events.requireOwned(t.getEvent().getId(), u);
        t.setActive(active);
        audit.log(u.id(), active ? "TICKET_SALES_ACTIVATED" : "TICKET_SALES_DEACTIVATED", "TicketType", id, null);
        return inventory.dtos(List.of(t)).get(0);
    }

    public void delete(Long id, AuthUser u) {
        TicketType t = types.findById(id).orElseThrow(() -> ApiException.notFound("Ticket type"));
        events.requireOwned(t.getEvent().getId(), u);
        if (inventory.counts(List.of(id)).get(id).held() > 0) throw ApiException.conflict("Tickets of this type are sold or reserved; deactivate it instead");
        try { types.delete(t); types.flush(); }
        catch (DataIntegrityViolationException ex) { throw ApiException.conflict("This ticket type has booking history; deactivate it instead"); }
        audit.log(u.id(), "TICKET_TYPE_DELETED", "TicketType", id, t.getName());
    }

    private void fill(TicketType t, TicketTypeRequest r, Event e, long held) {
        if (r.totalQuantity() < held) throw ApiException.badRequest("Quantity cannot be lower than tickets already sold or reserved (" + held + ")");
        if (r.salesStartAt() != null && r.salesEndAt() != null && !r.salesEndAt().isAfter(r.salesStartAt()))
            throw ApiException.badRequest("Sales end must be after sales start");
        if (r.salesEndAt() != null && r.salesEndAt().isAfter(e.getEndAt())) throw ApiException.badRequest("Ticket sales cannot end after the event ends");
        t.setName(r.name().trim()); t.setDescription(r.description()); t.setPrice(r.price());
        t.setTotalQuantity(r.totalQuantity()); t.setMaxPerBooking(Math.min(r.maxPerBooking(), r.totalQuantity()));
        t.setSalesStartAt(r.salesStartAt()); t.setSalesEndAt(r.salesEndAt());
        if (r.active() != null) t.setActive(r.active());
    }
}
