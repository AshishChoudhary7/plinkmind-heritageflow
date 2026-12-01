package world.plinkmind.audienceflow;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.WindowManager;
import android.net.http.SslError;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.content.Context;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Looper;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Plinkmind visitor app for Android.
 *
 * The visitor guide (map, ticket, crowd levels) is loaded live from the site server on the laptop, over the site's
 * Wi-Fi. The AR pages (ruin restoration on the site card, and the walking guide) are built into the app and served
 * from https://appassets.androidplatform.net: that address counts as secure, so the camera is allowed without any
 * certificate or Chrome flag.
 */
public class MainActivity extends Activity {
    static final String APP_HOST = "appassets.androidplatform.net";
    static final String START_PAGE = "https://" + APP_HOST + "/app/start.html";
    static final int CAMERA_REQUEST = 7;
    static final int LOCATION_REQUEST = 8;
    static final int NATIVE_LOCATION_REQUEST = 9;

    private WebView web;
    private PermissionRequest pendingCamera;
    private String pendingGeoOrigin;
    private GeolocationPermissions.Callback pendingGeo;
    private LocationManager locationManager;
    private LocationListener locationListener;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(Color.parseColor("#14213d"));

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#14213d"));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setGeolocationEnabled(true);
        // the visitor page's GPS comes from the app (Android's own location service): WebView geolocation is unreliable
        web.addJavascriptInterface(new NativeLocation(), "PlinkmindNative");
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        // lets the visitor app know it is inside the app, so it shows the live AR buttons
        s.setUserAgentString(s.getUserAgentString() + " PlinkmindApp/" + BuildInfo.VERSION);

        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());

        if (saved != null) web.restoreState(saved);
        else open(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        open(intent);
    }

    /** A scanned visitor QR opens that site; otherwise the start page, which goes on to the last site used. */
    private void open(Intent intent) {
        Uri data = intent == null ? null : intent.getData();
        if (data != null && ("http".equals(data.getScheme()) || "https".equals(data.getScheme()))) {
            prefs().edit().putString("server", data.getScheme() + "://" + data.getAuthority()).apply();
            web.loadUrl(data.toString());
        } else {
            web.loadUrl(START_PAGE + "?last=" + Uri.encode(prefs().getString("server", "")));
        }
    }

    private SharedPreferences prefs() {
        return getSharedPreferences("plinkmind", MODE_PRIVATE);
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    // ------------------------------------------------------------------ built-in pages (AR + start page)
    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (!APP_HOST.equals(u.getHost())) return null;          // everything else loads normally
            String path = u.getPath() == null ? "" : u.getPath();
            if (path.endsWith("/")) path += "index.html";
            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            headers.put("Cache-Control", "no-cache");
            try {
                InputStream in = getAssets().open("web" + path);
                return new WebResourceResponse(mime(path), mime(path).startsWith("text") ? "utf-8" : null,
                        200, "OK", headers, in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers, null);
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            String scheme = req.getUrl().getScheme();
            if ("http".equals(scheme) || "https".equals(scheme)) {
                Uri u = req.getUrl();
                if (!APP_HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith("/visitor")) {
                    prefs().edit().putString("server", scheme + "://" + u.getAuthority()).apply();
                }
                return false;                                         // stay inside the app
            }
            if ("intent".equals(scheme)) {                // e.g. Google's AR viewer (Scene Viewer) for "Place it in your room"
                try {
                    Intent it = Intent.parseUri(req.getUrl().toString(), Intent.URI_INTENT_SCHEME);
                    it.addCategory(Intent.CATEGORY_BROWSABLE);
                    it.setComponent(null);
                    startActivity(it);
                } catch (Exception e) {                       // not installed: go to the page's fallback, if it gave one
                    try {
                        String fb = Intent.parseUri(req.getUrl().toString(), Intent.URI_INTENT_SCHEME)
                                .getStringExtra("browser_fallback_url");
                        if (fb != null) view.loadUrl(fb);
                    } catch (Exception ignored) { }
                }
                return true;
            }
            try { startActivity(new Intent(Intent.ACTION_VIEW, req.getUrl())); } catch (Exception ignored) { }
            return true;
        }

        /**
         * The site server uses its own certificate (no public certificate authority), so the phone can't check it.
         * Accept it only for addresses on the local network (the laptop on the site Wi-Fi); refuse everywhere else.
         */
        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            String host = Uri.parse(error.getUrl()).getHost();
            if (isLocalHost(host)) handler.proceed();
            else handler.cancel();
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            // the laptop can't be reached: go back to the start page so the address can be checked
            if (req.isForMainFrame() && !APP_HOST.equals(req.getUrl().getHost())) {
                view.loadUrl(START_PAGE + "?error=1&last=" + Uri.encode(prefs().getString("server", "")));
            }
        }
    }

    // ------------------------------------------------------------------ native GPS for the visitor page
    // The page calls PlinkmindNative.start(); readings come back as window.plinkmindLocation(lat, lon, accuracy),
    // problems as window.plinkmindLocationError(code): 1 = not allowed, 2 = no reading, 4 = phone location off.
    private class NativeLocation {
        @JavascriptInterface public boolean available() { return true; }
        @JavascriptInterface public void start() { runOnUiThread(MainActivity.this::startNativeLocation); }
        @JavascriptInterface public void stop() { runOnUiThread(MainActivity.this::stopNativeLocation); }
    }

    private boolean pageMayUseLocation() {
        String url = web.getUrl();
        if (url == null) return false;
        String host = Uri.parse(url).getHost();
        return host != null && (isLocalHost(host) || (url.startsWith("https://") && isOurOnlineHost(host)));
    }

    private boolean hasLocationPermission() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void startNativeLocation() {
        if (!pageMayUseLocation()) { locationError(1); return; }
        if (!hasLocationPermission()) {
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION}, NATIVE_LOCATION_REQUEST);
            return;
        }
        stopNativeLocation();
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (locationManager == null) { locationError(2); return; }
        boolean gpsOn = locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER);
        boolean netOn = locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
        if (!gpsOn && !netOn) { locationError(4); return; }
        locationListener = new LocationListener() {
            @Override public void onLocationChanged(Location l) { sendLocation(l); }
            @Override public void onStatusChanged(String provider, int status, Bundle extras) { }
            @Override public void onProviderEnabled(String provider) { }
            @Override public void onProviderDisabled(String provider) {
                if (locationManager != null && !locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)
                        && !locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) locationError(4);
            }
        };
        try {
            Location best = null;
            for (String p : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER}) {
                if (!locationManager.isProviderEnabled(p)) continue;
                locationManager.requestLocationUpdates(p, 1000, 0, locationListener, Looper.getMainLooper());
                Location last = locationManager.getLastKnownLocation(p);
                if (last != null && System.currentTimeMillis() - last.getTime() < 120000
                        && (best == null || last.getAccuracy() < best.getAccuracy())) best = last;
            }
            if (best != null) sendLocation(best);         // a recent fix straight away, while GPS warms up
        } catch (SecurityException e) {
            locationError(1);
        }
    }

    private void stopNativeLocation() {
        if (locationManager != null && locationListener != null) locationManager.removeUpdates(locationListener);
        locationListener = null;
    }

    private void sendLocation(Location l) {
        web.evaluateJavascript("window.plinkmindLocation&&window.plinkmindLocation(" + l.getLatitude() + ","
                + l.getLongitude() + "," + (l.hasAccuracy() ? l.getAccuracy() : 50) + ")", null);
    }

    private void locationError(int code) {
        web.evaluateJavascript("window.plinkmindLocationError&&window.plinkmindLocationError(" + code + ")", null);
    }

    @Override
    protected void onDestroy() {
        stopNativeLocation();
        super.onDestroy();
    }

    /** localhost, *.lan / *.local names and private IPv4 ranges (10.x, 172.16-31.x, 192.168.x) */
    // an online site the visitor opened over https (a real certificate); location still needs their OK twice
    static boolean isOurOnlineHost(String host) {
        return host.contains(".");
    }

    static boolean isLocalHost(String host) {
        if (host == null) return false;
        if (host.equals("localhost") || host.endsWith(".lan") || host.endsWith(".local")) return true;
        String[] p = host.split("\\.");
        if (p.length != 4) return false;
        try {
            int a = Integer.parseInt(p[0]), b = Integer.parseInt(p[1]);
            return a == 10 || a == 127 || (a == 172 && b >= 16 && b <= 31) || (a == 192 && b == 168);
        } catch (NumberFormatException e) {
            return false;
        }
    }

    static String mime(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".wasm")) return "application/wasm";
        if (p.endsWith(".glb")) return "model/gltf-binary";
        if (p.endsWith(".mp4")) return "video/mp4";
        return "application/octet-stream";
    }

    // ------------------------------------------------------------------ camera for the AR pages
    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            runOnUiThread(() -> {
                boolean wantsCamera = false;
                for (String r : request.getResources()) {
                    if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) wantsCamera = true;
                }
                if (!wantsCamera) { request.deny(); return; }
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                } else {
                    pendingCamera = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_REQUEST);
                }
            });
        }

        // the visitor app's automatic position (only on the site's own server, after the visitor opts in there)
        @Override
        public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
            String host = Uri.parse(origin).getHost();
            if (host == null || !(isLocalHost(host) || isOurOnlineHost(host))) {
                callback.invoke(origin, false, false);
                return;
            }
            if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                callback.invoke(origin, true, false);
            } else {
                pendingGeoOrigin = origin;
                pendingGeo = callback;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION_REQUEST);
            }
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code == NATIVE_LOCATION_REQUEST) {
            if (hasLocationPermission()) startNativeLocation(); else locationError(1);
            return;
        }
        if (code == LOCATION_REQUEST && pendingGeo != null) {
            boolean ok = false;
            for (int r : results) if (r == PackageManager.PERMISSION_GRANTED) ok = true;
            pendingGeo.invoke(pendingGeoOrigin, ok, false);
            pendingGeo = null;
            pendingGeoOrigin = null;
            return;
        }
        if (code != CAMERA_REQUEST || pendingCamera == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) {
            pendingCamera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            pendingCamera.deny();
        }
        pendingCamera = null;
    }
}
