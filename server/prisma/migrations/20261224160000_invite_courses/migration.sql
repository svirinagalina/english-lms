-- Courses picked when a student is invited: opened when they accept.
-- "noTeacher": they bought a course only and are linked to nobody.
ALTER TABLE "Invite" ADD COLUMN "courseIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Invite" ADD COLUMN "noTeacher" BOOLEAN NOT NULL DEFAULT false;
