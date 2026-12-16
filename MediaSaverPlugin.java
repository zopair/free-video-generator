package com.zopair.freevideogenerator;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Saves a base64-encoded video into the phone's public Movies (or Downloads) folder,
 * using MediaStore on Android 10+ and direct file writes on older versions.
 */
@CapacitorPlugin(
    name = "MediaSaver",
    permissions = {
        @Permission(strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }, alias = "storage")
    }
)
public class MediaSaverPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
                && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "storagePermCallback");
            return;
        }
        doSave(call);
    }

    @PermissionCallback
    private void storagePermCallback(PluginCall call) {
        if (getPermissionState("storage") == PermissionState.GRANTED) {
            doSave(call);
        } else {
            call.reject("storage permission denied");
        }
    }

    private void doSave(PluginCall call) {
        String base64 = call.getString("base64");
        String fileName = call.getString("fileName", "video.mp4");
        String mimeType = call.getString("mimeType", "video/mp4");
        String folder = call.getString("folder", "Movies");
        if (base64 == null || base64.isEmpty()) {
            call.reject("missing file data");
            return;
        }
        byte[] bytes;
        try {
            bytes = Base64.decode(base64, Base64.DEFAULT);
        } catch (Exception e) {
            call.reject("invalid file data");
            return;
        }
        boolean toDownloads = "Downloads".equalsIgnoreCase(folder);
        try {
            Uri uri;
            String displayPath;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContext().getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Video.Media.DISPLAY_NAME, fileName);
                values.put(MediaStore.Video.Media.MIME_TYPE, mimeType);
                values.put(MediaStore.Video.Media.RELATIVE_PATH,
                        toDownloads ? Environment.DIRECTORY_DOWNLOADS : Environment.DIRECTORY_MOVIES);
                values.put(MediaStore.Video.Media.IS_PENDING, 1);
                uri = resolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    call.reject("could not create media entry");
                    return;
                }
                OutputStream os = resolver.openOutputStream(uri);
                if (os == null) {
                    call.reject("could not open output stream");
                    return;
                }
                os.write(bytes);
                os.flush();
                os.close();
                ContentValues done = new ContentValues();
                done.put(MediaStore.Video.Media.IS_PENDING, 0);
                resolver.update(uri, done, null, null);
                displayPath = (toDownloads ? "Download/" : "Movies/") + fileName;
            } else {
                File dir = Environment.getExternalStoragePublicDirectory(
                        toDownloads ? Environment.DIRECTORY_DOWNLOADS : Environment.DIRECTORY_MOVIES);
                if (!dir.exists()) dir.mkdirs();
                File out = new File(dir, fileName);
                FileOutputStream fos = new FileOutputStream(out);
                fos.write(bytes);
                fos.flush();
                fos.close();
                MediaScannerConnection.scanFile(getContext(),
                        new String[]{ out.getAbsolutePath() }, new String[]{ mimeType }, null);
                uri = Uri.fromFile(out);
                displayPath = out.getAbsolutePath();
            }
            JSObject ret = new JSObject();
            ret.put("uri", uri.toString());
            ret.put("path", displayPath);
            ret.put("bytes", bytes.length);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("save failed: " + e.getMessage());
        }
    }
}
