# Neon academic account status — verified repair, 18 December 2026

Scope: existing Neon recovery database only. Do not apply to the Supabase production database or create new roles. The endpoint remains authenticated-only; the identity mapping, verified-email and banned-user checks, role determination, wallet snapshot and transactions-disabled fields are unchanged. The fallback reads transaction-local JWT claims only in the Data API authenticator session after it has switched to the authenticated role, and fails closed on a conflicting subject. No user identity, token or credential is stored here.

## Applied SQL

```sql
CREATE OR REPLACE FUNCTION nota_recovery.academic_account_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 result jsonb;
 actor text:=nullif(auth.user_id(),'');
 request_claims jsonb;
begin
 -- Neon Data API validates the JWT before entering PostgreSQL. Only its
 -- authenticator session, explicitly switched to authenticated, may use the
 -- transaction-local verified JWT claims as a fallback. Never trust request
 -- parameters or the role/identity supplied by an anonymous client.
 if session_user='authenticator' and pg_catalog.current_setting('role',true)='authenticated' then
  request_claims:=nullif(pg_catalog.current_setting('request.jwt.claims',true),'')::jsonb;
  if request_claims->>'role'='authenticated' and nullif(request_claims->>'sub','') is not null then
   if actor is not null and actor is distinct from request_claims->>'sub' then
    raise exception 'ACCOUNT_NOT_VERIFIED' using errcode='42501';
   end if;
   actor:=coalesce(actor,request_claims->>'sub');
  end if;
 end if;
 select jsonb_build_object('account_role',i.source_role,'captured_at',w.captured_at,'wallet_status',case when w.source_uid is null then 'REVIEW' when w.uid_state='VALID' and w.email_state='VALID' and w.uid_balance=w.email_balance then 'MATCHED' else 'REVIEW' end,'snapshot_balance',case when w.uid_state='VALID' and w.email_state='VALID' and w.uid_balance=w.email_balance then w.uid_balance else null end,'transactions_enabled',false)
 into result
 from academic_recovery_private.identity_map i
 join neon_auth."user" u on u.id::text=i.neon_uid
 left join academic_recovery_private.wallet_snapshot w on w.source_uid=i.source_uid
 where i.neon_uid=actor and u."emailVerified" is true and not coalesce(u.banned,false);
 if result is null then raise exception 'ACCOUNT_NOT_VERIFIED' using errcode='42501';end if;
 return result;
end $function$

```

This replacement preserves existing ownership and EXECUTE privileges. It was applied in a transaction with a simulated mapped-admin read, unknown-user rejection and grant checks. The public site was then reloaded using a genuine OTP-created admin session: dashboard opened, both master packs loaded, and five representative PDF downloads completed. All files opened and rendered; single covers measured 230 × 155 mm and four-cover sheets 475 × 320 mm. The 52 master images and 52 thumbnails were decoded from the supplied archives, but visual output of every filled template and actual print on a physical printer have not yet been certified.

## Rollback (only if needed; retest actual OTP session after rollback)

```sql
CREATE OR REPLACE FUNCTION nota_recovery.academic_account_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb;
begin
 select jsonb_build_object('account_role',i.source_role,'captured_at',w.captured_at,'wallet_status',case when w.source_uid is null then 'REVIEW' when w.uid_state='VALID' and w.email_state='VALID' and w.uid_balance=w.email_balance then 'MATCHED' else 'REVIEW' end,'snapshot_balance',case when w.uid_state='VALID' and w.email_state='VALID' and w.uid_balance=w.email_balance then w.uid_balance else null end,'transactions_enabled',false)
 into result
 from academic_recovery_private.identity_map i
 join neon_auth."user" u on u.id::text=i.neon_uid
 left join academic_recovery_private.wallet_snapshot w on w.source_uid=i.source_uid
 where i.neon_uid=auth.user_id() and u."emailVerified" is true and not coalesce(u.banned,false);
 if result is null then raise exception 'ACCOUNT_NOT_VERIFIED' using errcode='42501';end if;
 return result;
end $function$

```
