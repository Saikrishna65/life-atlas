CREATE TABLE "AtlasInferenceReservation" (
 "id" TEXT NOT NULL PRIMARY KEY, "ownerId" TEXT NOT NULL, "provider" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "inputUpper" INTEGER NOT NULL, "reservedMicros" INTEGER NOT NULL
);
CREATE INDEX "AtlasInferenceReservation_provider_createdAt_idx" ON "AtlasInferenceReservation"("provider","createdAt");
CREATE INDEX "AtlasInferenceReservation_ownerId_createdAt_idx" ON "AtlasInferenceReservation"("ownerId","createdAt");
CREATE TABLE "AtlasInferenceGate" (
 "provider" TEXT NOT NULL PRIMARY KEY, "leaseId" TEXT, "leaseUntil" TIMESTAMP(3), "cooldownUntil" TIMESTAMP(3)
);
CREATE TABLE "AtlasPublicGuideCache" (
 "key" TEXT NOT NULL PRIMARY KEY, "answer" TEXT NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL
);
