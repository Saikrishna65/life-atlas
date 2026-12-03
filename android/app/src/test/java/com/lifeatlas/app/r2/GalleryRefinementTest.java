package com.lifeatlas.app.r2;

import static org.junit.Assert.*;

import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 28)
@GraphicsMode(GraphicsMode.Mode.LEGACY)
@SQLiteMode(SQLiteMode.Mode.LEGACY)
public class GalleryRefinementTest {
  private static JSONObject quality(long hash, double score) throws Exception {
    JSONArray samples = new JSONArray();
    for (int i = 0; i < 64; i++) samples.put(100);
    return new JSONObject().put("version", GalleryPhotoQuality.VERSION)
        .put("h", Long.toUnsignedString(hash, 16)).put("v", "0")
        .put("score", score).put("sharpness", 80).put("aspect", 1.5)
        .put("samples", samples).put("color", new JSONArray(List.of(.5, .5, .5)));
  }
  @Test
  public void encryptedRecoveryRoundTripsWithTheSameRecoveryKeyAndAuthenticatesPaths()
      throws Exception {
    byte[] keys = R2Crypto.newKeyset();
    String path = GalleryRecovery.prefix(keys) + "snapshots/test.atlas";
    JSONObject payload =
        new JSONObject()
            .put("format", "life-atlas-gallery-analysis")
            .put("version", 1)
            .put("photos", new JSONArray())
            .put(
                "choices",
                new JSONObject().put("people", new JSONObject().put("name", "My private friend")));
    R2PlaceBackupTest.Store store = new R2PlaceBackupTest.Store();
    GalleryRecovery.put(store, keys, path, payload);
    assertFalse(
        new String(store.files.get(path), StandardCharsets.ISO_8859_1)
            .contains("My private friend"));
    assertEquals(payload.toString(), GalleryRecovery.get(store, keys, path).toString());
    try {
      GalleryRecovery.get(store, R2Crypto.newKeyset(), path);
      fail("Wrong recovery keys must fail");
    } catch (Exception expected) {
    }
    byte[] cipher = store.files.get(path);
    cipher[cipher.length - 1] ^= 1;
    try {
      GalleryRecovery.get(store, keys, path);
      fail("Tampering must fail");
    } catch (Exception expected) {
    }
  }

  @Test
  public void restoreReconnectsOnlyVerifiedChecksumsAndKeepsUnmatchedReferencesOutOfLocalChoices()
      throws Exception {
    Map<String, String> map =
        Map.of(
            "old-face",
            "new-face",
            "image:external:1",
            "image:external:99",
            "image:external:1|old-stamp",
            "image:external:99|new-stamp");
    JSONObject people =
        new JSONObject()
            .put("people", new JSONObject().put("person", "Me"))
            .put(
                "assignments",
                new JSONObject().put("old-face", "person").put("unknown-face", "other"))
            .put("excluded", new JSONArray(List.of("old-face", "unknown-face")));
    JSONObject restored = GalleryRecovery.project("people", people, map);
    assertEquals("person", restored.getJSONObject("assignments").getString("new-face"));
    assertFalse(restored.getJSONObject("assignments").has("unknown-face"));
    JSONObject favorites =
        GalleryRecovery.project(
            "media-preferences",
            new JSONObject()
                .put("favorites", new JSONArray(List.of("image:external:1", "image:external:2"))),
            map);
    assertEquals("image:external:99", favorites.getJSONArray("favorites").getString(0));
    assertEquals(1, favorites.getJSONArray("favorites").length());
    JSONObject local =
        new JSONObject().put("assignments", new JSONObject().put("new-face", "my-new-correction"));
    GalleryRecovery.mergeMissing(local, restored);
    assertEquals("my-new-correction", local.getJSONObject("assignments").getString("new-face"));
  }

  @Test
  public void partialRecoverySnapshotsAreRejectedBeforeApplyingAnyData() throws Exception {
    try {
      GalleryRecovery.validateManifest(new JSONObject().put("version", 1));
      fail();
    } catch (R2Exception expected) {
      assertEquals("INVALID_GALLERY_RECOVERY", expected.code);
    }
    JSONObject invalid =
        new JSONObject()
            .put("format", "life-atlas-gallery-analysis")
            .put("version", 1)
            .put("choices", new JSONObject())
            .put("photos", new JSONArray().put(new JSONObject().put("hash", "not-a-checksum")));
    try {
      GalleryRecovery.validateManifest(invalid);
      fail();
    } catch (R2Exception expected) {
    }
  }

  @Test
  public void restoredPhotoReconnectsAfterItsAndroidIdChangesAndKeepsTheOriginalBytes()
      throws Exception {
    R2DeviceGalleryTest fixture = new R2DeviceGalleryTest();
    fixture.setup();
    R2DeviceGalleryTest.Provider provider =
        new R2DeviceGalleryTest.Provider() {
          @Override
          public android.database.Cursor query(
              android.net.Uri uri, String[] columns, String selection, String[] args, String sort) {
            android.database.Cursor source = super.query(uri, columns, selection, args, sort);
            android.database.MatrixCursor limited = new android.database.MatrixCursor(columns);
            if (source.moveToFirst()) {
              Object[] row = new Object[columns.length];
              for (int i = 0; i < row.length; i++)
                row[i] =
                    source.getType(i) == android.database.Cursor.FIELD_TYPE_STRING
                        ? source.getString(i)
                        : source.getLong(i);
              limited.addRow(row);
            }
            source.close();
            return limited;
          }
        };
    provider.original = fixture.provider.original;
    android.content.pm.ProviderInfo info = new android.content.pm.ProviderInfo();
    info.authority = "media";
    info.exported = true;
    provider.attachInfo(RuntimeEnvironment.getApplication(), info);
    org.robolectric.shadows.ShadowContentResolver.registerProviderInternal("media", provider);
    GalleryIntelligence service =
        new GalleryIntelligence(RuntimeEnvironment.getApplication(), fixture.repo.store);
    service.writeSettings(
        new JSONObject().put("similar", true).put("people", false).put("albums", new JSONArray()));
    String oldId = "image:external:777",
        newId = "image:external:100",
        hash = R2Policy.digest("unchanged bytes".getBytes(StandardCharsets.UTF_8));
    JSONObject row =
        new JSONObject()
            .put("media", new JSONObject().put("id", oldId).put("size", provider.original.length()))
            .put("stamp", "old-stamp")
            .put("quality", quality(0, 80))
            .put("text", "A remembered sign");
    JSONObject choices =
        new JSONObject()
            .put("media-preferences", new JSONObject().put("favorites", new JSONArray().put(oldId)))
            .put(
                "similar",
                new JSONObject()
                    .put("sourcePicks", new JSONObject().put(oldId + "|old-stamp", 123)));
    JSONObject manifest =
        new JSONObject()
            .put("format", "life-atlas-gallery-analysis")
            .put("version", 1)
            .put(
                "photos",
                new JSONArray()
                    .put(
                        new JSONObject().put("hash", hash).put("size", provider.original.length())))
            .put("choices", choices)
            .put("idMap", new JSONObject())
            .put("faceMap", new JSONObject())
            .put("restoreFaces", false);
    byte[] before = java.nio.file.Files.readAllBytes(provider.original.toPath());
    try (GallerySearchStore db = new GallerySearchStore(fixture.repo.store)) {
      db.choice("restore-photo:" + hash, new JSONObject().put("row", row));
      db.choice("recovery-staged", manifest);
    }
    GalleryRecovery.reconnect(
        RuntimeEnvironment.getApplication(), service, fixture.gallery, () -> false);
    try (GallerySearchStore db = new GallerySearchStore(fixture.repo.store)) {
      assertEquals("A remembered sign", db.get(newId).getString("text"));
      assertEquals(newId, db.get(newId).getJSONObject("media").getString("id"));
      assertEquals(newId, db.choice("media-preferences").getJSONArray("favorites").getString(0));
      assertEquals(0, db.choice("recovery-settings").getInt("unmatched"));
    }
    assertArrayEquals(before, java.nio.file.Files.readAllBytes(provider.original.toPath()));
  }

  @Test
  public void cloudOnlyRecoveryMembersUseIndependentIdentitiesRatherThanReusedPhoneIds()
      throws Exception {
    String source = "image:external:1",
        hash = "a".repeat(64),
        face = GallerySearchStore.token(source) + ".0.0123456789abcdef";
    JSONObject row =
        new JSONObject()
            .put("media", new JSONObject().put("id", source))
            .put("stamp", "saved-version")
            .put("faces", new JSONArray().put(new JSONObject().put("id", face)));
    Map<String, String> replacement = new HashMap<>();
    JSONObject safe = GalleryRecovery.namespacePending(row, hash, replacement);
    assertNotEquals(source, safe.getJSONObject("media").getString("id"));
    assertEquals(source, row.getJSONObject("media").getString("id"));
    assertNotEquals(face, safe.getJSONArray("faces").getJSONObject(0).getString("id"));
    JSONObject preferences =
        GalleryRecovery.project(
            "media-preferences",
            new JSONObject().put("favorites", new JSONArray().put(source)),
            replacement);
    assertEquals("recovered:" + hash, preferences.getJSONArray("favorites").getString(0));
  }
}
