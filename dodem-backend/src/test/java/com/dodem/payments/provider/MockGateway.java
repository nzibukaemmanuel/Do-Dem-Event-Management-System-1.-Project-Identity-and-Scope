package com.dodem.payments.provider;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Local HTTP server standing in for a payment gateway; records every request it receives. */
class MockGateway implements AutoCloseable {
    record Call(String method, String path, Map<String, String> headers, String body) {}
    record Reply(int status, String json) {}

    private final HttpServer server;
    private final Map<String, Reply> replies = new ConcurrentHashMap<>();
    final List<Call> calls = new ArrayList<>();

    MockGateway() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", ex -> {
            String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            Map<String, String> h = new ConcurrentHashMap<>();
            ex.getRequestHeaders().forEach((k, v) -> h.put(k.toLowerCase(), v.get(0)));
            String path = ex.getRequestURI().getPath();
            synchronized (calls) { calls.add(new Call(ex.getRequestMethod(), path, h, body)); }
            Reply r = replies.getOrDefault(ex.getRequestMethod() + " " + path, new Reply(404, "{}"));
            byte[] out = r.json().getBytes(StandardCharsets.UTF_8);
            ex.getResponseHeaders().add("Content-Type", "application/json");
            ex.sendResponseHeaders(r.status(), out.length == 0 ? -1 : out.length);
            if (out.length > 0) ex.getResponseBody().write(out);
            ex.close();
        });
        server.start();
    }

    MockGateway on(String methodAndPath, int status, String json) { replies.put(methodAndPath, new Reply(status, json)); return this; }
    String url() { return "http://127.0.0.1:" + server.getAddress().getPort(); }
    Call last() { synchronized (calls) { return calls.get(calls.size() - 1); } }
    Call find(String method, String path) {
        synchronized (calls) { return calls.stream().filter(c -> c.method().equals(method) && c.path().equals(path)).findFirst().orElseThrow(); }
    }
    @Override public void close() { server.stop(0); }
}
