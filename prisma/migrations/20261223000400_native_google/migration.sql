CREATE TABLE "AtlasNativeLoginUse" ("nonceHash" TEXT PRIMARY KEY, "expiresAt" TIMESTAMP(3) NOT NULL);
CREATE INDEX "AtlasNativeLoginUse_expiresAt_idx" ON "AtlasNativeLoginUse"("expiresAt");
CREATE TABLE "AtlasNativeDeviceSession" ("tokenHash" TEXT PRIMARY KEY, "subject" TEXT NOT NULL, "email" TEXT NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL);
CREATE INDEX "AtlasNativeDeviceSession_expiresAt_idx" ON "AtlasNativeDeviceSession"("expiresAt");
