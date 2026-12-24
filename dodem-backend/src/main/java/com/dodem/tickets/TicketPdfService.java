package com.dodem.tickets;

import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfWriter;
import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class TicketPdfService {
    private static final Color ORANGE = new Color(0xF4, 0x7B, 0x32), NAVY = new Color(0x17, 0x18, 0x2D), MUTED = new Color(0x85, 0x85, 0x8B);
    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("EEE, d MMM yyyy 'at' HH:mm (zzz)");
    private final TicketRepository tickets;
    private final QrService qr;

    @Transactional(readOnly = true)
    public byte[] forBooking(Long bookingId) {
        return render(tickets.findByBookingIdOrderByIdAsc(bookingId));
    }

    private byte[] render(List<Ticket> list) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            Document doc = new Document(PageSize.A5, 36, 36, 36, 36);
            PdfWriter.getInstance(doc, out);
            doc.open();
            Font brand = new Font(Font.HELVETICA, 12, Font.BOLD, ORANGE);
            Font title = new Font(Font.HELVETICA, 20, Font.BOLD, NAVY);
            Font label = new Font(Font.HELVETICA, 8, Font.NORMAL, MUTED);
            Font value = new Font(Font.HELVETICA, 12, Font.BOLD, NAVY);
            boolean first = true;
            for (Ticket t : list) {
                if (!first) doc.newPage();
                first = false;
                doc.add(new Paragraph("Do-Dem", brand));
                Paragraph p = new Paragraph(t.getEvent().getTitle(), title);
                p.setSpacingBefore(6); p.setSpacingAfter(12);
                doc.add(p);
                field(doc, "DATE", FMT.withZone(ZoneId.of(t.getEvent().getTimezone())).format(t.getEvent().getStartAt()), label, value);
                field(doc, "LOCATION", t.getEvent().getLocation() == null ? "-" : t.getEvent().getLocation(), label, value);
                field(doc, "TICKET", t.getTicketType().getName(), label, value);
                field(doc, "ATTENDEE", t.getAttendeeName(), label, value);
                field(doc, "BOOKING", t.getBooking().getReference(), label, value);
                field(doc, "STATUS", t.getStatus().name(), label, value);
                Image img = Image.getInstance(qr.png(t.getCode(), 360));
                img.scaleToFit(190, 190);
                img.setAlignment(Image.ALIGN_CENTER);
                img.setSpacingBefore(14);
                doc.add(img);
                Paragraph code = new Paragraph(t.getCode(), new Font(Font.COURIER, 10, Font.NORMAL, NAVY));
                code.setAlignment(Element.ALIGN_CENTER);
                doc.add(code);
            }
            if (first) doc.add(new Paragraph("No tickets issued for this booking yet."));
            doc.close();
            return out.toByteArray();
        } catch (Exception e) { throw new IllegalStateException("Ticket PDF generation failed", e); }
    }

    private static void field(Document doc, String l, String v, Font lf, Font vf) throws DocumentException {
        doc.add(new Paragraph(l, lf));
        Paragraph p = new Paragraph(v, vf);
        p.setSpacingAfter(6);
        doc.add(p);
    }
}
