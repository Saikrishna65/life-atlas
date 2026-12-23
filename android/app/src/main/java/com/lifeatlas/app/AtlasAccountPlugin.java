package com.lifeatlas.app;

import android.content.SharedPreferences;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PluginCall;

/** Main Atlas account; cannot address the separate Finance preference store. */
@CapacitorPlugin(name="AtlasAccount")
public class AtlasAccountPlugin extends FinanceAccountPlugin {
    @Override protected SharedPreferences prefs() { return getContext().getSharedPreferences("atlas_account_private",0); }
    @Override protected boolean allowed(String key) { return "session".equals(key)||"vaultKey".equals(key); }
    @Override @PluginMethod public void read(PluginCall call) { super.read(call); }
    @Override @PluginMethod public void write(PluginCall call) { super.write(call); }
    @Override @PluginMethod public void openBrowser(PluginCall call) { call.reject("Use native Google sign-in."); }
}
