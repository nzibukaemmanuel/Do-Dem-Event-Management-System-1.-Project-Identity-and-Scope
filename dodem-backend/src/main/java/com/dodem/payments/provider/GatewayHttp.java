package com.dodem.payments.provider;

import com.dodem.common.ApiException;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.stream.Collectors;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Small JSON-over-HTTP client shared by the gateway adapters. Gateway failures surface as 502/503, never as success. */
class GatewayHttp {
    record Response(int status, JsonNode body) {
        boolean ok() { return status >= 200 && status < 300; }
    }

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final String label;

    GatewayHttp(String label) { this.label = label; }

    static JsonMapper json() { return JSON; }

    Response postJson(String url, Map<String, String> headers, Object body) {
        return send(base(url, headers).header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body))));
    }

    Response postForm(String url, Map<String, String> headers, Map<String, String> form) {
        String encoded = form.entrySet().stream()
            .map(e -> URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8) + "=" + URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8))
            .collect(Collectors.joining("&"));
        return send(base(url, headers).header("Content-Type", "application/x-www-form-urlencoded")
            .POST(HttpRequest.BodyPublishers.ofString(encoded)));
    }

    Response get(String url, Map<String, String> headers) { return send(base(url, headers).GET()); }

    private HttpRequest.Builder base(String url, Map<String, String> headers) {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(20)).header("Accept", "application/json");
        headers.forEach(b::header);
        return b;
    }

    private Response send(HttpRequest.Builder req) {
        try {
            HttpResponse<String> res = client.send(req.build(), HttpResponse.BodyHandlers.ofString());
            String text = res.body() == null ? "" : res.body();
            JsonNode node;
            try { node = text.isBlank() ? JSON.createObjectNode() : JSON.readTree(text); }
            catch (RuntimeException e) { node = JSON.createObjectNode(); }
            return new Response(res.statusCode(), node);
        } catch (IOException e) {
            throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY, label + " could not be reached");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY, label + " request was interrupted");
        }
    }

    ApiException failure(String action, Response r) {
        return new ApiException(org.springframework.http.HttpStatus.BAD_GATEWAY, label + " rejected the " + action + " (HTTP " + r.status() + ")");
    }

    static Map<String, String> headers(String... kv) {
        Map<String, String> m = new LinkedHashMap<>();
        for (int i = 0; i + 1 < kv.length; i += 2) m.put(kv[i], kv[i + 1]);
        return m;
    }
}
