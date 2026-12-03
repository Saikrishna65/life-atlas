package com.lifeatlas.app.r2;

import android.content.Context;
import java.io.IOException;
import java.io.File;

/** Compatibility constants for old encrypted indexes. Visual models are retired. */
final class GalleryClip {
  static final String REVISION = "6ef1ebc8b0766a7a8d11b146462c99cdf74dd22d";
  static final long DOWNLOAD_BYTES = 0L;
  static final Object LOCK = new Object();

  static boolean ready(Context context) { return false; }

  static void remove(Context context) {
    File dir = new File(context.getNoBackupFilesDir(), "gallery-models/clip-v1");
    File[] files = dir.listFiles();
    if (files != null) for (File file : files) if (file.isFile()) file.delete();
    dir.delete();
  }

  static float[] normalize(float[] vector) throws IOException {
    if (vector.length != 512) throw new IOException("SEARCH_MODEL_INVALID");
    double sum = 0;
    for (float value : vector) {
      if (!Float.isFinite(value)) throw new IOException("SEARCH_MODEL_INVALID");
      sum += value * value;
    }
    if (sum < 1e-12) throw new IOException("SEARCH_MODEL_INVALID");
    for (int i = 0; i < vector.length; i++) vector[i] /= (float) Math.sqrt(sum);
    return vector;
  }

  static double cosine(float[] a, float[] b) {
    if (a.length != b.length) return -1;
    double value = 0;
    for (int i = 0; i < a.length; i++) value += a[i] * b[i];
    return value;
  }
}
