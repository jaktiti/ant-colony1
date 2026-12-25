package com.antcolony.rts;

import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Ant Colony — Native Android BridgeActivity
 * 1. Applies Android 15+ Edge-to-Edge WindowInsets safe-area padding so system bars never cover the HUD.
 * 2. Exposes `window.antAndroidUpdater` for real in-app APK downloading, ZIP/APK integrity verification,
 *    one-tap Unknown Sources permission guidance, and native FileProvider PackageInstaller launch.
 */
public class MainActivity extends BridgeActivity {
    private final ExecutorService updaterExecutor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean isDownloading = new AtomicBoolean(false);
    private final AtomicBoolean cancelRequested = new AtomicBoolean(false);
    private boolean bridgeAttached = false;
    private volatile File pendingApkFile = null;
    private volatile String pendingVersion = "";
    private volatile boolean waitingForInstallPermission = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        int bgColor = Color.parseColor("#070504");
        getWindow().getDecorView().setBackgroundColor(bgColor);
        getWindow().setStatusBarColor(bgColor);
        getWindow().setNavigationBarColor(bgColor);

        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(bgColor);
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }

        attachUpdaterBridge();
        cleanupOldUpdateFiles();
    }

    @Override
    public void onStart() {
        super.onStart();
        attachUpdaterBridge();
    }

    @Override
    public void onResume() {
        super.onResume();
        if (waitingForInstallPermission && pendingApkFile != null && pendingApkFile.exists()) {
            if (canInstallPackages()) {
                waitingForInstallPermission = false;
                emitUpdateEvent("installing", pendingVersion, 100, pendingApkFile.length(), pendingApkFile.length(), 0, null);
                launchApkInstaller(pendingApkFile);
            }
        }
    }

    @Override
    public void onDestroy() {
        cancelRequested.set(true);
        updaterExecutor.shutdownNow();
        super.onDestroy();
    }

    private void attachUpdaterBridge() {
        if (bridgeAttached) return;
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView webView = this.bridge.getWebView();
            webView.addJavascriptInterface(new AntUpdaterBridge(), "antAndroidUpdater");
            bridgeAttached = true;
        }
    }

    private void cleanupOldUpdateFiles() {
        updaterExecutor.execute(() -> {
            try {
                File updatesDir = new File(getCacheDir(), "updates");
                if (updatesDir.exists() && updatesDir.isDirectory()) {
                    File[] files = updatesDir.listFiles();
                    if (files != null) {
                        for (File f : files) {
                            if (f != null && f.isFile() && !f.equals(pendingApkFile)) {
                                //noinspection ResultOfMethodCallIgnored
                                f.delete();
                            }
                        }
                    }
                }
            } catch (Exception ignored) {
            }
        });
    }

    private boolean canInstallPackages() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return true;
        }
        try {
            return getPackageManager().canRequestPackageInstalls();
        } catch (Exception ignored) {
            return true;
        }
    }

    private void emitUpdateEvent(
        String status,
        String version,
        double percent,
        long transferred,
        long total,
        long bytesPerSecond,
        String errorMessage
    ) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("status", status);
            obj.put("version", version != null ? version : "");
            obj.put("percent", percent);
            obj.put("transferred", transferred);
            obj.put("total", total);
            obj.put("bytesPerSecond", bytesPerSecond);
            if (errorMessage != null && !errorMessage.isEmpty()) {
                obj.put("errorMessage", errorMessage);
            } else {
                obj.put("errorMessage", JSONObject.NULL);
            }

            final String json = obj.toString()
                .replace("\u2028", "\\u2028")
                .replace("\u2029", "\\u2029");
            final String js = "window.dispatchEvent(new CustomEvent('ant-android-update-progress', { detail: " + json + " }));";

            runOnUiThread(() -> {
                try {
                    if (bridge != null && bridge.getWebView() != null) {
                        bridge.getWebView().evaluateJavascript(js, null);
                    }
                } catch (Exception ignored) {
                }
            });
        } catch (Exception ignored) {
        }
    }

    private HttpURLConnection openWithRedirects(String rawUrl) throws Exception {
        String currentUrl = rawUrl;
        for (int hops = 0; hops < 8; hops++) {
            URL url = new URL(currentUrl);
            if (!"https".equalsIgnoreCase(url.getProtocol())) {
                throw new IllegalArgumentException("Seuls les liens HTTPS sécurisés sont autorisés.");
            }
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "Ant-Colony-Android-Updater/1.0");
            conn.setRequestProperty("Accept", "application/octet-stream, */*");
            conn.connect();

            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307
                || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.trim().isEmpty()) {
                    throw new IllegalStateException("Redirection invalide (HTTP " + code + ").");
                }
                URL next = new URL(url, location);
                currentUrl = next.toExternalForm();
                continue;
            }
            return conn;
        }
        throw new IllegalStateException("Trop de redirections pendant le téléchargement.");
    }

    private boolean isValidApkFile(File file) {
        if (file == null || !file.exists() || file.length() < 512L * 1024L) {
            return false;
        }
        byte[] magic = new byte[4];
        try (FileInputStream fis = new FileInputStream(file)) {
            int read = fis.read(magic);
            if (read < 4) return false;
            // APK is a ZIP archive starting with PK\x03\x04
            return magic[0] == 0x50 && magic[1] == 0x4B && magic[2] == 0x03 && magic[3] == 0x04;
        } catch (Exception e) {
            return false;
        }
    }

    private void triggerInstallFlow(File apkFile, String version) {
        if (apkFile == null || !apkFile.exists()) {
            emitUpdateEvent("error", version, 0, 0, 0, 0, "Le fichier de mise à jour est introuvable.");
            return;
        }

        if (!canInstallPackages()) {
            waitingForInstallPermission = true;
            emitUpdateEvent(
                "permission_required",
                version,
                100,
                apkFile.length(),
                apkFile.length(),
                0,
                null
            );
            return;
        }

        waitingForInstallPermission = false;
        emitUpdateEvent("installing", version, 100, apkFile.length(), apkFile.length(), 0, null);
        launchApkInstaller(apkFile);
    }

    private void launchApkInstaller(File apkFile) {
        runOnUiThread(() -> {
            try {
                Uri apkUri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    apkFile
                );
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            } catch (Exception e) {
                emitUpdateEvent(
                    "error",
                    pendingVersion,
                    100,
                    apkFile.length(),
                    apkFile.length(),
                    0,
                    "Impossible d'ouvrir l'installateur Android : " + e.getMessage()
                );
            }
        });
    }

    private class AntUpdaterBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return true;
        }

        @JavascriptInterface
        public boolean canRequestPackageInstalls() {
            return canInstallPackages();
        }

        @JavascriptInterface
        public void openUnknownSourcesSettings() {
            waitingForInstallPermission = true;
            runOnUiThread(() -> {
                try {
                    Intent intent;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        intent = new Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + getPackageName())
                        );
                    } else {
                        intent = new Intent(Settings.ACTION_SECURITY_SETTINGS);
                    }
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(intent);
                } catch (Exception e) {
                    emitUpdateEvent(
                        "error",
                        pendingVersion,
                        100,
                        0,
                        0,
                        0,
                        "Impossible d'ouvrir les paramètres d'installation."
                    );
                }
            });
        }

        @JavascriptInterface
        public boolean hasDownloadedApk() {
            return pendingApkFile != null && pendingApkFile.exists() && isValidApkFile(pendingApkFile);
        }

        @JavascriptInterface
        public boolean installDownloadedApk() {
            if (pendingApkFile == null || !pendingApkFile.exists()) {
                return false;
            }
            triggerInstallFlow(pendingApkFile, pendingVersion);
            return true;
        }

        @JavascriptInterface
        public void cancelDownload() {
            cancelRequested.set(true);
        }

        @JavascriptInterface
        public void downloadAndInstallApk(String rawUrl, String rawVersion) {
            final String safeVersion = (rawVersion != null ? rawVersion : "latest")
                .replaceAll("[^0-9A-Za-z._-]", "");
            if (rawUrl == null || !rawUrl.startsWith("https://")) {
                emitUpdateEvent("error", safeVersion, 0, 0, 0, 0, "Lien de téléchargement APK invalide.");
                return;
            }
            if (!isDownloading.compareAndSet(false, true)) {
                return;
            }
            cancelRequested.set(false);
            pendingVersion = safeVersion;

            updaterExecutor.execute(() -> {
                HttpURLConnection conn = null;
                File tmpFile = null;
                try {
                    emitUpdateEvent("downloading", safeVersion, 1, 0, 0, 0, null);

                    conn = openWithRedirects(rawUrl);
                    int status = conn.getResponseCode();
                    if (status != HttpURLConnection.HTTP_OK) {
                        throw new IllegalStateException("Téléchargement GitHub refusé (HTTP " + status + ").");
                    }

                    long totalBytes = Build.VERSION.SDK_INT >= Build.VERSION_CODES.N
                        ? conn.getContentLengthLong()
                        : conn.getContentLength();
                    if (totalBytes < 0) totalBytes = 0;

                    File updatesDir = new File(getCacheDir(), "updates");
                    if (!updatesDir.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        updatesDir.mkdirs();
                    }

                    File finalFile = new File(updatesDir, "Ant-Colony-" + safeVersion + ".apk");
                    tmpFile = new File(updatesDir, "Ant-Colony-" + safeVersion + ".apk.tmp");
                    if (tmpFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        tmpFile.delete();
                    }

                    byte[] buffer = new byte[64 * 1024];
                    long transferred = 0;
                    long lastEmitMs = System.currentTimeMillis();
                    long lastBytes = 0;

                    try (InputStream in = new BufferedInputStream(conn.getInputStream());
                         FileOutputStream out = new FileOutputStream(tmpFile)) {
                        int n;
                        while ((n = in.read(buffer)) != -1) {
                            if (cancelRequested.get()) {
                                throw new InterruptedException("Téléchargement annulé.");
                            }
                            out.write(buffer, 0, n);
                            transferred += n;

                            long now = System.currentTimeMillis();
                            if (now - lastEmitMs >= 180) {
                                double dtSec = Math.max(0.05, (now - lastEmitMs) / 1000.0);
                                long bps = Math.round((transferred - lastBytes) / dtSec);
                                double pct = totalBytes > 0
                                    ? Math.min(99.0, (transferred * 100.0) / totalBytes)
                                    : Math.min(95.0, (transferred * 100.0) / (15.0 * 1024.0 * 1024.0));
                                emitUpdateEvent(
                                    "downloading",
                                    safeVersion,
                                    pct,
                                    transferred,
                                    totalBytes > 0 ? totalBytes : transferred,
                                    bps,
                                    null
                                );
                                lastEmitMs = now;
                                lastBytes = transferred;
                            }
                        }
                        out.flush();
                    }

                    emitUpdateEvent("verifying", safeVersion, 100, transferred, totalBytes > 0 ? totalBytes : transferred, 0, null);

                    if (!isValidApkFile(tmpFile)) {
                        throw new IllegalStateException("Le fichier APK téléchargé est corrompu ou incomplet.");
                    }

                    if (finalFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        finalFile.delete();
                    }
                    if (!tmpFile.renameTo(finalFile)) {
                        throw new IllegalStateException("Impossible de finaliser le fichier APK local.");
                    }
                    tmpFile = null;
                    pendingApkFile = finalFile;

                    triggerInstallFlow(finalFile, safeVersion);
                } catch (InterruptedException cancelled) {
                    emitUpdateEvent("apk_update_required", safeVersion, 0, 0, 0, 0, null);
                } catch (Exception err) {
                    String msg = err.getMessage() != null ? err.getMessage() : "Erreur pendant le téléchargement.";
                    emitUpdateEvent("error", safeVersion, 0, 0, 0, 0, msg);
                } finally {
                    if (tmpFile != null && tmpFile.exists()) {
                        //noinspection ResultOfMethodCallIgnored
                        tmpFile.delete();
                    }
                    if (conn != null) {
                        conn.disconnect();
                    }
                    isDownloading.set(false);
                }
            });
        }
    }
}
