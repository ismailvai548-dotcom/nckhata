package com.nckhata.app;

import android.accounts.Account;
import android.accounts.AccountManager;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.Task;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    private static final int MAX_SHARE_BASE64_LEN = 12 * 1024 * 1024;
    private volatile boolean lastDarkMode = true;
    private ActivityResultLauncher<Intent> googleAccountPickerLauncher;
    private ActivityResultLauncher<IntentSenderRequest> googleAuthLauncher;
    private String pendingGoogleCallbackId = null;
    private boolean pendingGoogleInteractive = false;
    private String pendingGoogleEmail = "";
    private volatile Task<Void> pendingClearTokenTask = null;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        googleAccountPickerLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                String cbId = pendingGoogleCallbackId;
                if (cbId == null || cbId.isEmpty()) return;
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    String chosen = result.getData().getStringExtra(AccountManager.KEY_ACCOUNT_NAME);
                    if (chosen != null && !chosen.trim().isEmpty()) {
                        pendingGoogleEmail = chosen.trim();
                        startGoogleAuthorization(cbId, pendingGoogleEmail, pendingGoogleInteractive);
                    } else {
                        dispatchGoogleAuthResult(cbId, "", "", "CANCELLED");
                    }
                } else {
                    dispatchGoogleAuthResult(cbId, "", "", "CANCELLED");
                }
            }
        );

        googleAuthLauncher = registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            result -> {
                String cbId = pendingGoogleCallbackId;
                if (cbId == null || cbId.isEmpty()) return;
                if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
                    try {
                        AuthorizationResult authResult = Identity.getAuthorizationClient(MainActivity.this)
                            .getAuthorizationResultFromIntent(result.getData());
                        if (isMissingDriveScope(authResult)) {
                            String partialToken = authResult != null ? authResult.getAccessToken() : null;
                            if (partialToken != null && !partialToken.isEmpty()) {
                                clearTokenInternal(partialToken);
                            }
                            dispatchGoogleAuthResult(cbId, "", "", "MISSING_DRIVE_SCOPE");
                            return;
                        }
                        String token = authResult != null ? authResult.getAccessToken() : null;
                        String email = pendingGoogleEmail;
                        if ((email == null || email.isEmpty()) && authResult != null && authResult.toGoogleSignInAccount() != null) {
                            String acctEmail = authResult.toGoogleSignInAccount().getEmail();
                            if (acctEmail != null) email = acctEmail;
                        }
                        if (token != null && !token.isEmpty()) {
                            dispatchGoogleAuthResult(cbId, token, email != null ? email : "", "");
                        } else {
                            dispatchGoogleAuthResult(cbId, "", "", "Empty Google access token");
                        }
                    } catch (Exception e) {
                        String msg = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
                        dispatchGoogleAuthResult(cbId, "", "", msg);
                    }
                } else {
                    dispatchGoogleAuthResult(cbId, "", "", "CANCELLED");
                }
            }
        );

        applySystemBars(true);
        purgeExportCacheDir();

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new NCKhataBridge(), "NCKhataNative");
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (isFinishing() || isDestroyed()) return;
                if (getBridge() == null || getBridge().getWebView() == null) {
                    finish();
                    return;
                }
                WebView webView = getBridge().getWebView();
                webView.evaluateJavascript(
                    "(function(){ return window.__ncKhataHandleBack ? window.__ncKhataHandleBack() : 'exit'; })()",
                    value -> {
                        if (isFinishing() || isDestroyed()) return;
                        if ("\"exit\"".equals(value) || value == null || "null".equals(value)) {
                            finish();
                        }
                    }
                );
            }
        });
    }

    private void purgeExportCacheDir() {
        try {
            File exportsDir = new File(getCacheDir(), "exports");
            if (exportsDir.exists() && exportsDir.isDirectory()) {
                File[] files = exportsDir.listFiles();
                if (files != null) {
                    for (File f : files) {
                        if (f != null && f.isFile()) {
                            //noinspection ResultOfMethodCallIgnored
                            f.delete();
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static String sanitizeExportFilename(String raw, String fallback) {
        if (raw == null) return fallback;
        String safe = raw.trim()
            .replaceAll("[^a-zA-Z0-9._-]", "_")
            .replaceAll("^\\.+", "");
        if (safe.isEmpty() || ".".equals(safe) || "..".equals(safe)) {
            return fallback;
        }
        return safe;
    }

    private File resolveSafeExportFile(String safeName) throws IOException {
        File exportsDir = new File(getCacheDir(), "exports");
        if (!exportsDir.exists() && !exportsDir.mkdirs()) {
            throw new IOException("Cannot create exports dir");
        }
        File outFile = new File(exportsDir, safeName);
        String canonicalBase = exportsDir.getCanonicalPath() + File.separator;
        String canonicalOut = outFile.getCanonicalPath();
        if (!canonicalOut.startsWith(canonicalBase)) {
            throw new SecurityException("Invalid export path");
        }
        return outFile;
    }

    private void applySystemBars(boolean isDark) {
        if (isFinishing() || isDestroyed()) return;
        lastDarkMode = isDark;
        Window window = getWindow();
        if (window == null) return;
        WindowCompat.setDecorFitsSystemWindows(window, true);
        int bgColor = isDark ? 0xFF090A0D : 0xFFF8F9FB;
        window.setStatusBarColor(bgColor);
        window.setNavigationBarColor(bgColor);
        WindowInsetsControllerCompat controller = new WindowInsetsControllerCompat(window, window.getDecorView());
        controller.setAppearanceLightStatusBars(!isDark);
        controller.setAppearanceLightNavigationBars(!isDark);
    }

    private void dispatchGoogleAuthResult(String callbackId, String token, String email, String error) {
        runOnUiThread(() -> {
            if (callbackId != null && callbackId.equals(pendingGoogleCallbackId)) {
                pendingGoogleCallbackId = null;
                pendingGoogleInteractive = false;
                pendingGoogleEmail = "";
            }
            if (isFinishing() || isDestroyed()) return;
            if (getBridge() == null || getBridge().getWebView() == null) return;
            String js = "window.__ncKhataNativeGoogleCallback && window.__ncKhataNativeGoogleCallback("
                + JSONObject.quote(callbackId != null ? callbackId : "") + ","
                + JSONObject.quote(token != null ? token : "") + ","
                + JSONObject.quote(email != null ? email : "") + ","
                + JSONObject.quote(error != null ? error : "") + ");";
            getBridge().getWebView().evaluateJavascript(js, null);
        });
    }

    private void clearTokenInternal(String token) {
        if (token == null || token.trim().isEmpty()) return;
        final String clean = token.trim();
        Runnable clearOp = () -> {
            try {
                pendingClearTokenTask = Identity.getAuthorizationClient(getApplicationContext())
                    .clearToken(ClearTokenRequest.builder().setToken(clean).build());
            } catch (Exception ignored) {
            }
        };
        if (Looper.myLooper() == Looper.getMainLooper()) {
            clearOp.run();
        } else {
            runOnUiThread(clearOp);
        }
    }

    private static boolean isMissingDriveScope(AuthorizationResult authResult) {
        if (authResult == null) return true;
        List<String> granted = authResult.getGrantedScopes();
        if (granted == null || granted.isEmpty()) return true;
        for (String scope : granted) {
            if (scope != null && scope.contains("drive.appdata")) {
                return false;
            }
        }
        return true;
    }

    private void startGoogleAuthorization(String callbackId, String accountEmail, boolean interactive) {
        if (callbackId == null || callbackId.isEmpty()) return;
        Task<Void> clearTask = pendingClearTokenTask;
        if (clearTask != null && !clearTask.isComplete()) {
            clearTask.addOnCompleteListener(task -> runOnUiThread(() -> {
                if (!callbackId.equals(pendingGoogleCallbackId)) return;
                executeGoogleAuthorization(callbackId, accountEmail, interactive);
            }));
            return;
        }
        executeGoogleAuthorization(callbackId, accountEmail, interactive);
    }

    private void executeGoogleAuthorization(String callbackId, String accountEmail, boolean interactive) {
        if (callbackId == null || callbackId.isEmpty()) return;
        List<Scope> scopes = Arrays.asList(
            new Scope("openid"),
            new Scope("email"),
            new Scope("profile"),
            new Scope("https://www.googleapis.com/auth/drive.appdata")
        );
        AuthorizationRequest.Builder reqBuilder = AuthorizationRequest.builder()
            .setRequestedScopes(scopes);
        if (accountEmail != null && !accountEmail.trim().isEmpty()) {
            reqBuilder.setAccount(new Account(accountEmail.trim(), "com.google"));
        }
        Identity.getAuthorizationClient(MainActivity.this)
            .authorize(reqBuilder.build())
            .addOnSuccessListener(authResult -> {
                if (!callbackId.equals(pendingGoogleCallbackId)) return;
                if (authResult.hasResolution()) {
                    if (!interactive) {
                        dispatchGoogleAuthResult(callbackId, "", "", "NEEDS_REAUTH");
                        return;
                    }
                    try {
                        PendingIntent pi = authResult.getPendingIntent();
                        if (pi == null) {
                            dispatchGoogleAuthResult(callbackId, "", "", "Google consent intent unavailable");
                            return;
                        }
                        googleAuthLauncher.launch(new IntentSenderRequest.Builder(pi.getIntentSender()).build());
                    } catch (Exception e) {
                        String msg = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
                        dispatchGoogleAuthResult(callbackId, "", "", msg);
                    }
                } else {
                    if (isMissingDriveScope(authResult)) {
                        String partialToken = authResult.getAccessToken();
                        if (partialToken != null && !partialToken.isEmpty()) {
                            clearTokenInternal(partialToken);
                        }
                        dispatchGoogleAuthResult(callbackId, "", "", "MISSING_DRIVE_SCOPE");
                        return;
                    }
                    String token = authResult.getAccessToken();
                    String resolvedEmail = accountEmail != null ? accountEmail.trim() : "";
                    if (resolvedEmail.isEmpty() && authResult.toGoogleSignInAccount() != null) {
                        String acctEmail = authResult.toGoogleSignInAccount().getEmail();
                        if (acctEmail != null) resolvedEmail = acctEmail;
                    }
                    if (token != null && !token.isEmpty()) {
                        dispatchGoogleAuthResult(callbackId, token, resolvedEmail, "");
                    } else {
                        dispatchGoogleAuthResult(callbackId, "", "", "Empty Google access token");
                    }
                }
            })
            .addOnFailureListener(e -> {
                if (!callbackId.equals(pendingGoogleCallbackId)) return;
                String msg = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
                dispatchGoogleAuthResult(callbackId, "", "", msg);
            });
    }

    private final class NCKhataBridge {
        @JavascriptInterface
        public boolean hasNativeGoogleAuth() {
            return true;
        }

        @JavascriptInterface
        public void requestGoogleAuth(String callbackId, String accountEmail, boolean interactive) {
            final String cleanCbId = callbackId != null ? callbackId : "";
            final String safeEmail = accountEmail != null ? accountEmail.trim() : "";
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) {
                    dispatchGoogleAuthResult(cleanCbId, "", "", "Activity finishing");
                    return;
                }
                if (pendingGoogleCallbackId != null && !pendingGoogleCallbackId.equals(cleanCbId)) {
                    dispatchGoogleAuthResult(pendingGoogleCallbackId, "", "", "SUPERSEDED");
                }
                pendingGoogleCallbackId = cleanCbId;
                pendingGoogleInteractive = interactive;
                pendingGoogleEmail = safeEmail;

                if (interactive && pendingGoogleEmail.isEmpty()) {
                    try {
                        Intent pickerIntent;
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                            pickerIntent = AccountManager.newChooseAccountIntent(
                                null, null, new String[]{"com.google"}, null, null, null, null
                            );
                        } else {
                            @SuppressWarnings("deprecation")
                            Intent legacyPicker = AccountManager.newChooseAccountIntent(
                                null, null, new String[]{"com.google"}, false, null, null, null, null
                            );
                            pickerIntent = legacyPicker;
                        }
                        googleAccountPickerLauncher.launch(pickerIntent);
                        return;
                    } catch (Exception ignored) {
                        // Fall back directly to Identity AuthorizationClient below
                    }
                }
                startGoogleAuthorization(cleanCbId, pendingGoogleEmail, interactive);
            });
        }

        @JavascriptInterface
        public void clearGoogleToken(String token) {
            clearTokenInternal(token);
        }

        @JavascriptInterface
        public void clearExportCache() {
            purgeExportCacheDir();
        }

        @JavascriptInterface
        public boolean exportTextFile(String filename, String mimeType, String content) {
            final String safeName = sanitizeExportFilename(filename, "nc_khata_export.txt");
            final String safeMime = (mimeType == null || mimeType.trim().isEmpty())
                ? "text/plain"
                : mimeType.split(";")[0].trim();
            final String body = content != null ? content : "";

            try {
                File outFile = resolveSafeExportFile(safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile, false)) {
                    fos.write(body.getBytes(StandardCharsets.UTF_8));
                    fos.flush();
                }
                final Uri uri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    outFile
                );
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    try {
                        Intent sendIntent = new Intent(Intent.ACTION_SEND);
                        sendIntent.setType(safeMime);
                        sendIntent.putExtra(Intent.EXTRA_STREAM, uri);
                        sendIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                        sendIntent.setClipData(ClipData.newRawUri("", uri));
                        sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        Intent chooser = Intent.createChooser(sendIntent, safeName);
                        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(chooser);
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "Could not share exported file", Toast.LENGTH_SHORT).show();
                    }
                });
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean shareBase64Image(String filename, String base64DataUrl) {
            if (base64DataUrl == null || base64DataUrl.length() > MAX_SHARE_BASE64_LEN) {
                return false;
            }
            final String safeName = sanitizeExportFilename(filename, "nc_khata_receipt.png");
            try {
                String pureBase64 = base64DataUrl;
                int commaIdx = pureBase64.indexOf(',');
                if (commaIdx >= 0) {
                    pureBase64 = pureBase64.substring(commaIdx + 1);
                }
                byte[] bytes = Base64.decode(pureBase64, Base64.DEFAULT);
                File outFile = resolveSafeExportFile(safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile, false)) {
                    fos.write(bytes);
                    fos.flush();
                }
                final Uri uri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    outFile
                );
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    try {
                        Intent sendIntent = new Intent(Intent.ACTION_SEND);
                        sendIntent.setType("image/png");
                        sendIntent.putExtra(Intent.EXTRA_STREAM, uri);
                        sendIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
                        sendIntent.setClipData(ClipData.newRawUri("", uri));
                        sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        Intent chooser = Intent.createChooser(sendIntent, safeName);
                        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(chooser);
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "Could not share image", Toast.LENGTH_SHORT).show();
                    }
                });
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean openExternalUrl(String url) {
            if (url == null || url.trim().isEmpty()) return false;
            final String target = url.trim();
            final boolean isDial = target.startsWith("tel:");
            final boolean isAllowed = isDial || target.startsWith("sms:") || target.startsWith("https://") || target.startsWith("http://");
            if (!isAllowed) return false;

            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                try {
                    Intent intent = new Intent(isDial ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, Uri.parse(target));
                    startActivity(intent);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "No compatible app found", Toast.LENGTH_SHORT).show();
                }
            });
            return true;
        }

        @JavascriptInterface
        public void setSystemBars(boolean isDark) {
            runOnUiThread(() -> applySystemBars(isDark));
        }

        @JavascriptInterface
        public void setSystemBarHex(String bgHex, boolean lightIcons) {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                Window window = getWindow();
                if (window == null) return;
                try {
                    WindowCompat.setDecorFitsSystemWindows(window, true);
                    int parsed = Color.parseColor(bgHex);
                    window.setStatusBarColor(parsed);
                    window.setNavigationBarColor(parsed);
                    WindowInsetsControllerCompat controller = new WindowInsetsControllerCompat(window, window.getDecorView());
                    controller.setAppearanceLightStatusBars(lightIcons);
                    controller.setAppearanceLightNavigationBars(lightIcons);
                } catch (Exception e) {
                    applySystemBars(!lightIcons);
                }
            });
        }

        @JavascriptInterface
        public boolean printPage(String jobName) {
            final String safeJob = (jobName == null || jobName.trim().isEmpty())
                ? "NC Khata Statement"
                : jobName.trim();
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) return;
                try {
                    if (getBridge() == null) return;
                    WebView webView = getBridge().getWebView();
                    if (webView == null) return;
                    PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                    if (pm == null) return;
                    pm.print(
                        safeJob,
                        webView.createPrintDocumentAdapter(safeJob),
                        new PrintAttributes.Builder().build()
                    );
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Print failed", Toast.LENGTH_SHORT).show();
                }
            });
            return true;
        }
    }
}
