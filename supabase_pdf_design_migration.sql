-- ============================================================================
-- RN-TECH Global PDF Design & Layout Settings Table (Non-Destructive)
-- ============================================================================
-- Run this script in Supabase Dashboard -> SQL Editor -> New Query.
-- Enables saving the Registration Form PDF design globally from Admin Portal
-- so that ALL student PDFs (Admin & Public Portal register.html) share the
-- exact same customized layout, colors, typography, and visibility settings.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.pdf_design_settings (
    template_key TEXT PRIMARY KEY,
    design_config JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by TEXT DEFAULT NULL
);

-- Enable Row Level Security
ALTER TABLE public.pdf_design_settings ENABLE ROW LEVEL SECURITY;

-- Policy 1: Public (anon) & authenticated users can read PDF design settings
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'pdf_design_settings'
          AND policyname = 'Public and authenticated can read pdf design'
    ) THEN
        CREATE POLICY "Public and authenticated can read pdf design"
            ON public.pdf_design_settings
            FOR SELECT
            TO anon, authenticated
            USING (true);
    END IF;
END $$;

-- Policy 2: Authenticated admins can insert, update, and delete PDF design settings
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'pdf_design_settings'
          AND policyname = 'Authenticated users can manage pdf design'
    ) THEN
        CREATE POLICY "Authenticated users can manage pdf design"
            ON public.pdf_design_settings
            FOR ALL
            TO authenticated
            USING (true)
            WITH CHECK (true);
    END IF;
END $$;

-- Grant privileges (enforced by RLS policies above)
GRANT SELECT ON public.pdf_design_settings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pdf_design_settings TO authenticated;

-- Seed default registration_form row if not present
INSERT INTO public.pdf_design_settings (template_key, design_config)
VALUES ('registration_form', '{}'::jsonb)
ON CONFLICT (template_key) DO NOTHING;

-- Notify PostgREST to reload schema cache immediately
NOTIFY pgrst, 'reload schema';
