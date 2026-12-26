package com.zahran.refractivesuite;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Insets;
import android.graphics.Point;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.AtomicFile;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;

/** Shows the suite, which ships inside the app, and gives it files, storage and text recognition. */
public class MainActivity extends Activity {
    private static final String HOST = "suite.zrs.invalid", HOME = "https://" + HOST + "/index.html";
    private static final int PICK = 1, SAVE = 2;

    private WebView web;
    private TextRecognizer reader;
    private ValueCallback<Uri[]> picker;
    private byte[] pendingFile;
    private Uri lastPdf;
    private int pendingId;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        deleteSharedPreferences("vault");   // an API key saved by version 1
        reader = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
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
        reader.close();
        web.destroy();
        super.onDestroy();
    }

    private void js(String code) { runOnUiThread(() -> { if (!isDestroyed()) web.evaluateJavascript(code, null); }); }
    private void answer(int id, int status, String text) { js("ZRSA.done(" + id + "," + status + "," + quote(text) + ")"); }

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
                    o.write(bytes); o.flush(); runOnUiThread(() -> lastPdf = to); answer(id, 200, "");
                } catch (IOException | RuntimeException e) { answer(id, 0, ""); }
            }).start();
        }
    }

    private boolean showPdf(boolean share) {
        if (lastPdf == null) return false;
        Intent i = share ? new Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, lastPdf) : new Intent(Intent.ACTION_VIEW).setDataAndType(lastPdf, "application/pdf");
        i.setClipData(ClipData.newRawUri("report", lastPdf));
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        try { startActivity(share ? Intent.createChooser(i, "Share the PDF") : i); return true; }
        catch (ActivityNotFoundException e) { return false; }
    }

    private void write(String name, String text) throws IOException {
        AtomicFile f = new AtomicFile(new File(getFilesDir(), name));
        FileOutputStream o = f.startWrite();
        try { o.write(text.getBytes(StandardCharsets.UTF_8)); f.finishWrite(o); }
        catch (IOException e) { f.failWrite(o); throw e; }
    }
    private String load(String name) {
        try (FileInputStream i = new AtomicFile(new File(getFilesDir(), name)).openRead()) { ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] buf = new byte[16384]; for (int n; (n = i.read(buf)) > 0; ) b.write(buf, 0, n); return new String(b.toByteArray(), StandardCharsets.UTF_8); }
        catch (java.io.FileNotFoundException e) { return ""; }
        catch (IOException e) { return null; }
    }

    /** {"angle": slope of the text in degrees, "words": [[text, left, top, right, bottom], ...]} */
    private static String words(Text t) {
        StringBuilder b = new StringBuilder("\"words\":[");
        ArrayList<Double> slopes = new ArrayList<>();
        boolean first = true;
        for (Text.TextBlock block : t.getTextBlocks()) for (Text.Line line : block.getLines()) {
            Point[] p = line.getCornerPoints();
            if (p != null && p.length == 4 && p[1].x - p[0].x > 60) slopes.add(Math.toDegrees(Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x)));
            for (Text.Element e : line.getElements()) {
                Rect r = e.getBoundingBox();
                if (r == null) continue;
                if (!first) b.append(',');
                first = false;
                b.append('[').append(quote(e.getText())).append(',').append(r.left).append(',').append(r.top).append(',').append(r.right).append(',').append(r.bottom).append(']');
            }
        }
        Collections.sort(slopes);
        double angle = slopes.isEmpty() ? 0 : slopes.get(slopes.size() / 2);
        return "{\"angle\":" + angle + "," + b.append("]}");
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

    /** Everything the pages may ask of the phone. */
    private final class Bridge {
        @JavascriptInterface public String loadCases() { return load("cases.json"); }
        @JavascriptInterface public synchronized boolean saveCases(String json) { try { write("cases.json", json); return true; } catch (IOException e) { return false; } }
        @JavascriptInterface public String loadDraft() { return load("draft.json"); }
        @JavascriptInterface public synchronized void saveDraft(String json) { try { write("draft.json", json); } catch (IOException e) { /* the draft is a convenience only */ } }

        /** Recognises the text of one picture and answers with every word and its place. */
        @JavascriptInterface public void ocr(int id, String base64) {
            final byte[] jpeg = Base64.decode(base64, Base64.DEFAULT);
            final Bitmap b = BitmapFactory.decodeByteArray(jpeg, 0, jpeg.length);
            if (b == null) { answer(id, 0, ""); return; }
            reader.process(InputImage.fromBitmap(b, 0)).addOnSuccessListener(t -> answer(id, 200, words(t))).addOnFailureListener(e -> answer(id, 0, ""));
        }
        /** Saves the PDF in Downloads and opens it. 201 = saved, but no app can open it. */
        @JavascriptInterface public void savePdf(int id, String name, String base64) {
            if (Build.VERSION.SDK_INT < 29) { saveFile(id, name, "application/pdf", base64); return; }
            final byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            v.put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            v.put(MediaStore.MediaColumns.IS_PENDING, 1);
            Uri u = null;
            try {
                u = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) throw new IOException("no place");
                try (OutputStream o = getContentResolver().openOutputStream(u)) { if (o == null) throw new IOException("no stream"); o.write(bytes); }
                v.clear(); v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                getContentResolver().update(u, v, null, null);
            } catch (IOException | RuntimeException e) {
                if (u != null) getContentResolver().delete(u, null, null);
                answer(id, 0, ""); return;
            }
            final Uri saved = u;
            runOnUiThread(() -> { lastPdf = saved; answer(id, showPdf(false) ? 200 : 201, ""); });
        }
        @JavascriptInterface public void viewPdf(boolean share) { runOnUiThread(() -> showPdf(share)); }

        @JavascriptInterface public void saveFile(int id, String name, String type, String base64) {
            final byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            runOnUiThread(() -> {
                if (pendingFile != null) { answer(id, 0, ""); return; }
                pendingFile = bytes; pendingId = id;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, SAVE); } catch (ActivityNotFoundException e) { pendingFile = null; answer(id, 0, ""); }
            });
        }
    }
}
