-- ============================================================================
-- RN-TECH Automatic Course Duration & Student Status Management Migration
-- ============================================================================
-- Safe, idempotent, non-destructive migration for Supabase PostgreSQL.
-- Reuses existing `students.date_of_admission` and `students.course_duration`
-- columns (no duplicate start-date or duration columns created).
--
-- Instructions:
-- 1. Open your Supabase Dashboard -> SQL Editor -> New Query.
-- 2. Paste this entire script and click "Run".
-- 3. Existing student records, photos, and RLS policies remain intact.
-- ============================================================================

-- 1. Add missing columns safely (non-destructive)
ALTER TABLE public.students
    ADD COLUMN IF NOT EXISTS administrative_status TEXT DEFAULT NULL;

ALTER TABLE public.students
    ADD COLUMN IF NOT EXISTS course_end_date DATE DEFAULT NULL;

-- Ensure administrative_status only accepts valid override values or NULL
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'students_administrative_status_check'
          AND conrelid = 'public.students'::regclass
    ) THEN
        ALTER TABLE public.students
            ADD CONSTRAINT students_administrative_status_check
            CHECK (administrative_status IS NULL OR administrative_status IN ('ON_HOLD', 'CANCELLED'));
    END IF;
END $$;

-- Helpful indexes for filtering and reporting
CREATE INDEX IF NOT EXISTS idx_students_administrative_status
    ON public.students (administrative_status);

CREATE INDEX IF NOT EXISTS idx_students_course_end_date
    ON public.students (course_end_date);


-- 2. Calendar-based course duration parser and completion date calculator
--    Handles: Months, Years, Weeks, Days, compound values (e.g. '1 Year 6 Months'),
--    month-end clamping (e.g. Jan 31 + 1 Month = Feb 28/29), and leap years.
--    Returns NULL for missing, zero, negative, or invalid durations.
CREATE OR REPLACE FUNCTION public.rntech_calculate_course_end_date(
    start_date DATE,
    duration_text TEXT
)
RETURNS DATE
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    cleaned TEXT;
    remainder TEXT;
    m TEXT[];
    qty INTEGER;
    unit TEXT;
    total_years INTEGER := 0;
    total_months INTEGER := 0;
    total_weeks INTEGER := 0;
    total_days INTEGER := 0;
    matched_count INTEGER := 0;
    result_date DATE;
BEGIN
    IF start_date IS NULL OR duration_text IS NULL THEN
        RETURN NULL;
    END IF;

    cleaned := btrim(duration_text);
    IF cleaned = '' OR lower(cleaned) IN ('n/a', 'na', 'none', 'null', 'undefined', '-') THEN
        RETURN NULL;
    END IF;

    -- Reject negative numbers
    IF cleaned ~ '(^|\s)-\d' THEN
        RETURN NULL;
    END IF;

    -- Extract valid duration tokens
    FOR m IN
        SELECT regexp_matches(
            cleaned,
            '(\d+)\s*(years?|yrs?|y|months?|mos?|mo|m|weeks?|wks?|wk|w|days?|d)\y',
            'gi'
        )
    LOOP
        qty := m[1]::INTEGER;
        unit := lower(m[2]);
        matched_count := matched_count + 1;

        IF left(unit, 1) = 'y' THEN
            total_years := total_years + qty;
        ELSIF left(unit, 1) = 'm' THEN
            total_months := total_months + qty;
        ELSIF left(unit, 1) = 'w' THEN
            total_weeks := total_weeks + qty;
        ELSIF left(unit, 1) = 'd' THEN
            total_days := total_days + qty;
        END IF;
    END LOOP;

    IF matched_count = 0 THEN
        RETURN NULL;
    END IF;

    -- Ensure no unexpected non-connector characters remain outside parsed tokens
    remainder := regexp_replace(
        cleaned,
        '(\d+)\s*(years?|yrs?|y|months?|mos?|mo|m|weeks?|wks?|wk|w|days?|d)\y',
        ' ',
        'gi'
    );
    remainder := regexp_replace(remainder, '\yand\y', '', 'gi');
    remainder := regexp_replace(remainder, '[\s,+&]+', '', 'g');

    IF length(remainder) > 0 THEN
        RETURN NULL;
    END IF;

    IF total_years = 0 AND total_months = 0 AND total_weeks = 0 AND total_days = 0 THEN
        RETURN NULL;
    END IF;

    -- PostgreSQL interval addition performs calendar month/year addition with month-end clamping
    result_date := (start_date + make_interval(years => total_years, months => total_months))::DATE;
    result_date := (result_date + make_interval(weeks => total_weeks, days => total_days))::DATE;

    RETURN result_date;
END;
$$;


-- 3. Trigger function to keep course_end_date synchronized automatically
CREATE OR REPLACE FUNCTION public.rntech_sync_student_course_end_date()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.course_end_date := public.rntech_calculate_course_end_date(
        NEW.date_of_admission,
        NEW.course_duration
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_students_sync_course_end_date ON public.students;
CREATE TRIGGER trg_students_sync_course_end_date
    BEFORE INSERT OR UPDATE OF date_of_admission, course_duration
    ON public.students
    FOR EACH ROW
    EXECUTE FUNCTION public.rntech_sync_student_course_end_date();


-- 4. Safe, non-destructive backfill for existing student records
--    a) Only fill students.course_duration if it is currently empty AND
--       public.courses exists with a matching course duration.
DO $$
BEGIN
    IF to_regclass('public.courses') IS NOT NULL THEN
        UPDATE public.students s
        SET course_duration = c.duration
        FROM (
            SELECT DISTINCT ON (lower(btrim(course_name)))
                lower(btrim(course_name)) AS normalized_name,
                duration
            FROM public.courses
            WHERE duration IS NOT NULL
              AND btrim(duration) <> ''
            ORDER BY lower(btrim(course_name)), created_at DESC
        ) c
        WHERE (s.course_duration IS NULL OR btrim(s.course_duration) = '')
          AND s.course IS NOT NULL
          AND lower(btrim(s.course)) = c.normalized_name;
    END IF;
END $$;

--    b) Backfill course_end_date where reliable admission date & duration exist
UPDATE public.students
SET course_end_date = public.rntech_calculate_course_end_date(date_of_admission, course_duration)
WHERE date_of_admission IS NOT NULL
  AND course_duration IS NOT NULL
  AND btrim(course_duration) <> ''
  AND course_end_date IS DISTINCT FROM public.rntech_calculate_course_end_date(date_of_admission, course_duration);


-- 5. Computed View using Asia/Kolkata timezone (zero background writes required)
--    security_invoker = true ensures existing RLS policies on public.students apply.
CREATE OR REPLACE VIEW public.students_lifecycle_view
WITH (security_invoker = true)
AS
WITH base AS (
    SELECT
        s.*,
        (NOW() AT TIME ZONE 'Asia/Kolkata')::DATE AS ist_today,
        COALESCE(
            s.course_end_date,
            public.rntech_calculate_course_end_date(s.date_of_admission, s.course_duration)
        ) AS effective_end_date
    FROM public.students s
)
SELECT
    b.*,
    CASE
        WHEN b.administrative_status = 'CANCELLED' THEN 'CANCELLED'
        WHEN b.administrative_status = 'ON_HOLD' THEN 'ON_HOLD'
        WHEN b.date_of_admission IS NULL OR b.effective_end_date IS NULL THEN 'DATA_INCOMPLETE'
        WHEN b.ist_today < b.date_of_admission THEN 'UPCOMING'
        WHEN b.ist_today >= b.effective_end_date THEN 'COMPLETED'
        WHEN (b.effective_end_date - b.ist_today) <= 15 THEN 'ENDING_SOON'
        ELSE 'ACTIVE'
    END AS lifecycle_status,
    CASE
        WHEN b.date_of_admission IS NOT NULL AND b.effective_end_date IS NOT NULL
            THEN GREATEST(0, b.effective_end_date - b.date_of_admission)
        ELSE NULL
    END AS total_course_days,
    CASE
        WHEN b.date_of_admission IS NULL OR b.effective_end_date IS NULL THEN NULL
        WHEN b.ist_today < b.date_of_admission THEN 0
        WHEN b.ist_today >= b.effective_end_date THEN GREATEST(0, b.effective_end_date - b.date_of_admission)
        ELSE LEAST(
            GREATEST(0, b.effective_end_date - b.date_of_admission),
            GREATEST(0, b.ist_today - b.date_of_admission)
        )
    END AS elapsed_course_days,
    CASE
        WHEN b.date_of_admission IS NULL OR b.effective_end_date IS NULL THEN NULL
        WHEN b.ist_today < b.date_of_admission THEN GREATEST(0, b.effective_end_date - b.date_of_admission)
        WHEN b.ist_today >= b.effective_end_date THEN 0
        ELSE GREATEST(0, b.effective_end_date - b.ist_today)
    END AS remaining_course_days,
    CASE
        WHEN b.date_of_admission IS NULL OR b.effective_end_date IS NULL THEN 0
        WHEN b.ist_today < b.date_of_admission THEN 0
        WHEN b.ist_today >= b.effective_end_date THEN 100
        WHEN (b.effective_end_date - b.date_of_admission) <= 0 THEN 0
        ELSE LEAST(
            99,
            GREATEST(
                0,
                ROUND(
                    ((b.ist_today - b.date_of_admission)::NUMERIC
                    / (b.effective_end_date - b.date_of_admission)::NUMERIC) * 100
                )::INTEGER
            )
        )
    END AS completion_percentage
FROM base b;

-- Grant read access on the computed view to authenticated users (subject to RLS on students)
GRANT SELECT ON public.students_lifecycle_view TO authenticated;
