ALTER TABLE "WordPracticeItem" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'legacy';
ALTER TABLE "WordPracticeItem" ADD COLUMN "choices" JSONB;
ALTER TABLE "WordPracticeItem" ADD CONSTRAINT "WordPracticeItem_kind_check" CHECK ("kind" IN ('legacy', 'card', 'writing', 'choice'));
ALTER TABLE "WordPracticeSession" DROP CONSTRAINT "WordPracticeSession_phase_check";
ALTER TABLE "WordPracticeSession" ADD CONSTRAINT "WordPracticeSession_phase_check" CHECK ("phase" IN ('cards', 'bridge', 'writing', 'mixed', 'complete'));
