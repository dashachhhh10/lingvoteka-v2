CREATE TABLE "WordPracticeSession" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "requestKey" TEXT NOT NULL,
  "mode" TEXT NOT NULL CHECK ("mode" IN ('writing', 'material')),
  "phase" TEXT NOT NULL CHECK ("phase" IN ('cards', 'bridge', 'writing', 'complete')),
  "materialId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "WordPracticeSession_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "WordPracticeItem" (
  "id" TEXT NOT NULL,
  "sessionId" TEXT NOT NULL,
  "vocabItemId" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "cardRating" INTEGER CHECK ("cardRating" BETWEEN 1 AND 4),
  "answer" TEXT,
  "correct" BOOLEAN,
  "skipped" BOOLEAN NOT NULL DEFAULT false,
  "answeredAt" TIMESTAMP(3),
  CONSTRAINT "WordPracticeItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "WordPracticeSession_ownerId_requestKey_key" ON "WordPracticeSession"("ownerId", "requestKey");
CREATE INDEX "WordPracticeSession_ownerId_updatedAt_idx" ON "WordPracticeSession"("ownerId", "updatedAt");
CREATE INDEX "WordPracticeSession_materialId_idx" ON "WordPracticeSession"("materialId");
CREATE UNIQUE INDEX "WordPracticeItem_sessionId_position_key" ON "WordPracticeItem"("sessionId", "position");
CREATE UNIQUE INDEX "WordPracticeItem_sessionId_vocabItemId_key" ON "WordPracticeItem"("sessionId", "vocabItemId");
CREATE INDEX "WordPracticeItem_vocabItemId_idx" ON "WordPracticeItem"("vocabItemId");
ALTER TABLE "WordPracticeSession" ADD CONSTRAINT "WordPracticeSession_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WordPracticeSession" ADD CONSTRAINT "WordPracticeSession_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WordPracticeItem" ADD CONSTRAINT "WordPracticeItem_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "WordPracticeSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WordPracticeItem" ADD CONSTRAINT "WordPracticeItem_vocabItemId_fkey" FOREIGN KEY ("vocabItemId") REFERENCES "VocabItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
