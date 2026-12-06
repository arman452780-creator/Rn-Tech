-- ============================================================================
-- RN-TECH Courses Table Creation, Column Alignment & RLS Setup (Non-Destructive)
-- ============================================================================
-- Run this script in Supabase Dashboard -> SQL Editor -> New Query.
-- Safe and idempotent:
-- - Creates public.courses if it does not exist.
-- - Safely adds any missing columns if an older public.courses table exists.
-- - Preserves all existing courses and student records.
-- - Enables Row Level Security with proper SELECT/INSERT/UPDATE/DELETE policies.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_code TEXT DEFAULT NULL,
    course_name TEXT NOT NULL,
    course_category TEXT DEFAULT NULL,
    duration TEXT NOT NULL,
    fees TEXT DEFAULT NULL,
    instructor TEXT DEFAULT 'Reyaz Jalal',
    subjects TEXT[] DEFAULT '{}',
    batches TEXT[] DEFAULT '{}',
    active BOOLEAN NOT NULL DEFAULT true,
    enrolled_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Non-destructive column upgrades if public.courses already existed with fewer columns
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS course_code TEXT DEFAULT NULL;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS course_category TEXT DEFAULT NULL;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS fees TEXT DEFAULT NULL;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS instructor TEXT DEFAULT 'Reyaz Jalal';
ALTER TABLE public.courses ALTER COLUMN instructor SET DEFAULT 'Reyaz Jalal';

-- Update only legacy placeholder instructors ('Admin', empty, null); preserve custom names
UPDATE public.courses
SET instructor = 'Reyaz Jalal',
    updated_at = NOW()
WHERE instructor IS NULL
   OR btrim(instructor) = ''
   OR lower(btrim(instructor)) = 'admin';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS subjects TEXT[] DEFAULT '{}';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS batches TEXT[] DEFAULT '{}';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS enrolled_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Ensure unique course names (case-insensitive) to prevent duplicate courses
CREATE UNIQUE INDEX IF NOT EXISTS idx_courses_unique_name_ci
    ON public.courses (lower(btrim(course_name)));

-- Enable Row Level Security
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;

-- Policy 1: Public / anonymous visitors can view active courses on courses.html
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'courses'
          AND policyname = 'Public can view active courses'
    ) THEN
        CREATE POLICY "Public can view active courses"
            ON public.courses
            FOR SELECT
            TO anon
            USING (active = true);
    END IF;
END $$;

-- Policy 2: Authenticated admins can read all courses (active & inactive)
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
END $$;

-- Policy 3: Authenticated admins can insert, update, and delete courses
DO $$
BEGIN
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

-- Grant privileges (enforced by RLS policies above)
GRANT SELECT ON public.courses TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.courses TO authenticated;

-- Notify PostgREST to reload schema cache immediately
NOTIFY pgrst, 'reload schema';

-- ============================================================================
-- Optional Diagnostic Verification Queries (Run separately if inspecting)
-- ============================================================================
-- SELECT count(*) AS total_courses FROM public.courses;
-- SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'courses';
-- SELECT policyname, cmd, roles FROM pg_policies WHERE schemaname = 'public' AND tablename = 'courses';
