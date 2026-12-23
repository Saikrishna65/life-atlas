package com.lifeatlas.app;

import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;
import android.webkit.JavascriptInterface;
import org.json.JSONObject;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private final Handler timeoutHandler = new Handler(Looper.getMainLooper());
    private boolean pageLoaded = false;
    private String pendingShareUrl = null;
    private String pendingTargetRoute = null;

    private final Runnable slowNetworkWatchdog = new Runnable() {
        @Override
        public void run() {
            if (!pageLoaded && getBridge() != null && getBridge().getWebView() != null) {
                String errorUrl = getBridge().getErrorUrl();
                if (errorUrl != null) {
                    getBridge().getWebView().loadUrl(errorUrl);
                }
            }
        }
    };

    /** Installed before Capacitor loads its first document, so bootstrap selects the module directly. */
    public static final class ModuleLaunch {
        private final String route;
        ModuleLaunch(String route) { this.route = route; }
        @JavascriptInterface public String getInitialRoute() { return route; }
    }

    @Override
    protected void load() {
        String route = "com.lifeatlas.finance".equals(getPackageName()) ? "/secret/finance" : null;
        Intent launch = getIntent();
        if (isFinanceAccountReturn(launch)) route = "/secret/finance/cloud";
        if (launch != null && Intent.ACTION_MAIN.equals(launch.getAction()) && launch.getComponent() != null)
            if (route == null) route = LaunchRoutes.launcherRoute(launch.getComponent().getClassName());
        if (launch != null && "com.lifeatlas.app.OPEN_MODULE".equals(launch.getAction()))
            route = AtlasIconPolicy.route(launch.getStringExtra("atlas_module"));
        WebView webView = findViewById(com.getcapacitor.android.R.id.webview);
        if (webView != null) webView.addJavascriptInterface(new ModuleLaunch(route), "AtlasModuleLaunch");
        super.load();
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(com.lifeatlas.app.security.AtlasSecurityPlugin.class);
        registerPlugin(AtlasGoogleSignInPlugin.class);
        if ("com.lifeatlas.finance".equals(getPackageName())) {
            registerPlugin(AtlasFileExportPlugin.class);
            registerPlugin(KotakNotificationTrackerPlugin.class);
            registerPlugin(FinanceAccountPlugin.class);
            registerPlugin(FinanceInsightsPlugin.class);
        } else {
        registerPlugin(AtlasAccountPlugin.class);
        registerPlugin(AtlasModelsPlugin.class);
        registerPlugin(AtlasLocalAIPlugin.class);
        registerPlugin(AtlasUpdatesPlugin.class);
        registerPlugin(AtlasAppsPlugin.class);
        registerPlugin(AtlasFinanceAppsPlugin.class);
        registerPlugin(AtlasIconsPlugin.class);
        registerPlugin(MediaPlaybackPlugin.class);
        registerPlugin(AtlasFileExportPlugin.class);
        registerPlugin(com.lifeatlas.app.r2.R2StoragePlugin.class);
        registerPlugin(AtlasPermissionsPlugin.class);
        registerPlugin(KotakNotificationTrackerPlugin.class);
        registerPlugin(ExpeditionTrackingPlugin.class);
        registerPlugin(com.lifeatlas.app.wakeword.AtlasWakeWordPlugin.class);
        }
        super.onCreate(savedInstanceState);
        handleSendIntent(getIntent());

        // Append custom User-Agent so backend middleware strictly routes native app to private atlas
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.getSettings().setMediaPlaybackRequiresUserGesture(false);
            if (!"com.lifeatlas.finance".equals(getPackageName())) MediaPlaybackPlugin.setActiveWebView(webView);
            String defaultUA = webView.getSettings().getUserAgentString();
            if (defaultUA != null && !defaultUA.contains("AtlasApp")) {
                webView.getSettings().setUserAgentString(defaultUA + " AtlasApp/1.0");
            }
        }

        // Enable true edge-to-edge layout so content draws behind system bars
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        // Make system bars completely transparent for seamless edge-to-edge display
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            getWindow().setNavigationBarContrastEnforced(false);
            getWindow().setStatusBarContrastEnforced(false);
        }

        WindowInsetsControllerCompat windowInsetsController =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (windowInsetsController != null) {
            windowInsetsController.show(WindowInsetsCompat.Type.navigationBars());
            windowInsetsController.setAppearanceLightStatusBars(false);
            windowInsetsController.setAppearanceLightNavigationBars(false);
        }

        // Fast-fail watchdog for crawling / ultra-slow 2G networks
        if (getBridge() != null) {
            getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public void onPageStarted(WebView webView) {
                    pageLoaded = false;
                    timeoutHandler.removeCallbacks(slowNetworkWatchdog);
                    timeoutHandler.postDelayed(slowNetworkWatchdog, 4500);

                    if (pendingShareUrl != null && webView != null) {
                        try {
                            final String safeUrl = pendingShareUrl.replace("'", "\\'");
                            webView.evaluateJavascript(
                                "try {" +
                                "  window.localStorage.setItem('pending_youtube_share_url', '" + safeUrl + "');" +
                                "} catch (e) {}",
                                null
                            );
                        } catch (Exception ignored) {
                        }
                    }
                }

                @Override
                public void onPageLoaded(WebView webView) {
                    pageLoaded = true;
                    timeoutHandler.removeCallbacks(slowNetworkWatchdog);
                    dispatchPendingShareUrl();
                    dispatchPendingRoute();
                }

                @Override
                public void onReceivedError(WebView webView) {
                    timeoutHandler.removeCallbacks(slowNetworkWatchdog);
                }
            });
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleSendIntent(intent);
    }

    private boolean isFinanceAccountReturn(Intent intent) {
        return "com.lifeatlas.finance".equals(getPackageName()) && intent != null
            && Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null
            && "com.lifeatlas.finance".equals(intent.getData().getScheme())
            && "account".equals(intent.getData().getHost());
    }

    private void handleSendIntent(Intent intent) {
        if (intent == null) return;
        if (isFinanceAccountReturn(intent)) { pendingTargetRoute = "/secret/finance/cloud"; dispatchPendingRoute(); return; }
        String action = intent.getAction();
        if ("com.lifeatlas.app".equals(getPackageName()) && Intent.ACTION_VIEW.equals(action)
                && intent.getData()!=null && "atlas://assistant".equals(intent.getData().toString())) {
            pendingTargetRoute="/secret/atlas";dispatchPendingRoute();return;
        }
        String type = intent.getType();
        if ("com.lifeatlas.app.OPEN_MODULE".equals(action)) {
            String route = AtlasIconPolicy.route(intent.getStringExtra("atlas_module"));
            if (route != null) { pendingTargetRoute = route; dispatchPendingRoute(); }
            return;
        }

        if ("com.lifeatlas.app.ACTION_REVIEW_FINANCE".equals(action)) {
            String eventId = intent.getStringExtra("finance_event_id");
            String eventQuery = eventId != null && eventId.matches("gmsg_[0-9a-f]{64}") ? "&event=" + eventId : "";
            pendingTargetRoute = "/secret/finance?review=1" + eventQuery;
            dispatchPendingRoute();
            return;
        }

        if ("com.lifeatlas.app.ACTION_FINANCE_INSIGHT".equals(action)) {
            String insightId=intent.getStringExtra("finance_insight_id");
            pendingTargetRoute="/secret/finance"+(insightId!=null&&insightId.matches("[A-Za-z0-9_-]{1,100}")?"?insight="+insightId:"");
            dispatchPendingRoute();return;
        }

        // Check if intent was triggered by Atlas Finance Home Screen Widget
        if ("com.lifeatlas.app.ACTION_OPEN_FINANCE_VAULT".equals(action)
            || (intent.hasExtra("target_route") && "/secret/finance".equals(intent.getStringExtra("target_route")))) {
            pendingTargetRoute = "/secret/finance";
            dispatchPendingRoute();
            return;
        }

        // Check if intent was triggered by Atlas Music Home Screen Widget
        if ("com.lifeatlas.app.ACTION_OPEN_MUSIC_VAULT".equals(action)
            || (intent.hasExtra("target_route") && "/secret/music".equals(intent.getStringExtra("target_route")))) {
            pendingTargetRoute = "/secret/music";
            dispatchPendingRoute();
            return;
        }

        // All module icons reuse the existing singleTask activity and its running player.
        String moduleRoute = Intent.ACTION_MAIN.equals(action) && intent.getComponent() != null
            ? LaunchRoutes.launcherRoute(intent.getComponent().getClassName()) : null;
        if (moduleRoute != null) {
            pendingTargetRoute = moduleRoute;
            dispatchPendingRoute();
            return;
        }

        // Check if intent was triggered by Atlas Trips Home Screen Widget
        if ("com.lifeatlas.app.ACTION_OPEN_TRIP_VAULT".equals(action)
            || (intent.hasExtra("target_route") && intent.getStringExtra("target_route") != null && intent.getStringExtra("target_route").startsWith("/secret/vault"))) {
            String route = intent.getStringExtra("target_route");
            pendingTargetRoute = (route != null && !route.isEmpty()) ? route : "/secret/vault";
            dispatchPendingRoute();
            return;
        }

        if (intent.hasExtra("target_route")) {
            String route = intent.getStringExtra("target_route");
            if ("/secret/atlas".equals(route) || "/secret".equals(route)) {
                pendingTargetRoute = route;
                dispatchPendingRoute();
                return;
            }
        }

        if (Intent.ACTION_SEND.equals(action) && type != null && "text/plain".equals(type)) {
            String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
            if (sharedText != null && (sharedText.contains("youtube.com") || sharedText.contains("youtu.be"))) {
                pendingShareUrl = extractYouTubeUrl(sharedText);
                dispatchPendingShareUrl();
            }
        }
    }

    private String extractYouTubeUrl(String text) {
        if (text == null) return null;
        try {
            java.util.regex.Pattern pattern = java.util.regex.Pattern.compile(
                "https?://(?:www\\.)?(?:youtube\\.com/(?:watch\\?v=[a-zA-Z0-9_-]+|shorts/[a-zA-Z0-9_-]+|embed/[a-zA-Z0-9_-]+)|youtu\\.be/[a-zA-Z0-9_-]+)[^\\s]*"
            );
            java.util.regex.Matcher matcher = pattern.matcher(text);
            if (matcher.find()) {
                return matcher.group(0);
            }
        } catch (Exception ignored) {
        }
        return text.trim();
    }

    private void dispatchPendingShareUrl() {
        if (pendingShareUrl != null && pageLoaded && getBridge() != null && getBridge().getWebView() != null) {
            try {
                final String safeUrl = pendingShareUrl.replace("'", "\\'");
                String script =
                    "try {" +
                    "  window.localStorage.setItem('pending_youtube_share_url', '" + safeUrl + "');" +
                    "  window.dispatchEvent(new CustomEvent('lifeatlas_youtube_share', { detail: { url: '" + safeUrl + "' } }));" +
                    "} catch (e) { console.error('Share dispatch error', e); }";
                getBridge().getWebView().evaluateJavascript(script, null);
                pendingShareUrl = null;
            } catch (Exception e) {
                e.printStackTrace();
            }
        }
    }

    private void dispatchPendingRoute() {
        if (pendingTargetRoute != null && pageLoaded && getBridge() != null && getBridge().getWebView() != null) {
            try {
                final String route = LaunchRoutes.safePrivateRoute(pendingTargetRoute);
                if (route == null) { pendingTargetRoute = null; return; }
                String script = "window.__atlasPendingRoute=" + JSONObject.quote(route) + ";" +
                    "window.dispatchEvent(new CustomEvent('atlas:open-route',{detail:window.__atlasPendingRoute}));";
                getBridge().getWebView().evaluateJavascript(script, null);
                pendingTargetRoute = null;
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        if (MediaPlaybackService.shouldKeepWebViewAwake() && getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().onResume();
            getBridge().getWebView().resumeTimers();
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        if (MediaPlaybackService.shouldKeepWebViewAwake() && getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().onResume();
            getBridge().getWebView().resumeTimers();
        }
    }

    @Override
    public void onResume() {
        super.onResume();
    }

    @Override
    public void onDetachedFromWindow() {
        if (MediaPlaybackService.shouldKeepWebViewAwake()) {
            return;
        }
        super.onDetachedFromWindow();
    }

    @Override
    public void onDestroy() {
        timeoutHandler.removeCallbacks(slowNetworkWatchdog);
        if (MediaPlaybackService.shouldKeepWebViewAwake()) {
            if (getBridge() != null && getBridge().getWebView() != null) {
                try {
                    android.view.ViewParent parent = getBridge().getWebView().getParent();
                    if (parent instanceof android.view.ViewGroup) {
                        ((android.view.ViewGroup) parent).removeView(getBridge().getWebView());
                    }
                    getBridge().getWebView().onResume();
                    getBridge().getWebView().resumeTimers();
                } catch (Exception ignored) {
                }
            }
        }
        super.onDestroy();
    }
}
