package com.lifeatlas.app.r2;

import android.content.Context;
import android.graphics.*;
import android.os.Build;
import androidx.exifinterface.media.ExifInterface;
import androidx.work.*;
import java.io.*;
import org.json.JSONObject;

/** Compatibility decoder for thumbnails; previously scheduled analysis work exits immediately. */
public final class GalleryIntelligenceWorker extends Worker {
  public GalleryIntelligenceWorker(Context c, WorkerParameters p) { super(c, p); }

  static Bitmap decode(Context c, String id) throws Exception {
    return decode(c, id, 1600);
  }

  static Bitmap decode(Context c, String id, int edge) throws Exception {
    if (Build.VERSION.SDK_INT >= 28)
      return ImageDecoder.decodeBitmap(
          ImageDecoder.createSource(c.getContentResolver(), R2DeviceGallery.uri(id)),
          (decoder, info, source) -> {
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB));
            int width = info.getSize().getWidth(), height = info.getSize().getHeight();
            double scale = Math.min(1, (double) edge / Math.max(width, height));
            decoder.setTargetSize(
                Math.max(1, (int) (width * scale)), Math.max(1, (int) (height * scale)));
          });
    BitmapFactory.Options bounds = new BitmapFactory.Options();
    bounds.inJustDecodeBounds = true;
    try (InputStream in = c.getContentResolver().openInputStream(R2DeviceGallery.uri(id))) {
      BitmapFactory.decodeStream(in, null, bounds);
    }
    if (bounds.outWidth < 1 || bounds.outHeight < 1) throw new IOException("SOURCE_UNAVAILABLE");
    BitmapFactory.Options options = new BitmapFactory.Options();
    options.inSampleSize = 1;
    options.inPreferredColorSpace = ColorSpace.get(ColorSpace.Named.SRGB);
    while (Math.max(bounds.outWidth, bounds.outHeight) / options.inSampleSize
        > (edge == 1600 ? edge : edge * 2)) options.inSampleSize *= 2;
    Bitmap bitmap;
    try (InputStream in = c.getContentResolver().openInputStream(R2DeviceGallery.uri(id))) {
      bitmap = BitmapFactory.decodeStream(in, null, options);
    }
    if (bitmap == null) throw new IOException("SOURCE_UNAVAILABLE");
    try (InputStream in = c.getContentResolver().openInputStream(R2DeviceGallery.uri(id))) {
      ExifInterface exif = new ExifInterface(in);
      Matrix transform = new Matrix();
      if (exif.isFlipped()) transform.postScale(-1, 1);
      transform.postRotate(exif.getRotationDegrees());
      if (!transform.isIdentity()) {
        Bitmap oriented =
            Bitmap.createBitmap(
                bitmap, 0, 0, bitmap.getWidth(), bitmap.getHeight(), transform, true);
        if (oriented != bitmap) bitmap.recycle();
        bitmap = oriented;
      }
    } catch (IOException ignored) {
    }
    return bitmap;
  }

  static boolean current(JSONObject row, JSONObject media, JSONObject config) {
    return row != null
        && R2DeviceGallery.stamp(media).equals(row.optString("stamp"))
        && (!config.optBoolean("ocr") || GalleryIntelligence.hasCurrentOcr(row))
        && (!config.optBoolean("visual") || GalleryIntelligence.hasCurrentVisual(row))
        && (!config.optBoolean("similar")
            || (row.optJSONObject("quality") != null
                && GalleryPhotoQuality.VERSION.equals(
                    row.optJSONObject("quality").optString("version"))))
        && (!config.optBoolean("people")
            || (GalleryFaceModels.VERSION.equals(row.optString("faceVersion"))
                && GalleryFaceQuality.VERSION.equals(row.optString("faceQualityVersion"))));
  }

  @Override public Result doWork() { return Result.success(); }
}
