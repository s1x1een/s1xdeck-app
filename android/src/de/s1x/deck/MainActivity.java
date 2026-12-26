package de.s1x.deck;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.io.IOException;
import java.io.InputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.Proxy;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/** Finds the PC in the WLAN or on the USB cable and shows the deck that s1xdeck.exe serves. Remembers several PCs. */
public class MainActivity extends Activity {
    static final int PORT = 7619;
    SharedPreferences prefs;
    WebView web;
    Pcs pcs;
    View searching;
    TextView hint;
    Button wlan, usb, developer;
    LinearLayout known; // the PCs used so far
    Scanner scanner;
    String wanted = ""; // the token of the one PC to look for, "" is any known one, NEW one that is not known yet
    static final String NEW = "new";
    ValueCallback<Uri[]> fileResult;
    volatile int search; // counts up, so an outdated search thread stops by itself
    volatile boolean visible;
    boolean asked;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = prefs(this);
        turnAsChosen();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        FrameLayout root = new FrameLayout(this);
        web = new WebView(this);
        web.setBackgroundColor(getColor(R.color.bg));
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setTextZoom(100); // the deck sizes its text by button size
        web.getSettings().setUserAgentString(web.getSettings().getUserAgentString() + " s1xdeck-app");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.addJavascriptInterface(new Page(), "s1xdeckApp");
        web.setDownloadListener((url, agent, disposition, type, size) -> { // the saved deck
            if (Build.VERSION.SDK_INT < 29) { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); return; } // would need a permission here, the browser has it
            DownloadManager.Request file = new DownloadManager.Request(Uri.parse(url)).setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            file.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, URLUtil.guessFileName(url, disposition, type));
            getSystemService(DownloadManager.class).enqueue(file);
        });
        root.addView(web);
        root.addView(searching = searchScreen());
        setContentView(root);
        pcs = Pcs.load(prefs);

        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets i = insets.getInsets(WindowInsets.Type.ime() | WindowInsets.Type.displayCutout());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        if (!follow(getIntent())) find();
    }

    /** The camera of the phone, or a page, saw our QR code: https://s1xdeck.pages.dev/c#192.168.178.20:7619/123456 */
    @Override
    protected void onNewIntent(Intent intent) { super.onNewIntent(intent); follow(intent); }

    boolean follow(Intent intent) { return intent != null && intent.getData() != null && follow(intent.getData().toString()); }
    boolean follow(String link) {
        Matcher m = Pattern.compile("(\\d{1,3}(?:\\.\\d{1,3}){3})(?::7619)?/(?:\\?c=)?(\\d{6})$").matcher(link);
        if (!m.find() || !atHome(m.group(1))) return false;
        search++;
        web.loadUrl("http://" + m.group(1) + ":" + PORT + "/?c=" + m.group(2));
        return true;
    }
    /** Anyone can make a QR code or a link. It must never lead the app to a server on the internet. */
    static boolean atHome(String address) {
        try { InetAddress a = InetAddress.getByName(address); return a.isSiteLocalAddress() || a.isLinkLocalAddress(); } catch (IOException e) { return false; }
    }

    @Override
    protected void onStart() { super.onStart(); visible = true; }
    @Override
    protected void onStop() { super.onStop(); visible = false; closeScanner(); }

    /** Notes which PC this page is from. After pairing the page moves to /?t=<token>. */
    void arrived(String url) {
        Uri at = Uri.parse(url);
        if (at.getQueryParameter("t") != null) { pcs.used(at.getQueryParameter("t"), at.getHost()); wanted = ""; }
    }

    void turnAsChosen() {
        String how = prefs.getString("turn", "auto");
        setRequestedOrientation(how.equals("wide") ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : how.equals("high") ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT : ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
    }

    int px(int dp) { return Math.round(dp * getResources().getDisplayMetrics().density); }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("MainActivity", MODE_PRIVATE); }

    /** The language chosen in s1xdeck, before that the one of the phone. */
    static String text(Context c, String german, String english) {
        return prefs(c).getString("lang", Locale.getDefault().getLanguage()).equals("de") ? german : english;
    }
    String text(String german, String english) { return text(this, german, english); }

    /** What the deck page, which only ever comes from the PC, may call. */
    class Page {
        volatile String parts = "[]";
        /** What the notification shows with symbols, see Connected. Comes before connected(). */
        @JavascriptInterface
        public void parts(String json) { parts = json; }

        @JavascriptInterface
        public void connected(String title, String text, String lang) {
            runOnUiThread(() -> {
                if (!lang.equals(prefs.getString("lang", null))) prefs.edit().putString("lang", lang).apply();
                if (!title.isEmpty() && !asked && Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                    asked = true;
                    requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 2);
                }
                Connected.show(MainActivity.this, title, text, parts);
            });
        }

        /** The PC says what it is called. A name the user gave stays. */
        @JavascriptInterface
        public void pc(String name) {
            runOnUiThread(() -> {
                String url = web.getUrl();
                if (url == null) return; // closed in the meantime
                arrived(url); // the pictures of the page are still loading, so onPageFinished comes later
                Pcs.Pc now = pcs.now();
                if (now != null && !now.own) { now.name = name; pcs.save(); }
            });
        }

        // The list for the settings in the deck. Never hands out a token.
        @JavascriptInterface
        public String pcs() { return pcs.names(); }
        @JavascriptInterface
        public void usePc(int i) { runOnUiThread(() -> { if (i < pcs.all.size()) use(pcs.all.get(i)); }); }
        @JavascriptInterface
        public void forgetPc(int i) { runOnUiThread(() -> { if (i < pcs.all.size()) { pcs.all.remove(i); pcs.save(); } }); }
        @JavascriptInterface
        public void renamePc(int i, String name) { runOnUiThread(() -> { if (i < pcs.all.size()) pcs.all.get(i).call(name); pcs.save(); }); }
        @JavascriptInterface
        public void addPc() { runOnUiThread(() -> { wanted = NEW; find(); }); }

        /** "wide" or "high" holds the deck that way, "auto" turns with the phone, even if its rotation is locked. */
        @JavascriptInterface
        public void turn(String how) { runOnUiThread(() -> { prefs.edit().putString("turn", how).apply(); turnAsChosen(); }); }
        @JavascriptInterface
        public String turned() { return prefs.getString("turn", "auto"); }

        /** What this phone is called, for the list on the PC. */
        @JavascriptInterface
        public String device() {
            String name = Settings.Global.getString(getContentResolver(), "device_name"), maker = Build.MANUFACTURER;
            if (name != null && !name.isEmpty()) return name;
            return Build.MODEL.toLowerCase(Locale.ROOT).startsWith(maker.toLowerCase(Locale.ROOT)) ? Build.MODEL : maker.substring(0, 1).toUpperCase(Locale.ROOT) + maker.substring(1) + " " + Build.MODEL;
        }

        @JavascriptInterface
        public void lost() { runOnUiThread(() -> Connected.lost(MainActivity.this)); }
    }

    View searchScreen() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundResource(R.drawable.glass);
        int pad = px(24);
        box.setPadding(pad, pad, pad, pad);
        TextView title = new TextView(this);
        title.setText(text("Suche deinen PC …", "Looking for your PC …"));
        title.setTextSize(22);
        title.setGravity(Gravity.CENTER);
        hint = new TextView(this);
        hint.setTextSize(16);
        hint.setGravity(Gravity.CENTER);
        hint.setPadding(0, pad / 2, 0, pad);
        Button manual = key(text("Adresse von Hand eingeben", "Enter the address by hand"), v -> askAddress());
        LinearLayout ways = new LinearLayout(this);
        ways.addView(wlan = key(text("WLAN", "Wi-Fi"), v -> choose(false)), new LinearLayout.LayoutParams(0, px(50), 1));
        ways.addView(new View(this), new LinearLayout.LayoutParams(px(8), 0));
        ways.addView(usb = key(text("USB-Kabel", "USB cable"), v -> choose(true)), new LinearLayout.LayoutParams(0, px(50), 1));
        developer = key(text("Entwicklermodus einschalten", "Turn on developer mode"), v -> openDeveloper());
        Button scan = key(text("QR-Code scannen", "Scan QR code"), v -> openScanner());
        scan.setBackgroundResource(R.drawable.key_on);
        known = new LinearLayout(this);
        known.setOrientation(LinearLayout.VERTICAL);
        box.addView(title);
        box.addView(hint);
        box.addView(known, new LinearLayout.LayoutParams(-1, -2));
        box.addView(ways, new LinearLayout.LayoutParams(-1, -2));
        for (Button b : new Button[] { developer, scan, manual }) {
            LinearLayout.LayoutParams below = new LinearLayout.LayoutParams(-1, px(50));
            below.topMargin = px(8);
            box.addView(b, below);
        }
        // Centered, at most 400dp wide, and it scrolls where the screen is too low.
        int narrow = Math.min(getResources().getDisplayMetrics().widthPixels, getResources().getDisplayMetrics().heightPixels); // also fits after turning
        FrameLayout middle = new FrameLayout(this);
        middle.setPadding(px(16), px(16), px(16), px(16));
        middle.addView(box, new FrameLayout.LayoutParams(Math.min(px(400), narrow - px(32)), -2, Gravity.CENTER));
        ScrollView all = new ScrollView(this);
        all.setFillViewport(true);
        all.setBackgroundResource(R.drawable.bg);
        all.addView(middle);
        return all;
    }

    Button key(String name, View.OnClickListener tap) {
        Button b = new Button(this);
        b.setText(name);
        b.setAllCaps(false);
        b.setTextSize(15);
        b.setBackgroundResource(R.drawable.key);
        b.setStateListAnimator(null);
        b.setOnClickListener(tap);
        return b;
    }

    /** One line for each PC: tap to connect, hold to name or delete it. */
    void showKnown() {
        known.removeAllViews();
        for (Pcs.Pc pc : pcs.all) {
            boolean now = wanted.equals(pc.token);
            Button b = key(pc.name, v -> use(pc));
            b.setBackgroundResource(now ? R.drawable.key_on : R.drawable.key);
            b.setOnLongClickListener(v -> {
                new AlertDialog.Builder(this).setTitle(pc.name).setItems(new String[] { text("Verbinden", "Connect"), text("Name geben", "Give it a name"), text("Löschen", "Delete") }, (d, what) -> {
                    if (what == 0) use(pc);
                    else if (what == 1) askName(pc);
                    else { pcs.all.remove(pc); pcs.save(); if (now) wanted = ""; find(); }
                }).show();
                return true;
            });
            LinearLayout.LayoutParams place = new LinearLayout.LayoutParams(-1, px(54));
            place.bottomMargin = px(8);
            known.addView(b, place);
        }
    }

    void use(Pcs.Pc pc) { wanted = pc.token; find(); }

    void askName(Pcs.Pc pc) {
        EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        input.setText(pc.name);
        input.setSelectAllOnFocus(true); // typing replaces the old name
        ask(text("Wie soll dieser PC heißen?", "What should this PC be called?"), null, input, text("Speichern", "Save"), () -> { pc.call(input.getText().toString()); pcs.save(); showKnown(); });
    }

    void ask(String title, String message, EditText input, String yes, Runnable done) {
        FrameLayout box = new FrameLayout(this);
        int side = px(20);
        box.setPadding(side, 0, side, 0);
        box.addView(input);
        new AlertDialog.Builder(this).setTitle(title).setMessage(message).setView(box).setNegativeButton(text("Abbrechen", "Cancel"), null).setPositiveButton(yes, (d, w) -> done.run()).show();
    }

    /** Where one turns it on, or the page with the build number that has to be tapped seven times before. */
    void openDeveloper() {
        boolean on = Settings.Global.getInt(getContentResolver(), Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0) == 1;
        Toast.makeText(this, on ? text("Schalte „USB-Debugging“ ein.", "Turn on “USB debugging”.") : text("Tippe 7-mal auf „Buildnummer“ (Samsung: unter „Softwareinformationen“). Dann hier noch einmal drücken.", "Tap “Build number” 7 times (Samsung: under “Software information”). Then press this again."), Toast.LENGTH_LONG).show();
        try { startActivity(new Intent(on ? Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS : Settings.ACTION_DEVICE_INFO_SETTINGS)); }
        catch (ActivityNotFoundException e) { startActivity(new Intent(Settings.ACTION_SETTINGS)); }
    }

    void openScanner() {
        if (checkSelfPermission("android.permission.CAMERA") != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[] { "android.permission.CAMERA" }, 3); return; }
        if (scanner != null) return;
        scanner = new Scanner(this, text("Halte den QR-Code aus s1xdeck am PC vor die Kamera.", "Point the camera at the QR code in s1xdeck on the PC."), link -> {
            if (!follow(link)) return false;
            closeScanner();
            return true;
        }, this::closeScanner);
        ((FrameLayout) searching.getParent()).addView(scanner);
    }
    void closeScanner() {
        if (scanner == null) return;
        ((FrameLayout) scanner.getParent()).removeView(scanner);
        scanner = null;
    }
    @Override
    public void onRequestPermissionsResult(int request, String[] what, int[] granted) {
        if (request == 3 && granted.length > 0 && granted[0] == PackageManager.PERMISSION_GRANTED) openScanner();
    }
    @Override
    public void onBackPressed() { if (scanner != null) closeScanner(); else super.onBackPressed(); }

    void choose(boolean cable) {
        prefs.edit().putBoolean("usb", cable).apply();
        find();
    }

    void askAddress() {
        EditText input = new EditText(this);
        input.setHint("192.168.178.20");
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setText(prefs.getString("host", ""));
        ask(text("Adresse vom PC", "Address of the PC"), text("Steht am PC in s1xdeck unter „Einstellungen“.", "You find it on the PC in s1xdeck under “Settings”."), input, text("Verbinden", "Connect"), () -> {
            String host = input.getText().toString().trim().replaceFirst("^https?://", "").replaceFirst("[:/].*$", "");
            if (!host.isEmpty()) open(host, wanted.equals(NEW) ? "" : wanted.isEmpty() && !pcs.all.isEmpty() ? pcs.all.get(0).token : wanted);
        });
    }

    // ---- finding the PC ----

    void find() {
        int mine = ++search;
        searching.setVisibility(View.VISIBLE);
        boolean cable = prefs.getBoolean("usb", false);
        hint.setText(cable ? text("Schalte am PC in s1xdeck unter Handys → USB-Kabel „Android am Kabel“ ein, am Handy „USB-Debugging“, und steck das Kabel ein.", "On the PC in s1xdeck, turn on “Android by cable” under Phones → USB cable, on the phone “USB debugging”, and plug in the cable.")
            : text("Starte s1xdeck am PC. Handy und PC müssen im selben WLAN sein.", "Start s1xdeck on the PC. Phone and PC must be in the same Wi-Fi."));
        developer.setVisibility(cable ? View.VISIBLE : View.GONE);
        for (Button b : new Button[] { wlan, usb }) {
            b.setSelected((b == usb) == cable);
            b.setBackgroundResource(b.isSelected() ? R.drawable.key_on : R.drawable.key);
        }
        showKnown();
        List<String[]> friends = new ArrayList<>(); // token, last address. The one used last comes first.
        for (Pcs.Pc pc : pcs.all) friends.add(new String[] { pc.token, pc.host });
        String want = wanted;
        new Thread(() -> {
            for (int round = 0; mine == search; round++) {
                if (!visible) try { Thread.sleep(10_000); } catch (InterruptedException stop) { return; } // spares the battery
                // After a while without luck the other way is tried too: the chosen one only comes first.
                boolean both = round >= 3;
                Map<String, String> found = new LinkedHashMap<>(); // address → token, "" for a PC that is not known yet
                if (cable || both) knock("127.0.0.1", friends, found);
                if (found.isEmpty() || want.equals(NEW)) shout(cable, both, friends, found);
                // Some routers swallow the shout, so knock where the PCs were last.
                if (!cable || both) for (String[] f : friends) if (!f[1].isEmpty() && !found.containsKey(f[1]) && !want.equals(NEW)) knock(f[1], friends, found);
                String best = null;
                for (Map.Entry<String, String> f : found.entrySet()) {
                    boolean stranger = f.getValue().isEmpty();
                    if (want.equals(NEW) ? stranger : want.isEmpty() ? !stranger || friends.isEmpty() : f.getValue().equals(want)) { best = f.getKey(); break; }
                    // Set up anew, the PC does not know us any more: pair again.
                    if (stranger && !want.isEmpty() && round >= 6 && best == null) best = f.getKey();
                }
                if (best != null) { found(mine, best, found.get(best)); return; }
                if (found.isEmpty()) try { Thread.sleep(300); } catch (InterruptedException stop) { return; }
            }
        }).start();
    }

    /** Asks everyone in the network. Only a PC we paired with can compute the answer for its token, so nobody else gets it. */
    static void shout(boolean cable, boolean both, List<String[]> friends, Map<String, String> found) {
        try (DatagramSocket socket = new DatagramSocket()) {
            socket.setBroadcast(true);
            socket.setSoTimeout(1200);
            byte[] question = ("s1xdeck?" + UUID.randomUUID()).getBytes(StandardCharsets.UTF_8);
            Set<InetAddress> targets = targets(cable);
            if (both) targets.addAll(targets(!cable));
            for (InetAddress to : targets) {
                try { socket.send(new DatagramPacket(question, question.length, to, PORT)); } catch (IOException ignored) { } // e.g. mobile data
            }
            byte[] buffer = new byte[200];
            while (true) {
                DatagramPacket answer = new DatagramPacket(buffer, buffer.length);
                socket.receive(answer);
                String token = who(new String(buffer, 0, answer.getLength(), StandardCharsets.UTF_8), question, friends);
                if (token != null) found.put(answer.getAddress().getHostAddress(), token);
            }
        } catch (SocketTimeoutException done) {
        } catch (IOException e) {
            try { Thread.sleep(1200); } catch (InterruptedException stop) { Thread.currentThread().interrupt(); }
        }
    }

    /** The same question to one address. On the cable there is no shouting. */
    static void knock(String host, List<String[]> friends, Map<String, String> found) {
        String nonce = UUID.randomUUID().toString();
        try {
            HttpURLConnection c = (HttpURLConnection) new URL("http://" + host + ":" + PORT + "/proof?n=" + nonce).openConnection(Proxy.NO_PROXY);
            c.setConnectTimeout(700);
            c.setReadTimeout(1500);
            c.setInstanceFollowRedirects(false);
            byte[] answer = new byte[200];
            int length = 0;
            try (InputStream in = c.getInputStream()) { for (int n; length < answer.length && (n = in.read(answer, length, answer.length - length)) > 0; length += n); }
            String token = who(new String(answer, 0, length, StandardCharsets.UTF_8), ("s1xdeck?" + nonce).getBytes(StandardCharsets.UTF_8), friends);
            if (token != null) found.put(host, token);
        } catch (IOException ignored) { } // nobody there
    }

    /** The token this answer fits to, "" for a PC we do not know, null if it is no s1xdeck. */
    static String who(String answer, byte[] question, List<String[]> friends) {
        if (!answer.startsWith("s1xdeck!")) return null;
        for (String[] f : friends)
            try { if (MessageDigest.isEqual(answer.substring(8).getBytes(), proof(f[0], question).getBytes())) return f[0]; } catch (GeneralSecurityException e) { throw new IllegalStateException(e); }
        return "";
    }

    /** USB-Tethering shows up as rndis0, usb0 or ncm0, everything else counts as WLAN. */
    static Set<InetAddress> targets(boolean cable) throws IOException {
        Set<InetAddress> all = new LinkedHashSet<>();
        if (!cable) all.add(InetAddress.getByName("255.255.255.255"));
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces()))
            if (n.getName().matches("(rndis|usb|ncm).*") == cable) for (InterfaceAddress a : n.getInterfaceAddresses())
                if (a.getBroadcast() != null) all.add(a.getBroadcast());
        return all;
    }

    static String proof(String token, byte[] question) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(token.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        StringBuilder hex = new StringBuilder();
        for (byte b : mac.doFinal(question)) hex.append(String.format("%02x", b));
        return hex.toString();
    }

    void found(int mine, String host, String token) {
        runOnUiThread(() -> { if (mine == search) open(host, token); });
    }

    void open(String host, String token) {
        search++;
        if (!host.equals("127.0.0.1")) prefs.edit().putString("host", host).apply();
        web.loadUrl("http://" + host + ":" + PORT + "/" + (token.isEmpty() ? "" : "?t=" + token));
    }

    // ---- web view ----

    class Client extends WebViewClient {
        boolean failed;

        @Override
        public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { failed = false; }

        @Override
        public void onPageFinished(WebView v, String url) {
            if (failed) return;
            arrived(url);
            searching.setVisibility(View.GONE);
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            failed = true;
            Connected.lost(MainActivity.this);
            find();
        }

        /** Android ends the browser part when memory is short. Without this it would take the whole app down. */
        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detail) {
            recreate();
            return true;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
            if (request.getUrl().getPort() == PORT) return false;
            if ("s1xdeck".equals(request.getUrl().getScheme())) { choose("usb".equals(request.getUrl().getHost())); return true; } // chosen in the deck
            try { startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl())); } catch (ActivityNotFoundException ignored) { }
            return true;
        }
    }

    class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> result, FileChooserParams params) {
            if (fileResult != null) fileResult.onReceiveValue(null);
            fileResult = result;
            Intent pick = params.createIntent();
            if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
            try { startActivityForResult(pick, 1); }
            catch (ActivityNotFoundException e) { fileResult = null; return false; }
            return true;
        }
    }

    @Override
    protected void onActivityResult(int request, int code, Intent data) {
        if (fileResult == null) return;
        Uri[] files = WebChromeClient.FileChooserParams.parseResult(code, data);
        if (code == RESULT_OK && data != null && data.getClipData() != null) {
            files = new Uri[data.getClipData().getItemCount()];
            for (int i = 0; i < files.length; i++) files[i] = data.getClipData().getItemAt(i).getUri();
        }
        fileResult.onReceiveValue(files);
        fileResult = null;
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (!focus) return;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        }
    }

    @Override
    protected void onDestroy() {
        search++;
        web.destroy();
        super.onDestroy();
    }
}
