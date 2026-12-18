package com.moodometro.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.InvalidKeyException;
import java.security.Key;
import java.security.KeyStore;
import java.util.Arrays;
import javax.crypto.AEADBadTagException;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.spec.GCMParameterSpec;

/**
 * O segredo da conta, trancado com uma chave AES do Android Keystore que nunca sai do aparelho.
 * Só o resultado trancado vai pro SharedPreferences: copiado pra outro aparelho, não abre.
 */
@CapacitorPlugin(name = "DeviceKeys")
public class DeviceKeysPlugin extends Plugin {

    private static final String KEYSTORE = "AndroidKeyStore";
    private static final String ALIAS = "mm.chaves";
    private static final int IV_BYTES = 12;

    @PluginMethod
    public void get(PluginCall call) {
        String name = call.getString("name");
        if (name == null) {
            call.reject("Falta o nome");
            return;
        }
        JSObject result = new JSObject();
        result.put("value", JSObject.NULL);
        try {
            String saved = prefs().getString(name, null);
            Key key = saved == null ? null : keyStore().getKey(ALIAS, null);
            if (key != null) {
                byte[] box = Base64.decode(saved, Base64.NO_WRAP);
                Cipher cipher = cipher();
                cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, box, 0, IV_BYTES));
                cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));
                byte[] open = cipher.doFinal(box, IV_BYTES, box.length - IV_BYTES);
                result.put("value", new String(open, StandardCharsets.UTF_8));
                Arrays.fill(open, (byte) 0);
            }
            call.resolve(result);
        } catch (AEADBadTagException | InvalidKeyException | IllegalArgumentException e) {
            // O que está guardado não abre mais neste aparelho: é como não ter, e o app pede o código.
            call.resolve(result);
        } catch (Exception e) {
            call.reject("O cofre do Android não respondeu", e);
        }
    }

    @PluginMethod
    public void set(PluginCall call) {
        String name = call.getString("name");
        String value = call.getString("value");
        if (name == null || value == null) {
            call.reject("Falta o nome ou o valor");
            return;
        }
        try {
            Key key = keyStore().getKey(ALIAS, null);
            Cipher cipher = cipher();
            // O Keystore sorteia o IV; a gente só guarda junto.
            cipher.init(Cipher.ENCRYPT_MODE, key == null ? newKey() : key);
            cipher.updateAAD(name.getBytes(StandardCharsets.UTF_8));
            byte[] iv = cipher.getIV();
            byte[] locked = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            byte[] box = Arrays.copyOf(iv, iv.length + locked.length);
            System.arraycopy(locked, 0, box, iv.length, locked.length);
            // commit, e não apply: só responde que guardou depois de guardar.
            boolean saved = prefs().edit().putString(name, Base64.encodeToString(box, Base64.NO_WRAP)).commit();
            if (saved) call.resolve();
            else call.reject("Sem espaço pra guardar a chave");
        } catch (Exception e) {
            call.reject("O cofre do Android não respondeu", e);
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        String name = call.getString("name");
        if (name == null) {
            call.reject("Falta o nome");
            return;
        }
        if (prefs().edit().remove(name).commit()) call.resolve();
        else call.reject("Não deu pra apagar a chave");
    }

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(ALIAS, Context.MODE_PRIVATE);
    }

    private static KeyStore keyStore() throws Exception {
        KeyStore store = KeyStore.getInstance(KEYSTORE);
        store.load(null);
        return store;
    }

    private static Cipher cipher() throws GeneralSecurityException {
        return Cipher.getInstance("AES/GCM/NoPadding");
    }

    private static Key newKey() throws GeneralSecurityException {
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE);
        generator.init(
            new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return generator.generateKey();
    }
}
