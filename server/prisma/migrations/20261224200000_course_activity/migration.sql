-- What a student does in a course: a lesson opened (itemId null) or an exercise checked.
CREATE TABLE "CourseActivity" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "itemId" TEXT,
    "correct" INTEGER,
    "total" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourseActivity_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CourseActivity_userId_createdAt_idx" ON "CourseActivity"("userId", "createdAt");
CREATE INDEX "CourseActivity_lessonId_idx" ON "CourseActivity"("lessonId");
ALTER TABLE "CourseActivity" ADD CONSTRAINT "CourseActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CourseActivity" ADD CONSTRAINT "CourseActivity_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "CourseLesson"("id") ON DELETE CASCADE ON UPDATE CASCADE;
