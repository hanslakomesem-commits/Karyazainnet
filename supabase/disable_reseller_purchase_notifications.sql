-- Disable the optional notification side effect without changing wallet purchase or Link 7 logic.
create or replace function public.academic_notify_reseller_wallet_purchase(p jsonb) returns void
language plpgsql set search_path='' as $$ begin return; end $$;
revoke all on function public.academic_notify_reseller_wallet_purchase(jsonb) from public,anon,authenticated;
do $$ begin
 if exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='academic_reseller_purchase_notifications') then
  alter publication supabase_realtime drop table public.academic_reseller_purchase_notifications;
 end if;
end $$;
revoke all on public.academic_reseller_purchase_notifications from public,anon,authenticated;
-- Retain historical notification copies privately; financial records are untouched.
