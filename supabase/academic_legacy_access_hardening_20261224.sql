-- Legacy academic project only. No customer rows or balances are modified.
-- Preserve existing payment RPCs and require role/ownership on generic storage.
BEGIN;
DROP POLICY IF EXISTS "Allow delete for all" ON public.academic_documents;
DROP POLICY IF EXISTS "Allow insert for all" ON public.academic_documents;
DROP POLICY IF EXISTS "Allow select for all" ON public.academic_documents;
DROP POLICY IF EXISTS "Allow update for all" ON public.academic_documents;
DROP POLICY IF EXISTS academic_read ON public.academic_documents;
DROP POLICY IF EXISTS academic_legacy_safe_read ON public.academic_documents;
CREATE POLICY academic_legacy_safe_read ON public.academic_documents FOR SELECT TO anon, authenticated USING (
    (parent_path = 'posts' AND payload->>'status' = 'published')
    OR path = 'settings/prices'
    OR (auth.uid() IS NOT NULL AND (
        path = 'users/' || auth.uid()::text
        OR path LIKE 'users/' || auth.uid()::text || '/%'
        OR (parent_path = 'transactions' AND payload->>'userId' = auth.uid()::text)
        OR path = 'settings/qris_config'
    ))
    OR (select public.academic_is_admin())
);
DROP POLICY IF EXISTS academic_legacy_admin_write ON public.academic_documents;
CREATE POLICY academic_legacy_admin_write ON public.academic_documents FOR ALL TO authenticated
USING ((select public.academic_is_admin())) WITH CHECK ((select public.academic_is_admin()));
DROP POLICY IF EXISTS academic_legacy_personal_insert ON public.academic_documents;
CREATE POLICY academic_legacy_personal_insert ON public.academic_documents FOR INSERT TO authenticated WITH CHECK (
    parent_path IN ('users/' || auth.uid()::text || '/documents','users/' || auth.uid()::text || '/favorites')
    AND path LIKE parent_path || '/%' AND position('/' in substring(path from length(parent_path)+2))=0
);
DROP POLICY IF EXISTS academic_legacy_personal_update ON public.academic_documents;
CREATE POLICY academic_legacy_personal_update ON public.academic_documents FOR UPDATE TO authenticated
USING (parent_path IN ('users/' || auth.uid()::text || '/documents','users/' || auth.uid()::text || '/favorites'))
WITH CHECK (parent_path IN ('users/' || auth.uid()::text || '/documents','users/' || auth.uid()::text || '/favorites')
    AND path LIKE parent_path || '/%' AND position('/' in substring(path from length(parent_path)+2))=0);
-- Pending records only: cannot credit money or approve an order through generic writes.
DROP POLICY IF EXISTS academic_legacy_pending_insert ON public.academic_documents;
CREATE POLICY academic_legacy_pending_insert ON public.academic_documents FOR INSERT TO authenticated WITH CHECK (
    auth.uid() IS NOT NULL AND payload->>'userId'=auth.uid()::text AND payload->>'status'='pending'
    AND parent_path IN ('transactions','users/' || auth.uid()::text || '/purchases')
    AND path LIKE parent_path || '/%' AND position('/' in substring(path from length(parent_path)+2))=0
);
-- The generic helper previously bypassed all RLS, including anonymously.
ALTER FUNCTION public.academic_write_document(text,jsonb,boolean,boolean) SECURITY INVOKER;
REVOKE EXECUTE ON FUNCTION public.academic_write_document(text,jsonb,boolean,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.academic_write_document(text,jsonb,boolean,boolean) TO authenticated, service_role;
COMMIT;
