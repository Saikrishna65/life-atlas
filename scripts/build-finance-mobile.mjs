// Builds only the offline web assets; does not sign, package or publish an APK.
process.env.ATLAS_FINANCE_ONLY = "1";
await import("./build-mobile.mjs");
