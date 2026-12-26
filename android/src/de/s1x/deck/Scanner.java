package de.s1x.deck;

import android.content.Context;
import android.graphics.Color;
import android.graphics.SurfaceTexture;
import android.hardware.Camera;
import android.view.Gravity;
import android.view.Surface;
import android.view.TextureView;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.TextView;

import com.google.zxing.BinaryBitmap;
import com.google.zxing.NotFoundException;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.ReaderException;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;

import java.io.IOException;
import java.util.List;

/** The picture of the camera over the whole app, until it sees a QR code of s1xdeck. */
// shortcut: the old camera interface, a tenth of the code. Android still supports it everywhere, Camera2 when that ends.
@SuppressWarnings("deprecation")
class Scanner extends FrameLayout implements TextureView.SurfaceTextureListener, Camera.PreviewCallback {
    interface Found { boolean link(String text); }

    final Found found;
    final TextureView view;
    final TextView text;
    Camera camera;
    Camera.Size size;
    byte[] buffer;
    int back;

    Scanner(Context c, String hint, Found found, Runnable close) {
        super(c);
        this.found = found;
        setBackgroundColor(Color.BLACK);
        setClickable(true); // nothing below gets a tap
        view = new TextureView(c);
        view.setSurfaceTextureListener(this);
        addView(view, new LayoutParams(-1, -1, Gravity.CENTER));
        int pad = Math.round(20 * getResources().getDisplayMetrics().density);
        text = new TextView(c);
        text.setText(hint);
        text.setTextSize(17);
        text.setTextColor(Color.WHITE);
        text.setGravity(Gravity.CENTER);
        text.setBackgroundColor(0xB0000000);
        text.setPadding(pad, pad, pad, pad);
        addView(text, new LayoutParams(-1, -2, Gravity.TOP));
        TextView x = new TextView(c);
        x.setText(MainActivity.text(c, "Abbrechen", "Cancel"));
        x.setTextSize(17);
        x.setTextColor(Color.WHITE);
        x.setGravity(Gravity.CENTER);
        x.setBackgroundResource(R.drawable.key);
        x.setPadding(pad * 2, pad, pad * 2, pad);
        x.setOnClickListener(v -> close.run());
        LayoutParams below = new LayoutParams(-2, -2, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        below.bottomMargin = pad * 2;
        addView(x, below);
    }

    @Override
    public void onSurfaceTextureAvailable(SurfaceTexture surface, int w, int h) {
        try {
            Camera.CameraInfo info = new Camera.CameraInfo();
            for (int i = 0; i < Camera.getNumberOfCameras(); i++) { Camera.getCameraInfo(i, info); if (info.facing == Camera.CameraInfo.CAMERA_FACING_BACK) { back = i; break; } }
            camera = Camera.open(back);
            Camera.Parameters p = camera.getParameters();
            size = p.getPreviewSize();
            for (Camera.Size s : p.getSupportedPreviewSizes()) if (s.width <= 1920 && Math.abs(s.width * 3 - s.height * 4) < 8 && (s.width > size.width || size.width * 3 != size.height * 4)) size = s;
            p.setPreviewSize(size.width, size.height);
            List<String> focus = p.getSupportedFocusModes();
            for (String mode : new String[] { Camera.Parameters.FOCUS_MODE_CONTINUOUS_PICTURE, Camera.Parameters.FOCUS_MODE_CONTINUOUS_VIDEO }) if (focus != null && focus.contains(mode)) { p.setFocusMode(mode); break; }
            camera.setParameters(p);
            camera.setPreviewTexture(surface);
            turn(w, h);
            buffer = new byte[size.width * size.height * 3 / 2];
            camera.addCallbackBuffer(buffer);
            camera.setPreviewCallbackWithBuffer(this);
            camera.startPreview();
        } catch (IOException | RuntimeException e) { // taken by another app, or there is none
            text.setText(MainActivity.text(getContext(), "Die Kamera lässt sich gerade nicht öffnen. Tippe den Code einfach ein.", "The camera cannot be opened right now. Just type the code."));
        }
    }

    /** Upright, and without stretching: the picture fills the screen, what sticks out is cut off. */
    void turn(int w, int h) {
        Camera.CameraInfo info = new Camera.CameraInfo();
        Camera.getCameraInfo(back, info);
        int now = 90 * ((WindowManager) getContext().getSystemService(Context.WINDOW_SERVICE)).getDefaultDisplay().getRotation(), angle = (info.orientation - now + 360) % 360;
        camera.setDisplayOrientation(angle);
        float wide = angle % 180 == 0 ? size.width : size.height, high = angle % 180 == 0 ? size.height : size.width, k = Math.max(w / wide, h / high);
        view.setScaleX(wide * k / w);
        view.setScaleY(high * k / h);
    }

    @Override
    public void onPreviewFrame(byte[] data, Camera c) {
        try {
            String link = read(data, size.width, size.height);
            if (link != null && found.link(link)) return;
        } catch (RuntimeException ignored) { } // a broken picture
        if (camera != null) camera.addCallbackBuffer(buffer);
    }

    static String read(byte[] grey, int width, int height) {
        try { return new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(new PlanarYUVLuminanceSource(grey, width, height, 0, 0, width, height, false)))).getText(); }
        catch (NotFoundException e) { return null; }
        catch (ReaderException e) { return null; }
    }

    @Override
    public void onSurfaceTextureSizeChanged(SurfaceTexture s, int w, int h) { if (camera != null) turn(w, h); }
    @Override
    public boolean onSurfaceTextureDestroyed(SurfaceTexture s) {
        if (camera != null) { camera.setPreviewCallbackWithBuffer(null); camera.stopPreview(); camera.release(); camera = null; }
        return true;
    }
    @Override
    public void onSurfaceTextureUpdated(SurfaceTexture s) { }
}
