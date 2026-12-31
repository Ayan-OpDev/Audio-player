package com.aetheraudio.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.DocumentsContract;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Pattern;

@CapacitorPlugin(name = "LocalFolder")
public class LocalFolderPlugin extends Plugin {
    private static final String PREFS_NAME = "aether_audio_folder";
    private static final String KEY_TREE_URI = "tree_uri";
    private static final String STREAM_PATH_PREFIX = "/__aether_audio__/";
    private static final int MAX_DEPTH = 5;
    private static final int MAX_TRACKS = 2000;

    private static final Pattern AUDIO_EXT =
        Pattern.compile("\\.(mp3|wav|flac|ogg|m4a|aac|opus|webm|wma)$", Pattern.CASE_INSENSITIVE);

    private static final String[] DOC_PROJECTION = new String[] {
        DocumentsContract.Document.COLUMN_DOCUMENT_ID,
        DocumentsContract.Document.COLUMN_DISPLAY_NAME,
        DocumentsContract.Document.COLUMN_MIME_TYPE,
        DocumentsContract.Document.COLUMN_SIZE,
        DocumentsContract.Document.COLUMN_LAST_MODIFIED
    };

    private static final Map<String, AudioEntry> STREAM_MAP = new ConcurrentHashMap<>();
    private static final AtomicLong STREAM_SEQ = new AtomicLong(1);
    private static final ExecutorService SCAN_EXECUTOR = Executors.newSingleThreadExecutor();

    private static class AudioEntry {
        final Uri uri;
        final String mimeType;
        final long sizeBytes;

        AudioEntry(Uri uri, String mimeType, long sizeBytes) {
            this.uri = uri;
            this.mimeType = mimeType;
            this.sizeBytes = sizeBytes;
        }
    }

    /**
     * Streams at most `remaining` bytes from a FileInputStream and closes both
     * the stream and parent ParcelFileDescriptor when finished.
     */
    private static class BoundedPfdInputStream extends InputStream {
        private final ParcelFileDescriptor pfd;
        private final FileInputStream fis;
        private long remaining;
        private boolean closed = false;

        BoundedPfdInputStream(ParcelFileDescriptor pfd, FileInputStream fis, long remaining) {
            this.pfd = pfd;
            this.fis = fis;
            this.remaining = remaining;
        }

        @Override
        public int read() throws IOException {
            if (remaining <= 0) return -1;
            int b = fis.read();
            if (b != -1) remaining--;
            return b;
        }

        @Override
        public int read(byte[] b, int off, int len) throws IOException {
            if (remaining <= 0) return -1;
            int toRead = (int) Math.min(len, remaining);
            int read = fis.read(b, off, toRead);
            if (read > 0) remaining -= read;
            return read;
        }

        @Override
        public void close() throws IOException {
            if (closed) return;
            closed = true;
            try {
                fis.close();
            } finally {
                pfd.close();
            }
        }
    }

    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION |
            Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION |
            Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
        );
        startActivityForResult(call, intent, "handleFolderPicked");
    }

    @ActivityCallback
    private void handleFolderPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;

        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            JSObject ret = new JSObject();
            ret.put("canceled", true);
            call.resolve(ret);
            return;
        }

        Uri treeUri = result.getData().getData();
        if (treeUri == null) {
            JSObject ret = new JSObject();
            ret.put("canceled", true);
            call.resolve(ret);
            return;
        }

        ContentResolver resolver = getContext().getContentResolver();
        try {
            resolver.takePersistableUriPermission(treeUri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (SecurityException ignored) {
            // Some OEM document providers still grant temporary read access for this session
        }

        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_TREE_URI, treeUri.toString()).apply();

        final Context appCtx = getContext().getApplicationContext();
        SCAN_EXECUTOR.execute(() -> {
            try {
                JSObject payload = scanTree(appCtx, treeUri);
                payload.put("canceled", false);
                payload.put("exists", true);
                call.resolve(payload);
            } catch (Exception e) {
                call.reject("Failed to scan selected folder: " + e.getMessage(), e);
            }
        });
    }

    @PluginMethod
    public void getSavedFolder(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String saved = prefs.getString(KEY_TREE_URI, null);
        if (saved == null || saved.isEmpty()) {
            JSObject ret = new JSObject();
            ret.put("exists", false);
            call.resolve(ret);
            return;
        }

        Uri treeUri = Uri.parse(saved);
        boolean hasPermission = false;
        try {
            List<UriPermission> perms = getContext().getContentResolver().getPersistedUriPermissions();
            for (UriPermission p : perms) {
                if (p.isReadPermission() && saved.equals(p.getUri().toString())) {
                    hasPermission = true;
                    break;
                }
            }
        } catch (Exception ignored) {
            hasPermission = false;
        }

        if (!hasPermission) {
            JSObject ret = new JSObject();
            ret.put("exists", false);
            ret.put("needsPermission", true);
            ret.put("folderName", guessFolderName(treeUri));
            call.resolve(ret);
            return;
        }

        final Context appCtx = getContext().getApplicationContext();
        SCAN_EXECUTOR.execute(() -> {
            try {
                JSObject payload = scanTree(appCtx, treeUri);
                payload.put("exists", true);
                call.resolve(payload);
            } catch (Exception e) {
                JSObject ret = new JSObject();
                ret.put("exists", false);
                ret.put("needsPermission", true);
                ret.put("folderName", guessFolderName(treeUri));
                call.resolve(ret);
            }
        });
    }

    @PluginMethod
    public void clearSavedFolder(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String saved = prefs.getString(KEY_TREE_URI, null);
        if (saved != null && !saved.isEmpty()) {
            try {
                getContext().getContentResolver().releasePersistableUriPermission(
                    Uri.parse(saved),
                    Intent.FLAG_GRANT_READ_URI_PERMISSION
                );
            } catch (Exception ignored) {
                // Ignore if already revoked
            }
        }
        prefs.edit().remove(KEY_TREE_URI).apply();
        STREAM_MAP.clear();

        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    private JSObject scanTree(Context ctx, Uri treeUri) {
        ContentResolver resolver = ctx.getContentResolver();
        String rootDocId = DocumentsContract.getTreeDocumentId(treeUri);
        String folderName = queryDisplayName(resolver, treeUri, rootDocId);
        if (folderName == null || folderName.trim().isEmpty()) {
            folderName = guessFolderName(treeUri);
        }

        Map<String, AudioEntry> nextMap = new HashMap<>();
        JSArray tracks = new JSArray();
        long[] totalBytes = new long[] { 0L };
        int[] count = new int[] { 0 };

        walkDirectory(resolver, treeUri, rootDocId, "", 0, nextMap, tracks, totalBytes, count);

        STREAM_MAP.clear();
        STREAM_MAP.putAll(nextMap);

        JSObject result = new JSObject();
        result.put("folderName", folderName);
        result.put("treeUri", treeUri.toString());
        result.put("totalBytes", totalBytes[0]);
        result.put("tracks", tracks);
        return result;
    }

    private void walkDirectory(
        ContentResolver resolver,
        Uri treeUri,
        String parentDocId,
        String subfolder,
        int depth,
        Map<String, AudioEntry> nextMap,
        JSArray tracks,
        long[] totalBytes,
        int[] count
    ) {
        if (depth > MAX_DEPTH || count[0] >= MAX_TRACKS) return;

        Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocId);
        Cursor cursor = null;
        List<String[]> subDirs = new ArrayList<>();

        try {
            cursor = resolver.query(childrenUri, DOC_PROJECTION, null, null, null);
            if (cursor == null) return;

            int idIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID);
            int nameIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
            int mimeIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE);
            int sizeIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_SIZE);
            int modIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_LAST_MODIFIED);

            while (cursor.moveToNext() && count[0] < MAX_TRACKS) {
                String docId = idIdx >= 0 ? cursor.getString(idIdx) : null;
                String name = nameIdx >= 0 ? cursor.getString(nameIdx) : null;
                String mime = mimeIdx >= 0 ? cursor.getString(mimeIdx) : null;
                long size = (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) ? cursor.getLong(sizeIdx) : 0L;
                long mod = (modIdx >= 0 && !cursor.isNull(modIdx)) ? cursor.getLong(modIdx) : System.currentTimeMillis();

                if (docId == null || name == null || name.startsWith(".")) continue;

                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    String nextSub = subfolder.isEmpty() ? name : (subfolder + " / " + name);
                    subDirs.add(new String[] { docId, nextSub });
                    continue;
                }

                if (!isSupportedAudio(name, mime)) continue;

                String safeMime = resolveAudioMime(name, mime);
                Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                String streamId = String.valueOf(STREAM_SEQ.getAndIncrement());
                nextMap.put(streamId, new AudioEntry(docUri, safeMime, size));

                JSObject item = new JSObject();
                item.put("id", "android:" + docId);
                item.put("name", name);
                if (!subfolder.isEmpty()) {
                    item.put("subfolder", subfolder);
                }
                item.put("mimeType", safeMime);
                item.put("sizeBytes", size);
                item.put("lastModified", mod);
                item.put("streamUrl", STREAM_PATH_PREFIX + streamId);

                tracks.put(item);
                totalBytes[0] += Math.max(0L, size);
                count[0]++;
            }
        } catch (Exception ignored) {
            // Skip unreadable subdirectories without aborting the entire scan
        } finally {
            if (cursor != null) {
                cursor.close();
            }
        }

        for (String[] dir : subDirs) {
            if (count[0] >= MAX_TRACKS) break;
            walkDirectory(resolver, treeUri, dir[0], dir[1], depth + 1, nextMap, tracks, totalBytes, count);
        }
    }

    private static boolean isSupportedAudio(String name, String mime) {
        if (mime != null && mime.toLowerCase(Locale.US).startsWith("audio/")) {
            return true;
        }
        return AUDIO_EXT.matcher(name).find();
    }

    private static String resolveAudioMime(String name, String mime) {
        if (mime != null && mime.toLowerCase(Locale.US).startsWith("audio/")) {
            return mime;
        }
        String lower = name.toLowerCase(Locale.US);
        if (lower.endsWith(".flac")) return "audio/flac";
        if (lower.endsWith(".wav")) return "audio/wav";
        if (lower.endsWith(".ogg") || lower.endsWith(".opus")) return "audio/ogg";
        if (lower.endsWith(".m4a")) return "audio/mp4";
        if (lower.endsWith(".aac")) return "audio/aac";
        if (lower.endsWith(".webm")) return "audio/webm";
        return "audio/mpeg";
    }

    private static String queryDisplayName(ContentResolver resolver, Uri treeUri, String docId) {
        Cursor cursor = null;
        try {
            Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
            cursor = resolver.query(
                docUri,
                new String[] { DocumentsContract.Document.COLUMN_DISPLAY_NAME },
                null,
                null,
                null
            );
            if (cursor != null && cursor.moveToFirst()) {
                return cursor.getString(0);
            }
        } catch (Exception ignored) {
            // Fallback below
        } finally {
            if (cursor != null) cursor.close();
        }
        return null;
    }

    private static String guessFolderName(Uri treeUri) {
        try {
            String docId = DocumentsContract.getTreeDocumentId(treeUri);
            if (docId != null) {
                int colon = docId.indexOf(':');
                String pathPart = colon >= 0 ? docId.substring(colon + 1) : docId;
                int slash = pathPart.lastIndexOf('/');
                String name = slash >= 0 ? pathPart.substring(slash + 1) : pathPart;
                if (!name.isEmpty()) return name;
            }
        } catch (Exception ignored) {
            // Default below
        }
        return "Music Folder";
    }

    /**
     * Same-origin WebView interceptor serving Android content:// audio URIs with full
     * HTTP Range (206 Partial Content) support for zero-copy streaming and instant seeking.
     */
    public static WebResourceResponse interceptAudioRequest(Context context, WebResourceRequest request) {
        if (request == null || request.getUrl() == null) return null;
        String path = request.getUrl().getPath();
        if (path == null || !path.startsWith(STREAM_PATH_PREFIX)) return null;

        String method = request.getMethod() != null ? request.getMethod().toUpperCase(Locale.US) : "GET";
        if ("OPTIONS".equals(method)) {
            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            headers.put("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
            headers.put("Access-Control-Allow-Headers", "Range");
            return new WebResourceResponse("text/plain", "UTF-8", 204, "No Content", headers, new ByteArrayInputStream(new byte[0]));
        }

        String streamId = path.substring(STREAM_PATH_PREFIX.length());
        AudioEntry entry = STREAM_MAP.get(streamId);
        if (entry == null) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }

        ParcelFileDescriptor pfd = null;
        try {
            pfd = context.getContentResolver().openFileDescriptor(entry.uri, "r");
            if (pfd == null) {
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
            }

            long statSize = pfd.getStatSize();
            long fileLength = entry.sizeBytes > 0 ? entry.sizeBytes : statSize;
            if (statSize > 0 && statSize != fileLength) {
                fileLength = statSize;
            }

            Map<String, String> headers = new HashMap<>();
            headers.put("Access-Control-Allow-Origin", "*");
            headers.put("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
            headers.put("Access-Control-Allow-Headers", "Range");
            headers.put("Accept-Ranges", "bytes");
            headers.put("Cache-Control", "no-store");

            if (fileLength <= 0) {
                if ("HEAD".equals(method)) {
                    pfd.close();
                    return new WebResourceResponse(entry.mimeType, null, 200, "OK", headers, new ByteArrayInputStream(new byte[0]));
                }
                FileInputStream fis = new FileInputStream(pfd.getFileDescriptor());
                return new WebResourceResponse(entry.mimeType, null, 200, "OK", headers, new BoundedPfdInputStream(pfd, fis, Long.MAX_VALUE));
            }

            String rangeHeader = findHeaderIgnoreCase(request.getRequestHeaders(), "Range");
            long rangeStart = 0;
            long rangeEnd = fileLength - 1;
            int statusCode = 200;
            String statusMsg = "OK";

            if (rangeHeader != null && rangeHeader.toLowerCase(Locale.US).startsWith("bytes=")) {
                String spec = rangeHeader.substring(6).trim();
                int comma = spec.indexOf(',');
                if (comma >= 0) spec = spec.substring(0, comma).trim();
                String[] parts = spec.split("-", -1);
                if (parts.length == 2) {
                    try {
                        if (parts[0].isEmpty() && !parts[1].isEmpty()) {
                            long suffix = Long.parseLong(parts[1]);
                            rangeStart = Math.max(0, fileLength - suffix);
                        } else {
                            if (!parts[0].isEmpty()) rangeStart = Long.parseLong(parts[0]);
                            if (!parts[1].isEmpty()) rangeEnd = Long.parseLong(parts[1]);
                        }
                        if (rangeStart >= fileLength || rangeStart > rangeEnd) {
                            pfd.close();
                            headers.put("Content-Range", "bytes */" + fileLength);
                            return new WebResourceResponse("text/plain", "UTF-8", 416, "Range Not Satisfiable", headers, new ByteArrayInputStream(new byte[0]));
                        }
                        rangeEnd = Math.min(rangeEnd, fileLength - 1);
                        statusCode = 206;
                        statusMsg = "Partial Content";
                    } catch (NumberFormatException ignored) {
                        rangeStart = 0;
                        rangeEnd = fileLength - 1;
                    }
                }
            }

            long contentLength = (rangeEnd - rangeStart) + 1;
            headers.put("Content-Length", String.valueOf(contentLength));
            if (statusCode == 206) {
                headers.put("Content-Range", "bytes " + rangeStart + "-" + rangeEnd + "/" + fileLength);
            }

            if ("HEAD".equals(method)) {
                pfd.close();
                return new WebResourceResponse(entry.mimeType, null, statusCode, statusMsg, headers, new ByteArrayInputStream(new byte[0]));
            }

            FileInputStream fis = new FileInputStream(pfd.getFileDescriptor());
            if (rangeStart > 0) {
                try {
                    fis.getChannel().position(rangeStart);
                } catch (IOException seekErr) {
                    long remainingSkip = rangeStart;
                    while (remainingSkip > 0) {
                        long skipped = fis.skip(remainingSkip);
                        if (skipped <= 0) break;
                        remainingSkip -= skipped;
                    }
                }
            }
            return new WebResourceResponse(
                entry.mimeType,
                null,
                statusCode,
                statusMsg,
                headers,
                new BoundedPfdInputStream(pfd, fis, contentLength)
            );
        } catch (Exception e) {
            if (pfd != null) {
                try {
                    pfd.close();
                } catch (IOException ignored) {
                    // ignore
                }
            }
            return new WebResourceResponse("text/plain", "UTF-8", 500, "Stream Error", null, new ByteArrayInputStream(new byte[0]));
        }
    }

    private static String findHeaderIgnoreCase(Map<String, String> headers, String target) {
        if (headers == null) return null;
        for (Map.Entry<String, String> entry : headers.entrySet()) {
            if (entry.getKey() != null && entry.getKey().equalsIgnoreCase(target)) {
                return entry.getValue();
            }
        }
        return null;
    }
}
