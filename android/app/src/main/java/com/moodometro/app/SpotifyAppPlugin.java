package com.moodometro.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.os.Bundle;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.spotify.sdk.android.auth.IntentExtras;
import com.spotify.sdk.android.auth.LoginActivity;
import com.spotify.sdk.android.auth.app.SpotifyNativeAuthUtil;

/**
 * Login pelo app do Spotify instalado. Devolve só o código: a troca por token fica na página
 * (src/app/core/spotify), que é quem tem a outra metade do PKCE.
 */
@CapacitorPlugin(name = "SpotifyApp")
public class SpotifyAppPlugin extends Plugin {

    @PluginMethod
    public void login(PluginCall call) {
        // Também confere a assinatura: um app qualquer com o nome do Spotify não serve.
        Intent login = SpotifyNativeAuthUtil.createAuthActivityIntent(getContext());
        if (login == null) {
            answer(call, "navegador");
            return;
        }
        // Fala direto com o app do Spotify. A tela pronta da biblioteca derruba o app se o endereço de volta não for
        // dela, e ele é da MainActivity (volta do navegador).
        login.putExtra(IntentExtras.KEY_VERSION, 1);
        login.putExtra(IntentExtras.KEY_CLIENT_ID, call.getString("clientId", ""));
        login.putExtra(IntentExtras.KEY_REDIRECT_URI, call.getString("redirectUri", ""));
        login.putExtra(IntentExtras.KEY_RESPONSE_TYPE, "code");
        login.putExtra(IntentExtras.KEY_REQUESTED_SCOPES, new String[] { call.getString("scope", "") });
        login.putExtra(IntentExtras.KEY_STATE, call.getString("state", ""));
        // Só o desafio: o segredo do PKCE não sai da página.
        login.putExtra(IntentExtras.KEY_CODE_CHALLENGE, call.getString("challenge", ""));
        login.putExtra(IntentExtras.KEY_CODE_CHALLENGE_METHOD, "S256");
        try {
            startActivityForResult(call, login, "back");
        } catch (ActivityNotFoundException | SecurityException e) {
            answer(call, "navegador");
        }
    }

    @ActivityCallback
    private void back(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() == Activity.RESULT_CANCELED) {
            answer(call, "cancelou");
            return;
        }
        Bundle reply = result.getResultCode() == Activity.RESULT_OK && data != null ? data.getBundleExtra(LoginActivity.EXTRA_REPLY) : null;
        String code = reply == null ? null : reply.getString(IntentExtras.KEY_AUTHORIZATION_CODE);
        if (code == null) {
            boolean refused = data != null && "access_denied".equals(data.getStringExtra(LoginActivity.EXTRA_ERROR));
            answer(call, refused ? "cancelou" : "navegador");
            return;
        }
        JSObject found = new JSObject();
        found.put("result", "codigo");
        found.put("code", code);
        found.put("state", reply.getString(IntentExtras.KEY_STATE));
        call.resolve(found);
    }

    private static void answer(PluginCall call, String result) {
        JSObject data = new JSObject();
        data.put("result", result);
        call.resolve(data);
    }
}
