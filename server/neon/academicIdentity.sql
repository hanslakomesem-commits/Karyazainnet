-- Apply only to the Neon test branch after review; no wallet or account writes.
begin;
create or replace function nota_recovery.academic_recovery_identity()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
  select jsonb_build_object('source_uid', i.source_uid,
    'account_role', i.source_role, 'access', 'recovery_read_only',
    'transactions_enabled', false)
  into result
  from academic_recovery_private.identity_map i
  join neon_auth."user" u on u.id::text=i.neon_uid
  where i.neon_uid=auth.user_id()
    and u."emailVerified" is true and not coalesce(u.banned,false);
  if result is null then
    raise exception 'ACCOUNT_NOT_VERIFIED' using errcode='42501';
  end if;
  return result;
end $$;
revoke all on function nota_recovery.academic_recovery_identity() from public, anonymous, authenticated;
grant execute on function nota_recovery.academic_recovery_identity() to authenticated;
commit;
