package org.uclvolunteering.app;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.provider.CalendarContract;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * The parts of the phone the web view can't reach by itself. Called from
 * src/lib/native.ts; the iOS twin is in ios/App/App/AppDelegate.swift.
 */
@CapacitorPlugin(name = "VolSocDevice")
public class VolSocDevicePlugin extends Plugin {

    /** Opens the calendar's "new event" screen, filled in; the person saves it or not. */
    @PluginMethod
    public void addEvent(PluginCall call) {
        long start = call.getData().optLong("start", -1);
        long end = call.getData().optLong("end", -1);
        if (start < 0 || end < 0) {
            call.reject("start and end are needed");
            return;
        }
        Intent intent = new Intent(Intent.ACTION_INSERT)
            .setData(CalendarContract.Events.CONTENT_URI)
            .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, start)
            .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, end)
            .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, call.getBoolean("allDay", false))
            .putExtra(CalendarContract.Events.TITLE, call.getString("title", ""))
            .putExtra(CalendarContract.Events.EVENT_LOCATION, call.getString("location", ""))
            .putExtra(CalendarContract.Events.DESCRIPTION, call.getString("notes", ""));
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("No calendar app");
        }
    }

    /** Writes the text to a temporary file and opens the share sheet on it. */
    @PluginMethod
    public void shareFile(PluginCall call) {
        String name = call.getString("name");
        String text = call.getString("text");
        if (name == null || text == null) {
            call.reject("name and text are needed");
            return;
        }
        try {
            deleteExports();
            File dir = exportsDir();
            if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("no folder for the file");
            // The name only: nothing outside the folder.
            File file = new File(dir, new File(name).getName());
            try (OutputStream out = new FileOutputStream(file)) {
                out.write(text.getBytes(StandardCharsets.UTF_8));
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType(call.getString("type", "text/plain"))
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(file.getName(), uri));
            getActivity().startActivity(Intent.createChooser(send, file.getName()));
            call.resolve();
        } catch (IOException | IllegalArgumentException | ActivityNotFoundException e) {
            call.reject("Couldn't share the file", e);
        }
    }

    /** Exports hold personal data, so they're removed at the next start. */
    @PluginMethod
    public void clearExports(PluginCall call) {
        deleteExports();
        call.resolve();
    }

    private File exportsDir() {
        return new File(getContext().getCacheDir(), "exports");
    }

    private void deleteExports() {
        File[] files = exportsDir().listFiles();
        if (files == null) return;
        for (File file : files) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }
}
