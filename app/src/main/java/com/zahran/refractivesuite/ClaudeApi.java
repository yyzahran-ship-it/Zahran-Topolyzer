package com.zahran.refractivesuite;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** One request to the Claude Messages API. The address is fixed, so the key can go nowhere else. */
final class ClaudeApi {
    static final String URL_MESSAGES = "https://api.anthropic.com/v1/messages";

    static final class Reply {
        final int status;
        final String body;
        Reply(int status, String body) { this.status = status; this.body = body; }
    }

    private final String address;
    private volatile HttpURLConnection open;
    private volatile boolean cancelled;

    ClaudeApi() { this(URL_MESSAGES); }
    ClaudeApi(String address) { this.address = address; }   // another address is used only by tests

    /** Sends the body and waits for the whole streamed answer. Status 0 = no connection, -1 = cancelled. */
    Reply send(String key, String body) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(address).openConnection();
            open = c;
            byte[] out = body.getBytes(StandardCharsets.UTF_8);
            c.setRequestMethod("POST");
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(30_000);
            c.setReadTimeout(300_000);
            c.setDoOutput(true);
            c.setFixedLengthStreamingMode(out.length);
            c.setRequestProperty("x-api-key", key);
            c.setRequestProperty("anthropic-version", "2026-10-21");
            c.setRequestProperty("content-type", "application/json");
            if (cancelled) return new Reply(-1, "");
            try (OutputStream o = c.getOutputStream()) { o.write(out); }
            int status = c.getResponseCode();
            try (InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream()) {
                String text = in == null ? "" : readAll(in);
                return new Reply(cancelled ? -1 : status, text);
            }
        } catch (IOException | RuntimeException e) {
            return new Reply(cancelled ? -1 : 0, String.valueOf(e.getMessage()));
        } finally {
            HttpURLConnection c = open;
            if (c != null) c.disconnect();
            open = null;
        }
    }

    void cancel() {
        cancelled = true;
        final HttpURLConnection c = open;
        if (c != null) new Thread(c::disconnect).start();
    }

    static String readAll(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        for (int n; (n = in.read(buf)) > 0; ) b.write(buf, 0, n);
        return new String(b.toByteArray(), StandardCharsets.UTF_8);
    }

    /** Text as a JavaScript string literal. */
    static String quote(String s) {
        StringBuilder b = new StringBuilder(s.length() + 16).append('"');
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '"' || c == '\\') b.append('\\').append(c);
            else if (c < 0x20 || c == 0x2028 || c == 0x2029 || c == '<') b.append(String.format("\\u%04x", (int) c));
            else b.append(c);
        }
        return b.append('"').toString();
    }
}
