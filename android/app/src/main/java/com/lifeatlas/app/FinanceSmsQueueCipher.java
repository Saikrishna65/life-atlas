package com.lifeatlas.app;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** App-scoped AES-GCM queue encryption. No biometric prompt during background SMS reception. */
final class FinanceSmsQueueCipher {
    private static final String KEY = "atlas-finance-sms-queue-v1";
    private static final byte[] AAD = "atlas-finance:pending-sms:v1".getBytes(StandardCharsets.UTF_8);
    private static SecretKey key(boolean create) throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore"); store.load(null);
        if (!store.containsAlias(KEY)) {
            if (!create) throw new IllegalStateException("Finance SMS queue key unavailable");
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setKeySize(256).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
            generator.generateKey();
        }
        return (SecretKey) store.getKey(KEY, null);
    }
    static String encrypt(String plain) throws Exception {
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, key(true)); cipher.updateAAD(AAD);
        return "v1:" + Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
    }
    static String decrypt(String encrypted) throws Exception {
        String[] fields = encrypted.split(":", -1);
        if (fields.length != 3 || !"v1".equals(fields[0])) throw new IllegalStateException("Invalid Finance SMS queue format");
        byte[] iv = Base64.decode(fields[1], Base64.NO_WRAP);
        if (iv.length != 12) throw new IllegalStateException("Invalid Finance SMS queue nonce");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(128, iv)); cipher.updateAAD(AAD);
        return new String(cipher.doFinal(Base64.decode(fields[2], Base64.NO_WRAP)), StandardCharsets.UTF_8);
    }
}
