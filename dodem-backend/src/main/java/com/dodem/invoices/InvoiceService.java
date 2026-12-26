package com.dodem.invoices;

import com.dodem.bookings.Booking;
import com.dodem.bookings.BookingItem;
import com.dodem.common.ApiException;
import com.dodem.common.PageDto;
import com.dodem.payments.PaymentStatus;
import com.dodem.security.AuthUser;
import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import jakarta.persistence.criteria.Predicate;
import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class InvoiceService {
    public record LineDto(String description, int quantity, BigDecimal unitPrice, BigDecimal total) {}
    public record InvoiceDto(Long id, String number, LocalDate issueDate, LocalDate dueDate, BigDecimal subtotal, BigDecimal fees,
                             BigDecimal total, String currency, PaymentStatus paymentStatus, String bookingReference, Long bookingId,
                             String customerName, String customerEmail, Long eventId, String eventTitle, Instant eventStart,
                             List<LineDto> lines) {}

    private final InvoiceRepository invoices;

    /** One invoice per paid booking (idempotent). */
    public Invoice createFor(Booking b) {
        return invoices.findByBookingId(b.getId()).orElseGet(() -> {
            Invoice i = new Invoice();
            i.setNumber("INV-" + b.getReference());
            i.setBooking(b);
            i.setTotal(b.getTotalAmount());
            return invoices.save(i);
        });
    }

    @Transactional(readOnly = true)
    public PageDto<InvoiceDto> search(AuthUser u, String q, PaymentStatus paymentStatus, int page, int size) {
        Specification<Invoice> spec = (r, qu, cb) -> {
            List<Predicate> ps = new ArrayList<>();
            if (!u.seesAllEvents()) ps.add(cb.equal(r.get("booking").get("event").get("organizer").get("id"), u.id()));
            if (paymentStatus != null) ps.add(cb.equal(r.get("booking").get("paymentStatus"), paymentStatus));
            if (q != null && !q.isBlank()) {
                String like = "%" + q.trim().toLowerCase() + "%";
                ps.add(cb.or(cb.like(cb.lower(r.get("number")), like), cb.like(cb.lower(r.get("booking").get("customerName")), like),
                    cb.like(cb.lower(r.get("booking").get("customerEmail")), like),
                    cb.like(cb.lower(r.get("booking").get("event").get("title")), like)));
            }
            return cb.and(ps.toArray(new Predicate[0]));
        };
        return PageDto.of(invoices.findAll(spec, PageRequest.of(page, Math.min(size, 100), Sort.by("id").descending())).map(this::dto));
    }

    @Transactional(readOnly = true)
    public InvoiceDto get(Long id, AuthUser u) { return dto(owned(id, u)); }

    @Transactional(readOnly = true)
    public Invoice owned(Long id, AuthUser u) {
        Invoice i = invoices.findById(id).orElseThrow(() -> ApiException.notFound("Invoice"));
        Booking b = i.getBooking();
        boolean ok = u.isAdmin() || u.role() == com.dodem.users.Role.FINANCE || b.getEvent().getOrganizer().getId().equals(u.id()) || u.id().equals(b.getUserId());
        if (!ok) throw ApiException.forbidden("You cannot access this invoice");
        return i;
    }

    @Transactional(readOnly = true)
    public Invoice forBooking(Long bookingId) {
        return invoices.findByBookingId(bookingId).orElseThrow(() -> ApiException.notFound("Invoice"));
    }

    public InvoiceDto dto(Invoice i) {
        Booking b = i.getBooking();
        List<LineDto> lines = b.getItems().stream().map(it -> new LineDto(it.getTicketType().getName() + " ticket", it.getQuantity(),
            it.getUnitPrice(), it.getUnitPrice().multiply(BigDecimal.valueOf(it.getQuantity())))).toList();
        return new InvoiceDto(i.getId(), i.getNumber(), i.getIssueDate(), i.getDueDate(), b.getSubtotal(), b.getFees(), i.getTotal(),
            b.getCurrency(), b.getPaymentStatus(), b.getReference(), b.getId(), b.getCustomerName(), b.getCustomerEmail(),
            b.getEvent().getId(), b.getEvent().getTitle(), b.getEvent().getStartAt(), lines);
    }

    @Transactional(readOnly = true)
    public byte[] pdfForBooking(Long bookingId) { return pdf(forBooking(bookingId)); }

    /** Access-checked invoice PDF for organizers/admins/owners. */
    @Transactional(readOnly = true)
    public byte[] pdfFor(Long id, AuthUser u) { return pdf(owned(id, u)); }

    @Transactional(readOnly = true)
    public String numberFor(Long id, AuthUser u) { return owned(id, u).getNumber(); }

    private byte[] pdf(Invoice inv) {
        InvoiceDto d = dto(inv);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            Document doc = new Document(PageSize.A4, 48, 48, 48, 48);
            PdfWriter.getInstance(doc, out);
            doc.open();
            Color orange = new Color(0xF4, 0x7B, 0x32), navy = new Color(0x17, 0x18, 0x2D), muted = new Color(0x85, 0x85, 0x8B);
            doc.add(new Paragraph("Do-Dem", new Font(Font.HELVETICA, 14, Font.BOLD, orange)));
            Paragraph t = new Paragraph("INVOICE " + d.number(), new Font(Font.HELVETICA, 22, Font.BOLD, navy));
            t.setSpacingAfter(12);
            doc.add(t);
            Font small = new Font(Font.HELVETICA, 10, Font.NORMAL, muted), body = new Font(Font.HELVETICA, 11, Font.NORMAL, navy);
            doc.add(new Paragraph("Issued: " + d.issueDate() + "    Due: " + d.dueDate() + "    Status: " + d.paymentStatus(), small));
            doc.add(new Paragraph("Booking reference: " + d.bookingReference(), small));
            Paragraph bill = new Paragraph("Billed to: " + d.customerName() + " (" + d.customerEmail() + ")", body);
            bill.setSpacingBefore(14);
            doc.add(bill);
            doc.add(new Paragraph("Event: " + d.eventTitle(), body));
            PdfPTable table = new PdfPTable(new float[]{5, 1.5f, 2, 2});
            table.setWidthPercentage(100); table.setSpacingBefore(18);
            for (String h : new String[]{"Description", "Qty", "Unit price", "Total"}) {
                PdfPCell c = new PdfPCell(new Phrase(h, new Font(Font.HELVETICA, 10, Font.BOLD, Color.WHITE)));
                c.setBackgroundColor(navy); c.setPadding(6); table.addCell(c);
            }
            for (LineDto l : d.lines()) {
                table.addCell(cell(l.description(), body)); table.addCell(cell(String.valueOf(l.quantity()), body));
                table.addCell(cell(money(l.unitPrice(), d.currency()), body)); table.addCell(cell(money(l.total(), d.currency()), body));
            }
            doc.add(table);
            Paragraph tot = new Paragraph("Subtotal " + money(d.subtotal(), d.currency()) + "    Fees & taxes " + money(d.fees(), d.currency())
                + "    TOTAL " + money(d.total(), d.currency()), new Font(Font.HELVETICA, 12, Font.BOLD, navy));
            tot.setSpacingBefore(14); tot.setAlignment(Element.ALIGN_RIGHT);
            doc.add(tot);
            doc.close();
            return out.toByteArray();
        } catch (Exception e) { throw new IllegalStateException("Invoice PDF generation failed", e); }
    }

    private static PdfPCell cell(String s, Font f) { PdfPCell c = new PdfPCell(new Phrase(s, f)); c.setPadding(6); return c; }
    private static String money(BigDecimal v, String cur) { return cur + " " + v.setScale(2, java.math.RoundingMode.HALF_UP).toPlainString(); }
}
