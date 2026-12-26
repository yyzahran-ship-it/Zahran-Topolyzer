package com.zahran.refractivesuite;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;

/** Lets the app that the person shares a page with read that page's images, and nothing else. */
public class ShareProvider extends ContentProvider {
    static final String AUTHORITY = "com.zahran.refractivesuite.share";

    private File file(Uri u) {
        String n = u.getLastPathSegment();
        if (n == null || !n.matches("page-[0-9]+-[0-9]+\\.jpg") || getContext() == null) return null;
        File f = new File(new File(getContext().getCacheDir(), "share"), n);
        return f.isFile() ? f : null;
    }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) { return "image/jpeg"; }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        File f = file(u);
        if (f == null || !"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri u, String[] columns, String s, String[] a, String o) {
        String[] want = columns != null ? columns : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor c = new MatrixCursor(want);
        File f = file(u);
        if (f == null) return c;
        Object[] row = new Object[want.length];
        for (int i = 0; i < want.length; i++) row[i] = OpenableColumns.DISPLAY_NAME.equals(want[i]) ? f.getName() : OpenableColumns.SIZE.equals(want[i]) ? (Object) f.length() : null;
        c.addRow(row);
        return c;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
