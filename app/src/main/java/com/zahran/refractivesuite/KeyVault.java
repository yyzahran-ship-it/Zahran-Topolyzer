package com.zahran.refractivesuite;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Keeps the Claude API key encrypted with a key held in the phone's Android Keystore. */
final class KeyVault {
    private static final String ALIAS = "zrs-api-key", STORE = "AndroidKeyStore", MODE = "AES/GCM/NoPadding";
    private final SharedPreferences prefs;

    KeyVault(Context c) { prefs = c.getSharedPreferences("vault", Context.MODE_PRIVATE); }

    private static SecretKey secret() throws GeneralSecurityException, java.io.IOException {
        KeyStore ks = KeyStore.getInstance(STORE);
        ks.load(null);
        SecretKey k = (SecretKey) ks.getKey(ALIAS, null);
        if (k != null) return k;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
        g.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build());
        return g.generateKey();
    }

    boolean save(String value) {
        try {
            Cipher c = Cipher.getInstance(MODE);
            c.init(Cipher.ENCRYPT_MODE, secret());
            byte[] data = c.doFinal(value.getBytes(StandardCharsets.UTF_8));
            return prefs.edit().putString("iv", Base64.encodeToString(c.getIV(), Base64.NO_WRAP))
                    .putString("data", Base64.encodeToString(data, Base64.NO_WRAP)).commit();
        } catch (Exception e) { return false; }
    }

    /** The key, or null when none is stored or it can no longer be read. */
    String read() {
        String iv = prefs.getString("iv", null), data = prefs.getString("data", null);
        if (iv == null || data == null) return null;
        try {
            Cipher c = Cipher.getInstance(MODE);
            c.init(Cipher.DECRYPT_MODE, secret(), new GCMParameterSpec(128, Base64.decode(iv, Base64.NO_WRAP)));
            return new String(c.doFinal(Base64.decode(data, Base64.NO_WRAP)), StandardCharsets.UTF_8);
        } catch (Exception e) { return null; }
    }

    void clear() { prefs.edit().clear().commit(); }
}
