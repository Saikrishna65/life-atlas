CREATE TABLE "FinanceLoginGrant" (
  "challenge" TEXT PRIMARY KEY,
  "subject" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "FinanceLoginGrant_expiresAt_idx" ON "FinanceLoginGrant"("expiresAt");
CREATE TABLE "FinanceDeviceSession" (
  "tokenHash" TEXT PRIMARY KEY,
  "subject" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "FinanceDeviceSession_expiresAt_idx" ON "FinanceDeviceSession"("expiresAt");
