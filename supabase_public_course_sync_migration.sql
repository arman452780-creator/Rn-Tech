-- ============================================================================
-- RN-TECH Dynamic Public Course Synchronization & Security Migration
-- ============================================================================
-- Safe, idempotent, non-destructive SQL script for Supabase SQL Editor.
-- Covers:
-- 1. Optional `description` column on `public.courses`
-- 2. Strict RLS policies (`anon` read-only active courses; `authenticated` full access)
-- 3. Supabase Realtime publication + REPLICA IDENTITY FULL on `public.courses`
-- 4. Database-level validation on `public.students` INSERT rejecting inactive/missing courses
-- 5. Database-level deletion protection preventing course deletion when students are enrolled
-- 6. Non-destructive historical backfill for unlinked `students.course_id` & blank `course_duration`
-- ============================================================================

-- 1. Safe non-destructive schema extensions
ALTER TABLE public.courses
    ADD COLUMN IF NOT EXISTS description TEXT DEFAULT NULL;

-- Ensure students.course_id exists cleanly with ON DELETE SET NULL (never CASCADE)
DO $$
BEGIN
    IF to_regclass('public.courses') IS NOT NULL AND to_regclass('public.students') IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'students'
              AND column_name = 'course_id'
        ) THEN
            ALTER TABLE public.students
                ADD COLUMN course_id UUID REFERENCES public.courses(id) ON DELETE SET NULL;
        END IF;

        CREATE INDEX IF NOT EXISTS idx_students_course_id
            ON public.students (course_id);
    END IF;
END $$;


-- 2. Strict Row Level Security on `public.courses`
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;

-- Enforce least privilege on anon role
REVOKE INSERT, UPDATE, DELETE ON public.courses FROM anon;
GRANT SELECT ON public.courses TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.courses TO authenticated;

-- Ensure public anonymous visitors can read ONLY active courses
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'courses'
          AND policyname = 'Public can view active courses'
    ) THEN
        ALTER POLICY "Public can view active courses"
            ON public.courses
            TO anon
            USING (active = true);
    ELSE
        CREATE POLICY "Public can view active courses"
            ON public.courses
            FOR SELECT
            TO anon
            USING (active = true);
    END IF;
END $$;

-- Ensure authenticated admins can view & manage all courses
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'courses'
          AND policyname = 'Authenticated users can view all courses'
    ) THEN
        CREATE POLICY "Authenticated users can view all courses"
            ON public.courses
            FOR SELECT
            TO authenticated
            USING (true);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'courses'
          AND policyname = 'Authenticated users can manage courses'
    ) THEN
        CREATE POLICY "Authenticated users can manage courses"
            ON public.courses
            FOR ALL
            TO authenticated
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;


-- 3. Enable Supabase Realtime events (INSERT, UPDATE, DELETE) for `public.courses`
ALTER TABLE public.courses REPLICA IDENTITY FULL;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
       AND NOT EXISTS (
           SELECT 1
           FROM pg_publication_tables
           WHERE pubname = 'supabase_realtime'
             AND schemaname = 'public'
             AND tablename = 'courses'
       ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.courses;
    END IF;
END $$;


-- 4. Database-level validation blocking new student registrations for inactive/unavailable courses
--    Applies ONLY on INSERT so historical students of deactivated courses remain editable.
CREATE OR REPLACE FUNCTION public.rntech_validate_student_course_on_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    matched_course RECORD;
    normalized_input TEXT;
    has_courses BOOLEAN := false;
BEGIN
    SELECT EXISTS (SELECT 1 FROM public.courses LIMIT 1) INTO has_courses;
    IF NOT has_courses THEN
        RETURN NEW;
    END IF;

    IF NEW.course_id IS NOT NULL THEN
        SELECT id, course_name, duration, active
        INTO matched_course
        FROM public.courses
        WHERE id = NEW.course_id
        LIMIT 1;

        IF matched_course.id IS NULL OR matched_course.active IS NOT TRUE THEN
            RAISE EXCEPTION 'Selected course is currently inactive or unavailable for new admissions.'
                USING ERRCODE = '23514';
        END IF;

        IF NEW.course IS NULL OR btrim(NEW.course) = '' THEN
            NEW.course := matched_course.course_name;
        END IF;

        IF (NEW.course_duration IS NULL OR btrim(NEW.course_duration) = '')
           AND matched_course.duration IS NOT NULL AND btrim(matched_course.duration) <> '' THEN
            NEW.course_duration := matched_course.duration;
        END IF;

        RETURN NEW;
    END IF;

    normalized_input := regexp_replace(lower(btrim(COALESCE(NEW.course, ''))), '\s+', ' ', 'g');
    IF normalized_input <> '' THEN
        SELECT id, course_name, duration, active
        INTO matched_course
        FROM public.courses
        WHERE regexp_replace(lower(btrim(course_name)), '\s+', ' ', 'g') = normalized_input
        LIMIT 1;

        IF matched_course.id IS NOT NULL THEN
            IF matched_course.active IS NOT TRUE THEN
                RAISE EXCEPTION 'Selected course is currently inactive or unavailable for new admissions.'
                    USING ERRCODE = '23514';
            END IF;

            NEW.course_id := matched_course.id;
            IF (NEW.course_duration IS NULL OR btrim(NEW.course_duration) = '')
               AND matched_course.duration IS NOT NULL AND btrim(matched_course.duration) <> '' THEN
                NEW.course_duration := matched_course.duration;
            END IF;
        ELSIF auth.role() = 'anon' THEN
            RAISE EXCEPTION 'Selected course is not available for public registration.'
                USING ERRCODE = '23514';
        END IF;
    ELSIF auth.role() = 'anon' THEN
        RAISE EXCEPTION 'Please select an active course for registration.'
            USING ERRCODE = '23514';
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_students_validate_active_course ON public.students;
CREATE TRIGGER trg_students_validate_active_course
    BEFORE INSERT
    ON public.students
    FOR EACH ROW
    EXECUTE FUNCTION public.rntech_validate_student_course_on_insert();


-- 5. Prevent destructive course deletion when enrolled students exist
CREATE OR REPLACE FUNCTION public.rntech_prevent_delete_course_with_students()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    enrolled_students_count INTEGER := 0;
BEGIN
    SELECT COUNT(*)
    INTO enrolled_students_count
    FROM public.students s
    WHERE s.course_id = OLD.id
       OR (
           s.course_id IS NULL
           AND OLD.course_name IS NOT NULL
           AND regexp_replace(lower(btrim(COALESCE(s.course, ''))), '\s+', ' ', 'g')
               = regexp_replace(lower(btrim(OLD.course_name)), '\s+', ' ', 'g')
       );

    IF enrolled_students_count > 0 THEN
        RAISE EXCEPTION 'Cannot delete course "%" because % student record(s) are associated with it. Deactivate the course instead.',
            OLD.course_name, enrolled_students_count
            USING ERRCODE = '23503';
    END IF;

    RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_courses_prevent_delete_with_students ON public.courses;
CREATE TRIGGER trg_courses_prevent_delete_with_students
    BEFORE DELETE
    ON public.courses
    FOR EACH ROW
    EXECUTE FUNCTION public.rntech_prevent_delete_course_with_students();


-- 6. Safe, non-destructive historical backfill (only fills missing course_id / blank duration)
UPDATE public.students s
SET course_id = c.id
FROM public.courses c
WHERE s.course_id IS NULL
  AND s.course IS NOT NULL
  AND regexp_replace(lower(btrim(s.course)), '\s+', ' ', 'g')
      = regexp_replace(lower(btrim(c.course_name)), '\s+', ' ', 'g');

UPDATE public.students s
SET course_duration = c.duration
FROM public.courses c
WHERE (s.course_duration IS NULL OR btrim(s.course_duration) = '')
  AND (
      s.course_id = c.id
      OR (
          s.course IS NOT NULL
          AND regexp_replace(lower(btrim(s.course)), '\s+', ' ', 'g')
              = regexp_replace(lower(btrim(c.course_name)), '\s+', ' ', 'g')
      )
  )
  AND c.duration IS NOT NULL
  AND btrim(c.duration) <> '';


-- Reload PostgREST schema cache
NOTIFY pgrst, 'reload schema';
