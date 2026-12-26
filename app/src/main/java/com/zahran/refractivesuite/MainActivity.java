package com.zahran.refractivesuite;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.util.AtomicFile;
import android.util.Base64;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** Shows the suite, which ships inside the app, and gives it files, storage and the Claude connection. */
public class MainActivity extends Activity {
    private static final String HOST = "suite.zrs.invalid", HOME = "https://" + HOST + "/index.html";
    private static final int PICK = 1, SAVE = 2;

    private WebView web;
    private KeyVault vault;
    private ValueCallback<Uri[]> picker;
    private byte[] pendingFile;
    private int pendingId;
    private final Map<Integer, ClaudeApi> running = new ConcurrentHashMap<>();

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        vault = new KeyVault(this);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(0xFF1F2A44);
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        root.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(in.getSystemWindowInsetLeft(), in.getSystemWindowInsetTop(), in.getSystemWindowInsetRight(), in.getSystemWindowInsetBottom());
            return in.consumeSystemWindowInsets();
        });
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chooser());
        web.addJavascriptInterface(new Bridge(), "ZrsNative");
        web.loadUrl(HOME);
    }

    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); }

    @Override protected void onPause() { js("window.ZRSA&&ZRSA.keep()"); super.onPause(); }

    @Override protected void onDestroy() {
        for (ClaudeApi a : running.values()) a.cancel();
        web.destroy();
        super.onDestroy();
    }

    private void js(String code) { runOnUiThread(() -> { if (!isDestroyed()) web.evaluateJavascript(code, null); }); }
    private void answer(int id, int status, String text) { js("ZRSA.done(" + id + "," + status + "," + ClaudeApi.quote(text) + ")"); }

    /** Serves only the files inside the app. Every other address is refused. */
    private final class Pages extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            String scheme = u.getScheme();
            if ("blob".equals(scheme) || "data".equals(scheme)) return null;
            if ("https".equals(scheme) && HOST.equals(u.getHost()) && u.getPath() != null && !u.getPath().contains("..")) {
                String p = u.getPath().substring(1);
                String type = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".png") ? "image/png" : "application/octet-stream";
                try { return new WebResourceResponse(type, type.startsWith("text") ? "utf-8" : null, getAssets().open("www/" + p)); }
                catch (IOException e) { /* falls through to not found */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
        }
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }
    }

    private final class Chooser extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            if (picker != null) picker.onReceiveValue(null);
            picker = cb;
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try { startActivityForResult(i, PICK); return true; }
            catch (ActivityNotFoundException e) { picker = null; return false; }
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code == PICK && picker != null) {
            Uri[] out = null;
            if (result == RESULT_OK && data != null) {
                ClipData c = data.getClipData();
                if (c != null) { out = new Uri[c.getItemCount()]; for (int i = 0; i < out.length; i++) out[i] = c.getItemAt(i).getUri(); }
                else if (data.getData() != null) out = new Uri[]{data.getData()};
            }
            picker.onReceiveValue(out);
            picker = null;
        } else if (code == SAVE) {
            final byte[] bytes = pendingFile; final int id = pendingId; pendingFile = null;
            if (bytes == null) return;
            if (result != RESULT_OK || data == null || data.getData() == null) { answer(id, -1, ""); return; }
            final Uri to = data.getData();
            new Thread(() -> {
                try (OutputStream o = getContentResolver().openOutputStream(to, "wt")) {
                    if (o == null) throw new IOException("no stream");
                    o.write(bytes); o.flush(); answer(id, 200, "");
                } catch (IOException | RuntimeException e) { answer(id, 0, ""); }
            }).start();
        }
    }

    private void keyDialog() {
        final EditText box = new EditText(this);
        box.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        box.setHint("sk-ant-...");
        FrameLayout f = new FrameLayout(this);
        int pad = Math.round(22 * getResources().getDisplayMetrics().density);
        f.setPadding(pad, 0, pad, 0);
        f.addView(box);
        AlertDialog.Builder b = new AlertDialog.Builder(this).setTitle("Claude API key")
                .setMessage("Needed only for reading a page photo. Create it at platform.claude.com. It is stored encrypted on this phone.\n\nWhen you read a page, its image is sent to Anthropic and your API account is charged. Cover patient details first.")
                .setView(f).setNegativeButton("Cancel", null)
                .setPositiveButton("Save", (d, w) -> {
                    String k = box.getText().toString().trim();
                    if (k.isEmpty()) return;
                    boolean ok = k.matches("[\\x21-\\x7e]+") && vault.save(k);
                    js("ZRSA.keySaved(" + ok + ")");
                });
        if (vault.read() != null) b.setNeutralButton("Delete key", (d, w) -> { vault.clear(); js("ZRSA.keySaved(null)"); });
        b.show();
    }

    private void write(String name, String text) throws IOException {
        AtomicFile f = new AtomicFile(new File(getFilesDir(), name));
        FileOutputStream o = f.startWrite();
        try { o.write(text.getBytes(StandardCharsets.UTF_8)); f.finishWrite(o); }
        catch (IOException e) { f.failWrite(o); throw e; }
    }
    private String load(String name) {
        try (FileInputStream i = new AtomicFile(new File(getFilesDir(), name)).openRead()) { return ClaudeApi.readAll(i); }
        catch (java.io.FileNotFoundException e) { return ""; }
        catch (IOException e) { return null; }
    }

    /** Everything the pages may ask of the phone. The API key is never handed to the pages. */
    private final class Bridge {
        @JavascriptInterface public boolean hasKey() { return vault.read() != null; }
        @JavascriptInterface public void askKey() { runOnUiThread(MainActivity.this::keyDialog); }
        @JavascriptInterface public String loadCases() { return load("cases.json"); }
        @JavascriptInterface public synchronized boolean saveCases(String json) { try { write("cases.json", json); return true; } catch (IOException e) { return false; } }
        @JavascriptInterface public String loadDraft() { return load("draft.json"); }
        @JavascriptInterface public synchronized void saveDraft(String json) { try { write("draft.json", json); } catch (IOException e) { /* the draft is a convenience only */ } }

        @JavascriptInterface public void ask(int id, String body) {
            final String key = vault.read();
            if (key == null) { answer(id, 401, ""); return; }
            final ClaudeApi api = new ClaudeApi();
            running.put(id, api);
            screenOn();
            new Thread(() -> {
                ClaudeApi.Reply r = api.send(key, body);
                if (running.remove(id) == null) return;   // already stopped
                screenOn();
                answer(id, r.status, r.body);
            }).start();
        }
        @JavascriptInterface public void stop(int id) { ClaudeApi a = running.remove(id); if (a != null) { answer(id, -1, ""); a.cancel(); screenOn(); } }

        @JavascriptInterface public void saveFile(int id, String name, String type, String base64) {
            final byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            runOnUiThread(() -> {
                if (pendingFile != null) { answer(id, 0, ""); return; }
                pendingFile = bytes; pendingId = id;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, SAVE); } catch (ActivityNotFoundException e) { pendingFile = null; answer(id, 0, ""); }
            });
        }
        private void screenOn() {
            runOnUiThread(() -> { if (running.isEmpty()) getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); });
        }
    }
}
