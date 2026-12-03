package app.tsuji;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.OutputStream;

/**
 * 保存 — an image the learner keeps (the recap, a ticket), written
 * straight into the gallery, under Pictures/Tsuji.
 *
 * The WebView drops an anchor's download, and the share sheet asked the
 * learner to find "save" among the apps. Through MediaStore (Android 10
 * and up) an app adds its own pictures with no permission at all, so
 * the manifest still asks for the network and notifications alone.
 * Below Android 10 writing there takes WRITE_EXTERNAL_STORAGE, which the
 * app does not ask for: save() rejects with UNSUPPORTED and the web app
 * hands the image to the share sheet instead (src/lib/native.js).
 */
@CapacitorPlugin(name = "TsujiSaveImage")
public class TsujiSaveImagePlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("Saving to the gallery needs Android 10", "UNSUPPORTED");
            return;
        }
        String data = call.getString("data");
        String name = call.getString("name", "tsuji.png");
        if (data == null || data.isEmpty()) {
            call.reject("No image");
            return;
        }
        byte[] bytes;
        try {
            bytes = Base64.decode(data, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("The image is not base64", e);
            return;
        }

        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
        values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
        values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Tsuji");
        // Hidden from the gallery until the bytes are all written.
        values.put(MediaStore.Images.Media.IS_PENDING, 1);

        Uri collection = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        Uri item = null;
        try {
            item = resolver.insert(collection, values);
            if (item == null) throw new IllegalStateException("MediaStore refused the image");
            try (OutputStream out = resolver.openOutputStream(item)) {
                if (out == null) throw new IllegalStateException("No stream for the image");
                out.write(bytes);
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.Images.Media.IS_PENDING, 0);
            resolver.update(item, done, null, null);
        } catch (Exception e) {
            if (item != null) {
                try { resolver.delete(item, null, null); } catch (Exception ignored) { /* nothing to undo */ }
            }
            call.reject("The image could not be saved", e);
            return;
        }
        JSObject result = new JSObject();
        result.put("uri", item.toString());
        call.resolve(result);
    }
}
