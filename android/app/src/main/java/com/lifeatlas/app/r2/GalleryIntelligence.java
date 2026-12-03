package com.lifeatlas.app.r2;

import android.content.*;
import android.database.Cursor;
import androidx.work.*;
import java.io.FileNotFoundException;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.json.*;

/** Search approval is independent of storage credentials, publishing approval and cloud backup. */
final class GalleryIntelligence {
  static final String OCR_VERSION = "latin-v1";

  static boolean hasCurrentOcr(JSONObject row) {
    return row != null
        && row.optBoolean("ocrDone")
        && OCR_VERSION.equals(row.optString("ocrVersion"));
  }

  static final Object STATE_LOCK = new Object();
  static final String WORK = "atlas-gallery-search",
      PERIODIC = WORK + "-periodic",
      KEY = "galleryIntelligence";
  final Context context;
  final R2SecureStore secure;

  GalleryIntelligence(Context c) {
    this(c, new R2SecureStore(c));
  }

  GalleryIntelligence(Context c, R2SecureStore secure) {
    context = c.getApplicationContext();
    this.secure = secure;
  }

  static boolean hasCurrentVisual(JSONObject row) {
    JSONArray vector = row.optJSONArray("embedding");
    return row.optBoolean("visualDone")
        && GalleryClip.REVISION.equals(row.optString("model"))
        && vector != null
        && vector.length() == 512;
  }

  JSONObject settings() throws Exception {
    synchronized (STATE_LOCK) {
      try (GallerySearchStore db = new GallerySearchStore(secure)) {
        JSONObject saved = db.choice("analysis-settings");
        if (saved.length() > 0) return saved;
        JSONObject legacy = secure.snapshot().optJSONObject(KEY);
        if (legacy == null) return new JSONObject();
        db.choice("analysis-settings", legacy);
        secure.edit(root -> root.remove(KEY));
        return legacy;
      }
    }
  }

  void writeSettings(JSONObject value) throws Exception {
    synchronized (STATE_LOCK) {
      try (GallerySearchStore db = new GallerySearchStore(secure)) {
        db.choice("analysis-settings", value);
      }
    }
  }

  boolean active(String epoch) throws Exception {
    // Retired: previously scheduled work may still be delivered after an app update.
    return false;
  }

  void change(String epoch, java.util.function.Consumer<JSONObject> mutation) throws Exception {
    synchronized (STATE_LOCK) {
      JSONObject value = settings();
      if (epoch.equals(value.optString("epoch"))) {
        mutation.accept(value);
        writeSettings(value);
      }
    }
  }

  JSONObject status() throws Exception {
    JSONObject v = settings();
    int count, failed;
    try (GallerySearchStore db = new GallerySearchStore(secure)) {
      count = db.count();
      JSONObject health = GalleryAnalysisHealth.read(db);
      failed =
          Math.max(
              GalleryAnalysisHealth.failures(health).length(),
              health.optInt("legacyFailures", health.has("failures") ? 0 : v.optInt("failed")));
    }
    return new JSONObject()
        .put("enabled", v.optBoolean("enabled"))
        .put("ocr", v.optBoolean("ocr", true))
        .put("visual", v.optBoolean("visual"))
        .put("similar", v.optBoolean("similar"))
        .put("people", v.optBoolean("people"))
        .put("peopleModelReady", GalleryFaceModels.ready(context))
        .put("peopleModelBytes", GalleryFaceModels.BYTES)
        .put("downloadTarget", v.optString("downloadTarget", "visual"))
        .put("waitReason", v.optString("waitReason"))
        .put("chargingOnly", v.optBoolean("chargingOnly", true))
        .put("wifiOnly", v.optBoolean("wifiOnly", true))
        .put(
            "albums", v.optJSONArray("albums") == null ? new JSONArray() : v.getJSONArray("albums"))
        .put("state", v.optString("state", "off"))
        .put("indexed", count)
        .put("scanned", v.optInt("scanned"))
        .put("failed", failed)
        .put("error", v.optString("error"))
        .put("updatedAt", v.optLong("updatedAt"))
        .put("modelReady", GalleryClip.ready(context))
        .put("modelBytes", GalleryClip.DOWNLOAD_BYTES);
  }

  static void validatePeopleConsent(JSONObject input, JSONObject previous) throws Exception {
    if (input.optBoolean("people")
        && !previous.optBoolean("people")
        && !input.optBoolean("peopleApproved")) throw new R2Exception("PEOPLE_CONSENT_REQUIRED");
  }

  JSONObject configure(JSONObject input) throws Exception {
    throw new R2Exception("FEATURE_REMOVED");
  }

  JSONObject control(String action) throws Exception {
    if (!action.equals("pause")) throw new R2Exception("FEATURE_REMOVED");
    JSONObject v = settings();
    if (v.optBoolean("enabled") || !"off".equals(v.optString("state"))) {
      v.put("enabled", false).put("state", "off");
      writeSettings(v);
    }
    WorkManager.getInstance(context).cancelAllWorkByTag(WORK);
    WorkManager.getInstance(context).cancelUniqueWork("atlas-gallery-media-watch");
    WorkManager.getInstance(context).cancelUniqueWork(PERIODIC);
    return status();
  }

  Constraints constraints(JSONObject v, boolean download) {
    Constraints.Builder b =
        new Constraints.Builder()
            .setRequiresBatteryNotLow(true)
            .setRequiresStorageNotLow(true)
            .setRequiresCharging(v.optBoolean("chargingOnly", true));
    if (download)
      b.setRequiredNetworkType(
          v.optBoolean("wifiOnly", true) ? NetworkType.UNMETERED : NetworkType.CONNECTED);
    return b.build();
  }

  boolean needsDownload(JSONObject v) {
    return (v.optBoolean("visual") && !GalleryClip.ready(context))
        || (v.optBoolean("people") && !GalleryFaceModels.ready(context));
  }

  void enqueue(JSONObject v) {
    OneTimeWorkRequest request =
        new OneTimeWorkRequest.Builder(GalleryIntelligenceWorker.class)
            .setInputData(new Data.Builder().putString("epoch", v.optString("epoch")).build())
            .addTag(WORK)
            .setConstraints(constraints(v, needsDownload(v)))
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build();
    WorkManager.getInstance(context)
        .enqueueUniqueWork(WORK, ExistingWorkPolicy.APPEND_OR_REPLACE, request);
  }

  void watch(JSONObject config) {
    // No background analysis after this feature was removed.
  }

  boolean refreshMediaIfChanged() throws Exception {
    JSONObject preferences = settings();
    boolean qualityChanged =
        preferences.optBoolean("enabled")
            && ((preferences.optBoolean("people")
                    && !GalleryFaceQuality.VERSION.equals(
                        preferences.optString("faceQualityPolicy")))
                || (preferences.optBoolean("visual")
                    && !GalleryClip.REVISION.equals(preferences.optString("visualPolicy")))
                || (preferences.optBoolean("similar")
                    && !GalleryPhotoQuality.VERSION.equals(
                        preferences.optString("similarPolicy"))));
    if (qualityChanged) {
      synchronized (STATE_LOCK) {
        preferences = settings();
        preferences
            .put("faceQualityPolicy", GalleryFaceQuality.VERSION)
            .put("visualPolicy", GalleryClip.REVISION)
            .put("similarPolicy", GalleryPhotoQuality.VERSION);
        writeSettings(preferences);
      }
      if (Set.of("ready", "error").contains(preferences.optString("state"))) control("scan");
      else
        change(
            preferences.optString("epoch"),
            v -> {
              try {
                v.put("qualityDirty", true);
              } catch (Exception ignored) {
              }
            });
    }

    if (preferences.optBoolean("enabled")) {
      boolean waiting = false;
      for (WorkInfo work :
          WorkManager.getInstance(context)
              .getWorkInfosForUniqueWork("atlas-gallery-media-watch")
              .get(3, TimeUnit.SECONDS))
        if (!work.getState().isFinished()) {
          waiting = true;
          break;
        }
      if (!waiting) watch(preferences);
    }
    StringBuilder token = new StringBuilder();
    boolean limited =
        android.os.Build.VERSION.SDK_INT >= 34
            && context.checkSelfPermission("android.permission.READ_MEDIA_IMAGES")
                != android.content.pm.PackageManager.PERMISSION_GRANTED;
    if (android.os.Build.VERSION.SDK_INT >= 30 && !limited) {
      for (String volume :
          new TreeSet<>(android.provider.MediaStore.getExternalVolumeNames(context)))
        token
            .append(volume)
            .append(':')
            .append(android.provider.MediaStore.getVersion(context, volume))
            .append(':')
            .append(android.provider.MediaStore.getGeneration(context, volume))
            .append(';');
    } else {
      try (android.database.Cursor c =
          context
              .getContentResolver()
              .query(
                  android.provider.MediaStore.Files.getContentUri("external"),
                  new String[] {"_id", "date_modified", "_size"},
                  "media_type IN (1,3)",
                  null,
                  "_id ASC")) {
        java.security.MessageDigest digest = java.security.MessageDigest.getInstance("SHA-256");
        while (c != null && c.moveToNext())
          digest.update(
              (c.getLong(0) + ":" + c.getLong(1) + ":" + c.getLong(2) + ";")
                  .getBytes(java.nio.charset.StandardCharsets.UTF_8));
        token.append(R2Policy.hex(digest.digest()));
      }
    }
    token
        .append(':')
        .append(context.checkSelfPermission("android.permission.READ_MEDIA_IMAGES"))
        .append(':')
        .append(context.checkSelfPermission("android.permission.READ_MEDIA_VIDEO"))
        .append(':')
        .append(context.checkSelfPermission("android.permission.READ_EXTERNAL_STORAGE"));
    String stamp = token.toString();
    synchronized (STATE_LOCK) {
      try (GallerySearchStore db = new GallerySearchStore(secure)) {
        if (stamp.equals(db.choice("media-observer").optString("stamp"))) return qualityChanged;
        db.choice("media-observer", new JSONObject().put("stamp", stamp));
      }
    }
    mediaChanged();
    return true;
  }

  void mediaChanged() throws Exception {
    synchronized (STATE_LOCK) {
      try (GallerySearchStore db = new GallerySearchStore(secure)) {
        db.invalidate();
      }
      JSONObject v = settings();
      if (!v.optBoolean("enabled")) {
        GalleryRecoveryWorker.photosChanged(context);
        return;
      }
      if (Set.of("ready", "error").contains(v.optString("state"))) {
        v.put("targeted", false)
            .put("passWorkMs", 0)
            .put("checked", 0)
            .put("since", Math.max(0, v.optLong("lastScanStarted") - 2000))
            .put("scanStarted", System.currentTimeMillis())
            .put("cursor", "")
            .put("state", "waiting")
            .put("failed", 0)
            .put("scanned", 0)
            .put("mediaDirty", false);
        writeSettings(v);
        enqueue(v);
      } else {
        v.put("mediaDirty", true);
        writeSettings(v);
      }
    }
  }

  void schedule(JSONObject v) {
    PeriodicWorkRequest request =
        new PeriodicWorkRequest.Builder(GalleryIntelligenceWorker.class, 12, TimeUnit.HOURS)
            .setInitialDelay(12, TimeUnit.HOURS)
            .setInputData(
                new Data.Builder()
                    .putBoolean("rescan", true)
                    .putString("epoch", v.optString("epoch"))
                    .build())
            .addTag(WORK)
            .setConstraints(constraints(v, needsDownload(v)))
            .build();
    WorkManager.getInstance(context)
        .enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.UPDATE, request);
  }

  static List<String> terms(String q) {
    return Arrays.stream(q.toLowerCase(Locale.ROOT).trim().split("\\s+"))
        .filter(s -> !s.isEmpty())
        .limit(30)
        .collect(java.util.stream.Collectors.toList());
  }

  static boolean textMatch(String text, List<String> terms) {
    String lower = text.toLowerCase(Locale.ROOT);
    return !terms.isEmpty() && terms.stream().allMatch(lower::contains);
  }

}
