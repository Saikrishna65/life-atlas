package com.lifeatlas.app;

import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Finance-only storage for credentials, encrypted by Android Keystore. */
@CapacitorPlugin(name="FinanceAccount")
public class FinanceAccountPlugin extends Plugin {
    protected SharedPreferences prefs() { return getContext().getSharedPreferences("finance_account_private",0); }
    protected boolean allowed(String key) { return "session".equals(key)||"pending".equals(key)||"vaultKey".equals(key); }
    @PluginMethod public synchronized void read(PluginCall call) {
        String key=call.getString("key");
        if (!allowed(key)) { call.reject("Invalid credential."); return; }
        try {
            String value=prefs().getString(key,null);
            JSObject result=new JSObject();
            if(value!=null)result.put("value",FinanceAccountCipher.decrypt(value));
            call.resolve(result);
        } catch(Exception e) { call.reject("Account storage unavailable."); }
    }
    @PluginMethod public synchronized void write(PluginCall call) {
        String key=call.getString("key"), value=call.getString("value");
        if (!allowed(key)||value==null||value.length()>4096) { call.reject("Invalid credential."); return; }
        try {
            SharedPreferences.Editor editor=prefs().edit();
            if(value.isEmpty())editor.remove(key);
            else editor.putString(key,FinanceAccountCipher.encrypt(value));
            if(!editor.commit())throw new IllegalStateException();
            call.resolve();
        } catch(Exception e) { call.reject("Could not protect account credentials."); }
    }
    @PluginMethod public void openBrowser(PluginCall call) {
        String url=call.getString("url","");
        try {
            Uri uri=Uri.parse(url);
            if(!"https".equals(uri.getScheme())||!"/api/account/sign-in".equals(uri.getPath())||uri.getUserInfo()!=null)throw new IllegalArgumentException();
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW,uri).addCategory(Intent.CATEGORY_BROWSABLE));
            call.resolve();
        } catch(Exception e){call.reject("Could not open your browser.");}
    }
}
