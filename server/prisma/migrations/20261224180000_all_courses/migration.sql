-- With a teacher: true = every course, false = only the assigned ones.
-- null = from before this choice (assigned ones if any, else every course),
-- so nobody already here gains or loses a course.
ALTER TABLE "User" ADD COLUMN "allCourses" BOOLEAN;
ALTER TABLE "Invite" ADD COLUMN "allCourses" BOOLEAN;
