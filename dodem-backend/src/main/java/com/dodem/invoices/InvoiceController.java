package com.dodem.invoices;

import com.dodem.common.PageDto;
import com.dodem.invoices.InvoiceService.InvoiceDto;
import com.dodem.payments.PaymentStatus;
import com.dodem.security.CurrentUser;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
public class InvoiceController {
    private final InvoiceService service;

    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    @GetMapping("/api/invoices")
    public PageDto<InvoiceDto> list(@RequestParam(required = false) String q, @RequestParam(required = false) PaymentStatus paymentStatus,
                                    @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) {
        return service.search(CurrentUser.require(), q, paymentStatus, Math.max(page, 0), Math.max(size, 1));
    }

    @PreAuthorize("hasAnyRole('ADMIN','ORGANIZER')")
    @GetMapping("/api/invoices/{id}")
    public InvoiceDto get(@PathVariable Long id) { return service.get(id, CurrentUser.require()); }

    @GetMapping("/api/invoices/{id}/pdf")
    public ResponseEntity<byte[]> pdf(@PathVariable Long id) {
        var u = CurrentUser.require();
        return pdfResponse(service.numberFor(id, u) + ".pdf", service.pdfFor(id, u));
    }

    static ResponseEntity<byte[]> pdfResponse(String name, byte[] data) {
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_PDF)
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(name).build().toString()).body(data);
    }
}
