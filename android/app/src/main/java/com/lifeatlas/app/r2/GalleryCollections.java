package com.lifeatlas.app.r2;

import android.content.Context;
import org.json.*;

/** Hand curated albums. Original photos and video files are never moved. */
final class GalleryCollections {
  private final Context context;
  private final GalleryIntelligence legacyStore;
  private final R2DeviceGallery gallery;

  GalleryCollections(Context context) {
    this(context, new GalleryIntelligence(context), new R2DeviceGallery(context));
  }

  GalleryCollections(Context context, GalleryIntelligence legacyStore, R2DeviceGallery gallery) {
    this.context = context;
    this.legacyStore = legacyStore;
    this.gallery = gallery;
  }

  static int offset(String cursor) throws Exception {
    if (cursor == null || cursor.isEmpty()) return 0;
    if (!cursor.matches("[0-9]{1,7}")) throw new R2Exception("INVALID_SELECTION");
    return Integer.parseInt(cursor);
  }

  JSONObject snapshot(GallerySearchStore db) throws Exception {
    long revision = db.revision();
    JSONObject cached = db.cache("albums", "info");
    if (cached.optLong("revision", -1) == revision) return cached;
    JSONObject data = GalleryAlbums.snapshot(context, db);
    JSONObject result = new JSONObject()
        .put("revision", revision)
        .put("scope", "albums:v1")
        .put("collections", data.getJSONArray("collections"))
        .put("groups", data.getJSONObject("groups"))
        .put("partial", false)
        .put("needsAnalysis", false);
    db.saveCollections("albums", result);
    result.remove("collections");
    result.remove("groups");
    return result;
  }

  JSONObject list(String kind, String cursor) throws Exception {
    if (!"albums".equals(kind)) throw new R2Exception("INVALID_SELECTION");
    try (GallerySearchStore db = new GallerySearchStore(legacyStore.secure)) {
      snapshot(db);
      JSONObject page = db.cache("albums", "page:" + offset(cursor));
      if (page.length() == 0) throw new R2Exception("INVALID_SELECTION");
      return page.put("partial", false).put("needsAnalysis", false);
    }
  }

  JSONObject media(String kind, String key, String cursor) throws Exception {
    if (!"albums".equals(kind)) throw new R2Exception("INVALID_SELECTION");
    try (GallerySearchStore db = new GallerySearchStore(legacyStore.secure)) {
      snapshot(db);
      JSONObject group = db.cache("albums", "media:" + key + ":" + offset(cursor));
      if (group.length() == 0) throw new R2Exception("GALLERY_COLLECTION_CHANGED");
      JSONArray ids = group.getJSONArray("ids"), items = new JSONArray();
      for (int i = 0; i < ids.length(); i++) {
        try { items.put(gallery.one(ids.getString(i))); }
        catch (R2Exception | SecurityException ignored) { /* Media can disappear between pages. */ }
      }
      return new JSONObject().put("items", items)
          .put("cursor", group.optString("cursor"))
          .put("complete", group.optBoolean("complete"));
    }
  }

  void warm() throws Exception {
    try (GallerySearchStore db = new GallerySearchStore(legacyStore.secure)) {
      snapshot(db);
    }
  }
}
