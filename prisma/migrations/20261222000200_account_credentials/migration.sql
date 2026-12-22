CREATE TABLE "AccountCredential" (
  "ownerId" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "ciphertext" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AccountCredential_pkey" PRIMARY KEY ("ownerId", "provider")
);
REVOKE ALL ON TABLE "AccountCredential" FROM PUBLIC;
