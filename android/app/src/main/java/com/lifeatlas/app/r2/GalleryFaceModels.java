package com.lifeatlas.app.r2;

import android.content.Context;
import java.io.File;

/** Compatibility constants for old encrypted indexes. Face models are retired. */
final class GalleryFaceModels {
  static final String VERSION = "48b10fa505aeb51fbd127fc60a5c660040e823b7";
  static final long BYTES = 0L;

  static boolean ready(Context context) { return false; }

  static void remove(Context context) {
    File dir = new File(context.getNoBackupFilesDir(), "gallery-models/people-v1");
    File[] files = dir.listFiles();
    if (files != null) for (File file : files) if (file.isFile()) file.delete();
    dir.delete();
  }

  static float[] normalize(float[] vector) {
    double length = 0;
    for (float value : vector) {
      if (!Float.isFinite(value)) throw new IllegalArgumentException("PEOPLE_MODEL_INVALID");
      length += value * value;
    }
    if (vector.length != 128 || length < 1e-10) throw new IllegalArgumentException("PEOPLE_MODEL_INVALID");
    for (int i = 0; i < vector.length; i++) vector[i] /= (float) Math.sqrt(length);
    return vector;
  }
}
