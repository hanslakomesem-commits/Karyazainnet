-- STAGED REVIEW ONLY: do not apply to production until browser integration passes.
-- Targets core account/payment rows; remaining legacy traffic/device analytics need a separate review.
-- This file is not an auto-applied migration. Test on staging with a database backup and signed-in roles.
BEGIN;

CREATE OR REPLACE FUNCTION public.academic_core_read_allowed(p_path text,p_payload jsonb)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO pg_catalog AS $fn$
 WITH ctx AS (SELECT auth.uid()::text actor,public.academic_is_admin() admin,p_path path,p_payload payload)
 SELECT coalesce(admin OR (case lower(split_part(path,'/',1)) when 'users' then actor is not null and (path='users/'||actor or path like 'users/'||actor||'/%') when 'transactions' then actor is not null and payload->>'userId'=actor when 'wallets_by_email' then actor is not null and payload->>'userId'=actor when 'auth_accounts' then false when 'settings' then path in ('settings/prices','settings/qris_config','settings/roles_config') else true end),false) FROM ctx;
$fn$;
CREATE OR REPLACE FUNCTION public.academic_core_write_allowed(p_path text,p_payload jsonb,p_op text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path TO pg_catalog AS $fn$
 WITH ctx AS (SELECT auth.uid()::text actor,public.academic_is_admin() admin,p_path path,p_payload payload,p_op op),
 prep AS (SELECT *,coalesce(payload->>'status'='pending' and payload->>'id'=regexp_replace(path,'^.*/','') and payload->>'paymentType' in ('qris_manual','bank_transfer','bayar_di_tempat') and case when jsonb_typeof(payload->'amountPaid')='number' then (payload->>'amountPaid')::numeric>0 else false end,false) pending FROM ctx)
 SELECT coalesce(admin OR (case lower(split_part(path,'/',1)) when 'users' then actor is not null and ((path='users/'||actor and payload->>'uid'=actor and op in ('insert','update')) or (path like 'users/'||actor||'/documents/%' and op in ('insert','update','delete')) or (path like 'users/'||actor||'/favorites/%' and op in ('insert','update','delete')) or (path like 'users/'||actor||'/purchases/%' and op='insert' and pending and payload->>'userId'=actor)) when 'transactions' then op='insert' and pending and coalesce(actor,'guest')=payload->>'userId' when 'wallets_by_email' then false when 'auth_accounts' then false when 'settings' then false else true end),false) FROM prep;
$fn$;

DROP POLICY IF EXISTS academic_core_read_guard ON public.academic_documents;
CREATE POLICY academic_core_read_guard ON public.academic_documents AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (public.academic_core_read_allowed(path,payload));
DROP POLICY IF EXISTS academic_core_insert_guard ON public.academic_documents;
CREATE POLICY academic_core_insert_guard ON public.academic_documents AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (public.academic_core_write_allowed(path,payload,'insert'));
DROP POLICY IF EXISTS academic_core_update_guard ON public.academic_documents;
CREATE POLICY academic_core_update_guard ON public.academic_documents AS RESTRICTIVE FOR UPDATE TO anon, authenticated USING (public.academic_core_write_allowed(path,payload,'update')) WITH CHECK (public.academic_core_write_allowed(path,payload,'update'));
DROP POLICY IF EXISTS academic_core_delete_guard ON public.academic_documents;
CREATE POLICY academic_core_delete_guard ON public.academic_documents AS RESTRICTIVE FOR DELETE TO anon, authenticated USING (public.academic_core_write_allowed(path,payload,'delete'));

-- Protect existing profile fields without blocking profile updates that preserve them.
CREATE OR REPLACE FUNCTION public.academic_core_profile_guard() RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path TO pg_catalog AS $fn$
DECLARE core_roots text[]:=ARRAY['users','transactions','wallets_by_email','auth_accounts','settings'];
BEGIN
 IF current_user IN ('anon','authenticated') AND NOT public.academic_is_admin() THEN
  IF lower(split_part(NEW.path,'/',1))=ANY(core_roots) OR lower(split_part(NEW.parent_path,'/',1))=ANY(core_roots) THEN
   IF NEW.path<>btrim(NEW.path) OR NEW.path !~ '^[^/]+(/[^/]+)+$' OR NEW.parent_path IS DISTINCT FROM regexp_replace(NEW.path,'/[^/]+$','') THEN RAISE EXCEPTION 'Path dokumen tidak valid'; END IF;
  END IF;
  IF NEW.path ~ '^users/[^/]+$' THEN
   IF TG_OP='INSERT' THEN
    IF NEW.payload ? 'role' OR NEW.payload ? 'walletBalance' THEN RAISE EXCEPTION 'Field profil dilindungi'; END IF;
   ELSIF NEW.payload->'role' IS DISTINCT FROM OLD.payload->'role' OR NEW.payload->'walletBalance' IS DISTINCT FROM OLD.payload->'walletBalance' THEN RAISE EXCEPTION 'Field profil dilindungi';
   END IF;
  END IF;
 END IF;
 RETURN NEW;
END;
$fn$;
DROP TRIGGER IF EXISTS academic_core_profile_guard ON public.academic_documents;
CREATE TRIGGER academic_core_profile_guard BEFORE INSERT OR UPDATE ON public.academic_documents FOR EACH ROW EXECUTE FUNCTION public.academic_core_profile_guard();

-- The generic writer must obey caller RLS. Financial mutations retain their own atomic RPCs.
ALTER FUNCTION public.academic_write_document(text,jsonb,boolean,boolean) SECURITY INVOKER;

CREATE OR REPLACE FUNCTION public.academic_wallet_purchase(p_id text, p_kind text, p_item text, p_quantity integer, p_expected_total numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare root text:='users/'||auth.uid()::text; q jsonb; w jsonb; prices jsonb; config jsonb; price numeric; total numeric; bal numeric; p jsonb; item record;
begin
 if auth.uid() is null then raise exception 'Silakan masuk'; end if;
 if p_quantity is null or p_quantity<1 or p_quantity>100 or p_kind is null or p_kind not in ('tool','category') or nullif(btrim(p_item),'') is null or nullif(btrim(p_id),'') is null or length(p_id)>160 or position('/' in p_id)>0 or p_expected_total is null or p_expected_total<0 or p_expected_total::text in ('NaN','Infinity','-Infinity') then raise exception 'Pilihan paket tidak valid'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select payload into p from academic_documents where path='transactions/'||p_id;
 if p is not null then
   if p->>'userId' is distinct from auth.uid()::text or p->>'status' is distinct from 'completed' or p->>'paymentType' is distinct from 'wallet_balance' or p->>'itemType' is distinct from p_kind or p->>'itemId' is distinct from (p_kind||':'||p_item) or p->>'quotaGranted' is distinct from p_quantity::text or (p->>'amountPaid')::numeric is distinct from p_expected_total then raise exception 'ID transaksi digunakan untuk pesanan lain'; end if;
   return p;
 end if;
 select payload into prices from academic_documents where path='settings/prices';
 select payload into config from academic_documents where path='settings/roles_config';
 if p_kind='tool' then
   select * into item from academic_catalog where tool_id=p_item and public_access;
   if not found then raise exception 'Modul tidak tersedia untuk publik'; end if;
   price:=coalesce((prices->'itemPrices'->>p_item)::numeric,item.price);
 else
   select * into item from academic_catalog where category_id::text=p_item and public_access limit 1;
   if not found then raise exception 'Kategori tidak tersedia'; end if;
   price:=coalesce((prices->'categoryPrices'->>p_item)::numeric,item.category_price);
 end if;
 if auth.jwt()->'app_metadata'->>'academic_role'='reseller' then
   price:=round(price*(100-greatest(0,least(100,coalesce((config->>'resellerDiscountPercentage')::numeric,50))))/100);
 end if;
 if price is null or price<0 or price::text in ('NaN','Infinity','-Infinity') then raise exception 'Harga modul tidak valid'; end if;
 total:=price*p_quantity;
 if total is distinct from p_expected_total then raise exception 'Harga berubah. Muat ulang sebelum membayar.'; end if;
 select payload into w from academic_documents where path=root||'/data/wallet';
 bal:=coalesce((w->>'balance')::numeric,0);
 if bal<total then raise exception 'Saldo tidak mencukupi'; end if;
 perform academic_put(root||'/data/wallet',jsonb_build_object('balance',bal-total));
 p:=jsonb_build_object('id',p_id,'userId',auth.uid(),'userEmail',auth.jwt()->>'email','itemType',p_kind,
   'itemId',p_kind||':'||p_item,'itemTitle',item.title,'amountPaid',total,'quotaGranted',p_quantity,'status','completed',
   'method','wallet_balance','paymentType','wallet_balance','purchasedAt',floor(extract(epoch from now())*1000));
 return academic_credit(p);
end $function$;

CREATE OR REPLACE FUNCTION public.academic_link7_finish(p_id uuid, p_session jsonb, p_details text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare uid uuid:=auth.uid(); root text; h public.academic_link7_holds%rowtype; sid text; q jsonb; t jsonb; w jsonb; purchase jsonb; title text; ms bigint;
begin
 if uid is null then raise exception 'Silakan masuk'; end if;
 sid:=p_session->>'id';
 if p_session->>'userId' is distinct from uid::text or p_session->>'toolId' is distinct from 'art-7' or coalesce(sid,'')='' or length(sid)>160 then raise exception 'Invalid session'; end if;
 root:='users/'||uid::text;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 select * into h from public.academic_link7_holds where id=p_id and user_id=uid;
 if not found then raise exception 'Transaksi tidak ditemukan'; end if;
 if h.status='completed' and h.session_id is distinct from sid then raise exception 'Transaksi sudah digunakan'; end if;
 if h.status<>'completed' then
  if sid is distinct from ('sess-art-7-'||p_id::text) then raise exception 'Identitas sesi reservasi tidak sesuai'; end if;
  if h.status<>'pending' or h.expires_at<=now() then raise exception 'Transaksi kedaluwarsa atau dibatalkan. Saldo dikembalikan.'; end if;
  if exists(select 1 from public.academic_completions where user_id=uid and session_id=sid) then raise exception 'Sesi sudah digunakan'; end if;
  select c.title into title from public.academic_catalog c where c.tool_id='art-7';
  ms:=floor(extract(epoch from now())*1000);
  purchase:=jsonb_build_object('id','L7-'||h.id::text,'userId',uid,'userEmail',auth.jwt()->>'email','itemType','tool','itemId','tool:art-7','itemTitle',coalesce(title,'Generator Artikel Link 7'),'amountPaid',h.amount,'quotaGranted',1,'status','completed','method','wallet_balance','paymentType','wallet_balance','purchasedAt',ms);
  perform public.academic_credit(purchase);
  select payload into q from public.academic_documents where path=root||'/data/quotas';
  perform public.academic_put(root||'/data/quotas',jsonb_set(q,array['art-7'],to_jsonb(greatest(0,coalesce((q->>'art-7')::integer,0)-1))));
  insert into public.academic_completions(user_id,session_id,tool_id) values(uid,sid,'art-7');
  perform public.academic_put(root||'/sessions/art-7',p_session||jsonb_build_object('status','completed','completedAt',ms,'notes',left(coalesce(p_details,''),1000)));
  perform public.academic_put(root||'/documents/'||sid,jsonb_build_object('id',sid,'userId',uid,'toolId','art-7','toolTitle',coalesce(title,'Generator Artikel Link 7'),'title',coalesce(title,'Generator Artikel Link 7')||' — Hasil Pembuatan','content',left(coalesce(p_details,''),1000),'notes','Unduhan dikonfirmasi pengguna.','createdAt',ms,'updatedAt',ms));
  update public.academic_link7_holds set status='completed',closed_at=now(),session_id=sid where id=h.id;
 end if;
 select payload into q from public.academic_documents where path=root||'/data/quotas';
 select payload into t from public.academic_documents where path=root||'/data/reseller_trials';
 select payload into w from public.academic_documents where path=root||'/data/wallet';
 select payload into purchase from public.academic_documents where path='transactions/L7-'||h.id::text;
 return jsonb_build_object('status','completed','quotas',coalesce(q,'{}'),'trials',coalesce(t,'{}'),'balance',coalesce((w->>'balance')::numeric,0),'purchase',purchase);
end $function$;

CREATE OR REPLACE FUNCTION public.academic_complete_session(p_session jsonb, p_details text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  root text := 'users/' || auth.uid()::text;
  tool text := p_session->>'toolId';
  sid text := p_session->>'id';
  quotas jsonb; trials jsonb; remaining integer; used integer;
  session jsonb; archive jsonb;
begin
  if uid is null then raise exception 'Silakan masuk untuk menyimpan hasil'; end if;
  if coalesce(sid,'')='' or coalesce(tool,'')='' or p_session->>'userId' is distinct from uid::text then raise exception 'Invalid session'; end if;
  if tool='art-7' and sid ~* '^sess-art-7-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select payload into quotas from academic_documents where path=root||'/data/quotas';
  select payload into trials from academic_documents where path=root||'/data/reseller_trials';
  quotas := coalesce(quotas,'{}'); trials := coalesce(trials,'{}');
  if exists(select 1 from academic_completions where user_id=uid and session_id=sid) then
    return jsonb_build_object('quotas',quotas,'trials',trials,'duplicate',true);
  end if;
  remaining := coalesce((quotas->>tool)::integer,0);
  used := coalesce((trials->>tool)::integer,0);
  if public.academic_is_admin() then null;
  elsif auth.jwt()->'app_metadata'->>'academic_role'='reseller' and used<3 then
    trials := jsonb_set(trials,array[tool],to_jsonb(used+1));
  elsif remaining>0 then quotas := jsonb_set(quotas,array[tool],to_jsonb(remaining-1));
  else raise exception 'Kuota tidak tersedia. Hasil belum dapat dicatat ke akun; hubungi admin.';
  end if;
  insert into academic_completions(user_id,session_id,tool_id) values(uid,sid,tool);
  session := p_session || jsonb_build_object('status','completed','completedAt',floor(extract(epoch from now())*1000),'notes',p_details);
  archive := jsonb_build_object('id',sid,'userId',uid,'toolId',tool,'toolTitle',p_session->>'toolTitle',
    'title',coalesce(p_session->>'toolTitle',tool)||' — Hasil Pembuatan','content',p_details,
    'notes','Catatan penyelesaian; file hasil diunduh pada perangkat pengguna.',
    'createdAt',floor(extract(epoch from now())*1000),'updatedAt',floor(extract(epoch from now())*1000));
  insert into academic_documents(path,parent_path,payload) values
    (root||'/data/quotas',root||'/data',quotas),
    (root||'/data/reseller_trials',root||'/data',trials),
    (root||'/sessions/'||tool,root||'/sessions',session),
    (root||'/documents/'||sid,root||'/documents',archive)
  on conflict(path) do update set payload=excluded.payload,updated_at=now();
  update academic_documents set payload=payload||jsonb_build_object('status','used','completedAt',floor(extract(epoch from now())*1000)),updated_at=now()
    where path=root||'/data/free_trial' and payload->>'toolId'=tool;
  return jsonb_build_object('quotas',quotas,'trials',trials,'duplicate',false);
end $function$
 then raise exception 'Gunakan penyelesaian reservasi Link 7'; end if;
  -- Serialize account usage; duplicate callbacks/retries never debit twice.
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  select payload into quotas from academic_documents where path=root||'/data/quotas';
  select payload into trials from academic_documents where path=root||'/data/reseller_trials';
  quotas := coalesce(quotas,'{}'); trials := coalesce(trials,'{}');
  if exists(select 1 from academic_completions where user_id=uid and session_id=sid) then
    return jsonb_build_object('quotas',quotas,'trials',trials,'duplicate',true);
  end if;
  remaining := coalesce((quotas->>tool)::integer,0);
  used := coalesce((trials->>tool)::integer,0);
  if public.academic_is_admin() then null;
  elsif auth.jwt()->'app_metadata'->>'academic_role'='reseller' and used<3 then
    trials := jsonb_set(trials,array[tool],to_jsonb(used+1));
  elsif remaining>0 then quotas := jsonb_set(quotas,array[tool],to_jsonb(remaining-1));
  else raise exception 'Kuota tidak tersedia. Hasil belum dapat dicatat ke akun; hubungi admin.';
  end if;
  insert into academic_completions(user_id,session_id,tool_id) values(uid,sid,tool);
  session := p_session || jsonb_build_object('status','completed','completedAt',floor(extract(epoch from now())*1000),'notes',p_details);
  archive := jsonb_build_object('id',sid,'userId',uid,'toolId',tool,'toolTitle',p_session->>'toolTitle',
    'title',coalesce(p_session->>'toolTitle',tool)||' — Hasil Pembuatan','content',p_details,
    'notes','Catatan penyelesaian; file hasil diunduh pada perangkat pengguna.',
    'createdAt',floor(extract(epoch from now())*1000),'updatedAt',floor(extract(epoch from now())*1000));
  insert into academic_documents(path,parent_path,payload) values
    (root||'/data/quotas',root||'/data',quotas),
    (root||'/data/reseller_trials',root||'/data',trials),
    (root||'/sessions/'||tool,root||'/sessions',session),
    (root||'/documents/'||sid,root||'/documents',archive)
  on conflict(path) do update set payload=excluded.payload,updated_at=now();
  update academic_documents set payload=payload||jsonb_build_object('status','used','completedAt',floor(extract(epoch from now())*1000)),updated_at=now()
    where path=root||'/data/free_trial' and payload->>'toolId'=tool;
  return jsonb_build_object('quotas',quotas,'trials',trials,'duplicate',false);
end $function$;

COMMIT;
