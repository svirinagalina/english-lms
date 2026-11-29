-- The AI's analysis of a Writing document, for staff (key = document key).
CREATE TABLE "WritingFeedback" (
    "key" TEXT NOT NULL,
    "task" TEXT NOT NULL,
    "textHash" TEXT NOT NULL DEFAULT '',
    "result" JSONB,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WritingFeedback_pkey" PRIMARY KEY ("key")
);
