-- An individual student with a course has the whole platform for as long as
-- the course is open (six months); a student with a teacher, while they have one.
ALTER TABLE "User" ADD COLUMN "courseUntil" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "leftTeacherAt" TIMESTAMP(3);

-- People whose course is open now get the platform until the same day.
UPDATE "User" u SET "courseUntil" = a."until"
FROM (SELECT "userId", MAX("until") AS "until" FROM "CourseAccess" GROUP BY "userId") a
WHERE a."userId" = u."id" AND a."until" > NOW();

-- The old four-month term, saved from the form with its default, becomes six months.
UPDATE "Course" SET "accessDays" = 183 WHERE "accessDays" = 122;
