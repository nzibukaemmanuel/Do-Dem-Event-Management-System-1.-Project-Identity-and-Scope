package com.dodem.common;

import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

public final class Csv {
    private Csv() {}

    public static String cell(Object v) {
        if (v == null) return "";
        String s = String.valueOf(v);
        // neutralise spreadsheet formula injection
        if (!s.isEmpty() && "=+-@".indexOf(s.charAt(0)) >= 0) s = "'" + s;
        return "\"" + s.replace("\"", "\"\"") + "\"";
    }

    public static ResponseEntity<byte[]> response(String filename, List<String> header, List<List<Object>> rows) {
        StringBuilder sb = new StringBuilder(String.join(",", header)).append('\n');
        for (List<Object> r : rows) {
            sb.append(String.join(",", r.stream().map(Csv::cell).toList())).append('\n');
        }
        return ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment().filename(filename).build().toString())
            .contentType(MediaType.parseMediaType("text/csv"))
            .body(sb.toString().getBytes(StandardCharsets.UTF_8));
    }
}
