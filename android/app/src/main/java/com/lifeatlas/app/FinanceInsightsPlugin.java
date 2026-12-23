package com.lifeatlas.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.Calendar;
import java.util.Locale;

@CapacitorPlugin(name="FinanceInsights",permissions={@Permission(alias="notifications",strings={Manifest.permission.POST_NOTIFICATIONS})})
public class FinanceInsightsPlugin extends Plugin {
    private static final String CHANNEL="atlas_finance_insights", TAG="atlas-finance-insight";
    private static final long COOLDOWN=30*60*1000L;
    private SharedPreferences prefs(){return getContext().getSharedPreferences("finance_assistant_v1",Context.MODE_PRIVATE);}
    private boolean guard(PluginCall call){
        if(!"com.lifeatlas.finance".equals(getContext().getPackageName())){call.reject("Open Atlas Finance.");return false;}
        return true;
    }
    private JSObject snapshot(){
        return new JSObject().put("enabled",prefs().getBoolean("enabled",false))
            .put("tone",prefs().getString("tone","unfiltered")).put("details",prefs().getBoolean("details",false))
            .put("granted",FinanceReviewNotifications.allowed(getContext()));
    }
    @PluginMethod public void settings(PluginCall call){if(guard(call))call.resolve(snapshot());}
    @PluginMethod public void configure(PluginCall call){
        if(!guard(call))return;
        String tone=call.getString("tone","");
        if(!tone.matches("professional|friendly|sarcastic|unfiltered")){call.reject("Invalid tone.");return;}
        boolean enabled=call.getBoolean("enabled",false),details=call.getBoolean("details",false);
        if(!prefs().edit().putBoolean("enabled",enabled).putBoolean("details",details).putString("tone",tone).commit()){call.reject("Settings unavailable.");return;}
        if(!enabled||!details)NotificationManagerCompat.from(getContext()).cancel(TAG,17001);
        call.resolve(snapshot());
    }
    @PluginMethod public void requestNotifications(PluginCall call){
        if(!guard(call))return;
        if(Build.VERSION.SDK_INT>=33&&getPermissionState("notifications")!=PermissionState.GRANTED)
            requestPermissionForAlias("notifications",call,"permissionResult");
        else call.resolve(snapshot());
    }
    @PermissionCallback private void permissionResult(PluginCall call){if(guard(call))call.resolve(snapshot());}
    @PluginMethod public synchronized void post(PluginCall call){
        if(!guard(call))return;
        JSObject result=new JSObject().put("shown",false);
        Context c=getContext();
        SharedPreferences p=prefs();
        String id=call.getString("id",""),kind=call.getString("kind",""),title=call.getString("title",""),body=call.getString("body","");
        if(!id.matches("[A-Za-z0-9_-]{1,100}")||!kind.matches("salary|refund|budget-over|budget-near|frequent-purchase|large-purchase")
            ||title.isEmpty()||title.length()>90||body.length()>400||!FinanceReviewNotifications.allowed(c)
            ||!p.getBoolean("enabled",false)||!c.getSharedPreferences("finance_account_private",Context.MODE_PRIVATE).contains("session")){
            call.resolve(result);return;
        }
        long now=System.currentTimeMillis();
        Calendar cal=Calendar.getInstance();cal.setTimeInMillis(now);
        int hour=cal.get(Calendar.HOUR_OF_DAY);if(hour>=22||hour<8){call.resolve(result);return;}
        String day=String.format(Locale.US,"%04d-%02d-%02d",cal.get(Calendar.YEAR),cal.get(Calendar.MONTH)+1,cal.get(Calendar.DAY_OF_MONTH));
        boolean same=day.equals(p.getString("day",""));
        int count=same?p.getInt("count",0):0;
        String seen=same?p.getString("seen",""):"";
        if(count>=3||now-p.getLong("last",0)<COOLDOWN||seen.contains("|"+id+"|")){call.resolve(result);return;}
        NotificationManager manager=(NotificationManager)c.getSystemService(Context.NOTIFICATION_SERVICE);
        if(Build.VERSION.SDK_INT>=26){
            manager.createNotificationChannel(new NotificationChannel(CHANNEL,"Atlas spending insights",NotificationManager.IMPORTANCE_DEFAULT));
            if(manager.getNotificationChannel(CHANNEL).getImportance()==NotificationManager.IMPORTANCE_NONE){call.resolve(result);return;}
        }
        if(!p.edit().putString("day",day).putInt("count",count+1).putString("seen",seen+"|"+id+"|").putLong("last",now).commit()){call.resolve(result);return;}
        Intent intent=new Intent(c,MainActivity.class).setAction("com.lifeatlas.app.ACTION_FINANCE_INSIGHT")
            .setData(Uri.parse("atlas-insight://open/"+id)).putExtra("target_route","/secret/finance").putExtra("finance_insight_id",id)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent open=PendingIntent.getActivity(c,0,intent,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        NotificationCompat.Builder redacted=new NotificationCompat.Builder(c,CHANNEL).setSmallIcon(R.drawable.ic_stat_finance)
            .setContentTitle("Atlas Finance").setContentText("Open Atlas for a private spending insight.").setContentIntent(open);
        boolean details=p.getBoolean("details",false);
        String visibleBody=details?body:"Open Atlas for a private spending insight.";
        NotificationCompat.Builder notification=new NotificationCompat.Builder(c,CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_finance).setContentTitle(details?title:"Atlas Finance")
            .setContentText(visibleBody).setStyle(new NotificationCompat.BigTextStyle().bigText(visibleBody))
            .setColor(Color.rgb(0,127,139)).setSubText("Spending insight").setContentIntent(open)
            .setPublicVersion(redacted.build()).setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setAutoCancel(true).addAction(0,"Review payment",open);
        try {NotificationManagerCompat.from(c).notify(TAG,17001,notification.build());result.put("shown",true);}catch(SecurityException ignored){}
        call.resolve(result);
    }
}
