-- ============================================================================
-- RN-TECH Student-Course Mapping & Default Instructor Migration (Non-Destructive)
-- ============================================================================
-- Safe, idempotent migration for Supabase SQL Editor:
-- 1. Ensures public.courses default instructor is 'Reyaz Jalal' and updates
--    only legacy 'Admin'/empty/null instructors (never overwrites custom names).
-- 2. Adds nullable foreign key students.course_id -> courses.id (ON DELETE SET NULL).
-- 3. Non-destructively backfills students.course_id for existing students using
--    exact normalized course names, course codes, and verified RN-TECH aliases.
--    Does NOT alter students.course, registration dates, student IDs, or durations.
-- 4. Outputs a mapping verification report & lists any unmatched student records.
-- ============================================================================

-- 1. Default instructor update on public.courses (preserves custom instructors)
DO $$
BEGIN
    IF to_regclass('public.courses') IS NOT NULL THEN
        ALTER TABLE public.courses
            ALTER COLUMN instructor SET DEFAULT 'Reyaz Jalal';

        UPDATE public.courses
        SET instructor = 'Reyaz Jalal',
            updated_at = NOW()
        WHERE instructor IS NULL
           OR btrim(instructor) = ''
           OR lower(btrim(instructor)) IN ('admin', 'unassigned');
    END IF;
END $$;

-- 2. Add stable course_id foreign key on public.students (ON DELETE SET NULL)
DO $$
BEGIN
    IF to_regclass('public.courses') IS NOT NULL THEN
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

-- 3. Non-destructive backfill of students.course_id (only where currently NULL)
DO $$
BEGIN
    IF to_regclass('public.courses') IS NOT NULL THEN
        -- Step 3a: Exact normalized course_name match
        UPDATE public.students s
        SET course_id = c.id
        FROM public.courses c
        WHERE s.course_id IS NULL
          AND s.course IS NOT NULL
          AND regexp_replace(lower(btrim(s.course)), '\s+', ' ', 'g')
              = regexp_replace(lower(btrim(c.course_name)), '\s+', ' ', 'g');

        -- Step 3b: Unique course_code match
        UPDATE public.students s
        SET course_id = c.id
        FROM (
            SELECT course_code, min(id::text)::uuid AS id
            FROM public.courses
            WHERE course_code IS NOT NULL AND btrim(course_code) <> ''
            GROUP BY lower(btrim(course_code)), course_code
            HAVING count(*) = 1
        ) c
        WHERE s.course_id IS NULL
          AND s.course IS NOT NULL
          AND lower(btrim(s.course)) = lower(btrim(c.course_code));

        -- Step 3c: Verified RN-TECH abbreviations & legacy spelling aliases
        WITH aliases(alias_key, canonical_name) AS (
            VALUES
                ('adca', 'advance diploma in computer application'),
                ('advanced diploma in computer application', 'advance diploma in computer application'),
                ('advance diploma in computer applications', 'advance diploma in computer application'),
                ('advanced diploma in computer applications', 'advance diploma in computer application'),
                ('dca', 'diploma in computer application'),
                ('diploma in computer applications', 'diploma in computer application'),
                ('pgdca', 'post graduate in diploma in computer application'),
                ('post graduate diploma in computer application', 'post graduate in diploma in computer application'),
                ('adfa', 'advance diploma in financial accounting'),
                ('advanced diploma in financial accounting', 'advance diploma in financial accounting'),
                ('dfa', 'diploma in financial accounting'),
                ('doa', 'diploma in office automation'),
                ('dtp', 'diploma in desktop publishing'),
                ('cbc', 'certificate in basic computer'),
                ('ccfa', 'certificate in computer financial accounting'),
                ('cfa', 'certificate in financial accounting'),
                ('ctp', 'certificate in tally prime'),
                ('tally prime', 'certificate in tally prime'),
                ('ms word', 'microsoft word'),
                ('ms excel', 'microsoft excel'),
                ('ms powerpoint', 'microsoft powerpoint'),
                ('photoshop', 'adobe photoshop'),
                ('adobe pagemaker', 'adobe page maker'),
                ('pagemaker', 'adobe page maker'),
                ('coreldraw', 'corel draw'),
                ('html', 'hyper text markup language'),
                ('xml', 'extensible markup language'),
                ('dhtml', 'dynamic hyper text markup language'),
                ('ccjp', 'certificate in core java programming'),
                ('bcth', 'basic computer typing in hindi'),
                ('bcte', 'basic computer typing in english'),
                ('dct', 'diploma in computer typing'),
                ('adcts', 'advance diploma in computer typing & shorthand'),
                ('ccht', 'certificate in computer hindi typing'),
                ('ccet', 'certificate in computer english typing'),
                ('ccpt', 'certificate in c++ training'),
                ('cpt', 'certificate in python training'),
                ('csqlt', 'certificate in sql training'),
                ('es', 'english spoken'),
                ('spoken english', 'english spoken'),
                ('certificate in english', 'english spoken')
        )
        UPDATE public.students s
        SET course_id = c.id
        FROM aliases a
        JOIN public.courses c
          ON regexp_replace(lower(btrim(c.course_name)), '\s+', ' ', 'g') = a.canonical_name
        WHERE s.course_id IS NULL
          AND s.course IS NOT NULL
          AND regexp_replace(lower(btrim(s.course)), '\s+', ' ', 'g') = a.alias_key;
    END IF;
END $$;

-- 4. Mapping Verification Report Queries
--    (Run to inspect matched course-wise counts and identify any unmatched students)
SELECT
    c.course_name,
    c.course_code,
    c.instructor,
    COUNT(s.id) AS matched_students
FROM public.courses c
LEFT JOIN public.students s ON s.course_id = c.id
GROUP BY c.id, c.course_name, c.course_code, c.instructor
ORDER BY matched_students DESC, c.course_name ASC;

SELECT
    id,
    student_id,
    student_name,
    course AS unmatched_course_value,
    course_duration,
    date_of_admission
FROM public.students
WHERE course_id IS NULL
ORDER BY created_at DESC;
