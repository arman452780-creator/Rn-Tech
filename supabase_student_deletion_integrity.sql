-- ============================================================================
-- RN-TECH Student Deletion Integrity & Storage Cleanup Policies
-- ============================================================================
-- Safe, idempotent SQL script for Supabase SQL Editor.
-- Preserves Row Level Security (RLS) and existing student/course records.
-- Does NOT reset registration_no or student_id sequences.
-- ============================================================================

-- 1. Ensure RLS is enabled on public.students and authenticated admins can DELETE
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'students'
          AND policyname = 'Authenticated admins can delete students'
    ) THEN
        CREATE POLICY "Authenticated admins can delete students"
            ON public.students
            FOR DELETE
            TO authenticated
            USING (true);
    END IF;
END $$;

-- 2. Ensure authenticated admins can remove student-owned photos from storage bucket 'student-photos'
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'storage'
          AND tablename = 'objects'
          AND policyname = 'Authenticated admins can delete student photos'
    ) THEN
        CREATE POLICY "Authenticated admins can delete student photos"
            ON storage.objects
            FOR DELETE
            TO authenticated
            USING (bucket_id = 'student-photos');
    END IF;
END $$;

-- 3. Ensure public.students is included in supabase_realtime publication for DELETE/UPDATE/INSERT events
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
       AND NOT EXISTS (
           SELECT 1
           FROM pg_publication_tables
           WHERE pubname = 'supabase_realtime'
             AND schemaname = 'public'
             AND tablename = 'students'
       ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.students;
    END IF;
END $$;

-- 4. Diagnostic inspection query: check any foreign keys referencing public.students
--    (Run separately in SQL Editor if you later add student-owned dependent tables)
-- SELECT
--     tc.table_schema,
--     tc.table_name,
--     kcu.column_name,
--     rc.delete_rule
-- FROM information_schema.table_constraints tc
-- JOIN information_schema.key_column_usage kcu
--   ON tc.constraint_name = kcu.constraint_name
-- JOIN information_schema.referential_constraints rc
--   ON tc.constraint_name = rc.constraint_name
-- JOIN information_schema.constraint_column_usage ccu
--   ON rc.unique_constraint_name = ccu.constraint_name
-- WHERE tc.constraint_type = 'FOREIGN KEY'
--   AND ccu.table_name = 'students';
