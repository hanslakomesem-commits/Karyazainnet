-- Restrict direct Link 6 access for reseller accounts, using authoritative Auth metadata.
-- Existing quota balances and refund endpoints are deliberately left intact.
CREATE OR REPLACE FUNCTION public.academic_claim_reward(p_tool text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare root text:='users/'||auth.uid()::text; q jsonb; l jsonb;
begin
 if (p_tool='art-6') and (auth.jwt()->'app_metadata'->>'academic_role'='reseller' or exists(select 1 from auth.users u where u.id=auth.uid() and u.raw_app_meta_data->>'academic_role'='reseller')) then raise exception 'Link 6 terkunci untuk reseller. Gunakan Menu 1 Link 7.' using errcode='42501'; end if;
 if auth.uid() is null then raise exception 'Silakan masuk'; end if;
 if not exists(select 1 from academic_catalog where tool_id=p_tool and public_access) then raise exception 'Modul tidak tersedia'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select payload into l from academic_documents where path=root||'/data/loyalty';
 if coalesce((l->>'freeRewardsAvailable')::integer,0)<1 then raise exception 'Reward tidak tersedia'; end if;
 l:=l||jsonb_build_object('freeRewardsAvailable',(l->>'freeRewardsAvailable')::integer-1,'totalFreeClaimed',coalesce((l->>'totalFreeClaimed')::integer,0)+1);
 select payload into q from academic_documents where path=root||'/data/quotas'; q:=coalesce(q,'{}');
 q:=jsonb_set(q,array[p_tool],to_jsonb(coalesce((q->>p_tool)::integer,0)+1));
 perform academic_put(root||'/data/quotas',q); perform academic_put(root||'/data/loyalty',l);
 return jsonb_build_object('quotas',q,'loyalty',l);
end $function$
;
CREATE OR REPLACE FUNCTION public.academic_claim_trial(p_tool text, p_device text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare root text:='users/'||auth.uid()::text; q jsonb; r jsonb;
begin
 if (p_tool='art-6') and (auth.jwt()->'app_metadata'->>'academic_role'='reseller' or exists(select 1 from auth.users u where u.id=auth.uid() and u.raw_app_meta_data->>'academic_role'='reseller')) then raise exception 'Link 6 terkunci untuk reseller. Gunakan Menu 1 Link 7.' using errcode='42501'; end if;
 if auth.uid() is null then raise exception 'Masuk akun untuk klaim percobaan'; end if;
 if coalesce(length(p_device),0)<8 then raise exception 'Identitas perangkat tidak valid'; end if;
 if not exists(select 1 from academic_catalog where tool_id=p_tool and public_access) then raise exception 'Modul tidak tersedia'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 insert into academic_trial_claims(user_id,device_key,tool_id) values(auth.uid(),p_device,p_tool);
 select payload into q from academic_documents where path=root||'/data/quotas'; q:=coalesce(q,'{}');
 q:=jsonb_set(q,array[p_tool],to_jsonb(coalesce((q->>p_tool)::integer,0)+1));
 r:=jsonb_build_object('userId',auth.uid(),'toolId',p_tool,'status','active','claimedAt',floor(extract(epoch from now())*1000));
 perform academic_put(root||'/data/quotas',q); perform academic_put(root||'/data/free_trial',r);
 return jsonb_build_object('quotas',q,'record',r);
end $function$
;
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
 if (tool='art-6') and (auth.jwt()->'app_metadata'->>'academic_role'='reseller' or exists(select 1 from auth.users u where u.id=auth.uid() and u.raw_app_meta_data->>'academic_role'='reseller')) then raise exception 'Link 6 terkunci untuk reseller. Gunakan Menu 1 Link 7.' using errcode='42501'; end if;
  if uid is null then raise exception 'Silakan masuk untuk menyimpan hasil'; end if;
  if coalesce(sid,'')='' or coalesce(tool,'')='' or p_session->>'userId' is distinct from uid::text then raise exception 'Invalid session'; end if;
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
  elsif tool <> 'art-6' and auth.jwt()->'app_metadata'->>'academic_role'='reseller' and used<3 then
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
;
CREATE OR REPLACE FUNCTION public.academic_link6_finish(p_id uuid, p_session jsonb, p_details text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare uid uuid:=auth.uid(); root text; h public.academic_link6_holds%rowtype; sid text; q jsonb; t jsonb; w jsonb; purchase jsonb; title text; ms bigint;
begin
 if (true) and (auth.jwt()->'app_metadata'->>'academic_role'='reseller' or exists(select 1 from auth.users u where u.id=auth.uid() and u.raw_app_meta_data->>'academic_role'='reseller')) then raise exception 'Link 6 terkunci untuk reseller. Gunakan Menu 1 Link 7.' using errcode='42501'; end if;
 if uid is null then raise exception 'Silakan masuk'; end if;
 sid:=p_session->>'id';
 if p_session->>'userId' is distinct from uid::text or p_session->>'toolId' is distinct from 'art-6' or sid is distinct from ('sess-art-6-'||p_id::text) or length(sid)>160 then raise exception 'Invalid session'; end if;
 root:='users/'||uid::text;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 select * into h from public.academic_link6_holds where id=p_id and user_id=uid;
 if not found then raise exception 'Transaksi tidak ditemukan'; end if;
 if h.status='completed' and h.session_id is distinct from sid then raise exception 'Transaksi sudah digunakan'; end if;
 if h.status<>'completed' then
  if h.status<>'pending' or h.expires_at<=now() then raise exception 'Transaksi kedaluwarsa atau dibatalkan. Saldo dikembalikan.'; end if;
  if exists(select 1 from public.academic_completions where user_id=uid and session_id=sid) then raise exception 'Sesi sudah digunakan'; end if;
  select c.title into title from public.academic_catalog c where c.tool_id='art-6';
  ms:=floor(extract(epoch from now())*1000);
  purchase:=jsonb_build_object('id','L6-'||h.id::text,'userId',uid,'userEmail',auth.jwt()->>'email','itemType','tool','itemId','tool:art-6','itemTitle',coalesce(title,'Generator Artikel Link 6'),'amountPaid',h.amount,'quotaGranted',1,'status','completed','method','wallet_balance','paymentType','wallet_balance','purchasedAt',ms);
  perform public.academic_credit(purchase);
  select payload into q from public.academic_documents where path=root||'/data/quotas';
  perform public.academic_put(root||'/data/quotas',jsonb_set(q,array['art-6'],to_jsonb(greatest(0,coalesce((q->>'art-6')::integer,0)-1))));
  insert into public.academic_completions(user_id,session_id,tool_id) values(uid,sid,'art-6');
  perform public.academic_put(root||'/sessions/art-6',p_session||jsonb_build_object('status','completed','completedAt',ms,'notes',left(coalesce(p_details,''),1000)));
  perform public.academic_put(root||'/documents/'||sid,jsonb_build_object('id',sid,'userId',uid,'toolId','art-6','toolTitle',coalesce(title,'Generator Artikel Link 6'),'title',coalesce(title,'Generator Artikel Link 6')||' — Hasil Pembuatan','content',left(coalesce(p_details,''),1000),'notes','Berkas siap; transaksi dicatat sebelum permintaan unduhan browser.','createdAt',ms,'updatedAt',ms));
  update public.academic_link6_holds set status='completed',closed_at=now(),session_id=sid where id=h.id;
 end if;
 select payload into q from public.academic_documents where path=root||'/data/quotas';
 select payload into t from public.academic_documents where path=root||'/data/reseller_trials';
 select payload into w from public.academic_documents where path=root||'/data/wallet';
 select payload into purchase from public.academic_documents where path='transactions/L6-'||h.id::text;
 return jsonb_build_object('status','completed','quotas',coalesce(q,'{}'),'trials',coalesce(t,'{}'),'balance',coalesce((w->>'balance')::numeric,0),'purchase',purchase);
end $function$
;
CREATE OR REPLACE FUNCTION public.academic_link6_hold(p_expected_total numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare uid uuid:=auth.uid(); root text; h public.academic_link6_holds%rowtype; w jsonb; q jsonb; prices jsonb; cfg jsonb; price numeric; bal numeric;
begin
 if (true) and (auth.jwt()->'app_metadata'->>'academic_role'='reseller' or exists(select 1 from auth.users u where u.id=auth.uid() and u.raw_app_meta_data->>'academic_role'='reseller')) then raise exception 'Link 6 terkunci untuk reseller. Gunakan Menu 1 Link 7.' using errcode='42501'; end if;
 if uid is null then raise exception 'Silakan masuk'; end if;
 if public.academic_is_admin() then raise exception 'Admin tidak perlu membayar'; end if;
 root:='users/'||uid::text;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 select * into h from public.academic_link6_holds where user_id=uid and status='pending';
 if found then
  if h.expires_at<=now() then perform public.academic_link6_release_internal(h.id,uid,true);
  else return jsonb_build_object('id',h.id,'amount',h.amount,'expiresAt',h.expires_at,'status','pending','existing',true); end if;
 end if;
 select payload into q from public.academic_documents where path=root||'/data/quotas';
 if coalesce((q->>'art-6')::integer,0)>0 then raise exception 'Kuota lama masih tersedia. Gunakan kuota tersebut terlebih dahulu.'; end if;
 select payload into prices from public.academic_documents where path='settings/prices';
 select payload into cfg from public.academic_documents where path='settings/roles_config';
 select coalesce((prices->'itemPrices'->>'art-6')::numeric,c.price) into price from public.academic_catalog c where c.tool_id='art-6' and c.public_access;
 if price is null or price<0 then raise exception 'Modul tidak tersedia'; end if;
 if auth.jwt()->'app_metadata'->>'academic_role'='reseller' then
  price:=round(price*(100-greatest(0,least(100,coalesce((cfg->>'resellerDiscountPercentage')::numeric,50))))/100);
 end if;
 if p_expected_total is distinct from price then raise exception 'Harga berubah. Muat ulang sebelum membayar.'; end if;
 select payload into w from public.academic_documents where path=root||'/data/wallet';
 bal:=coalesce((w->>'balance')::numeric,0);
 if bal<price then raise exception 'Saldo tidak mencukupi'; end if;
 insert into public.academic_link6_holds(user_id,amount) values(uid,price) returning * into h;
 perform public.academic_put(root||'/data/wallet',coalesce(w,'{}'::jsonb)||jsonb_build_object('balance',bal-price));
 return jsonb_build_object('id',h.id,'amount',h.amount,'expiresAt',h.expires_at,'status','pending','balance',bal-price);
end $function$
;
CREATE OR REPLACE FUNCTION public.academic_wallet_purchase(p_id text, p_kind text, p_item text, p_quantity integer, p_expected_total numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare root text:='users/'||auth.uid()::text; q jsonb; w jsonb; prices jsonb; config jsonb; price numeric; total numeric; bal numeric; p jsonb; item record;
begin
 if (p_kind='tool' and p_item='art-6') and (auth.jwt()->'app_metadata'->>'academic_role'='reseller' or exists(select 1 from auth.users u where u.id=auth.uid() and u.raw_app_meta_data->>'academic_role'='reseller')) then raise exception 'Link 6 terkunci untuk reseller. Gunakan Menu 1 Link 7.' using errcode='42501'; end if;
 if auth.uid() is null then raise exception 'Silakan masuk'; end if;
 if p_quantity<1 or p_quantity>100 or p_kind not in ('tool','category') then raise exception 'Pilihan paket tidak valid'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select payload into p from academic_documents where path='transactions/'||p_id;
 if p is not null then
   if p->>'userId'<>auth.uid()::text then raise exception 'ID transaksi digunakan'; end if;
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
 total:=price*p_quantity;
 if total<>p_expected_total then raise exception 'Harga berubah. Muat ulang sebelum membayar.'; end if;
 select payload into w from academic_documents where path=root||'/data/wallet';
 bal:=coalesce((w->>'balance')::numeric,0);
 if bal<total then raise exception 'Saldo tidak mencukupi'; end if;
 perform academic_put(root||'/data/wallet',jsonb_build_object('balance',bal-total));
 p:=jsonb_build_object('id',p_id,'userId',auth.uid(),'userEmail',auth.jwt()->>'email','itemType',p_kind,
   'itemId',p_kind||':'||p_item,'itemTitle',item.title,'amountPaid',total,'quotaGranted',p_quantity,'status','completed',
   'method','wallet_balance','paymentType','wallet_balance','purchasedAt',floor(extract(epoch from now())*1000));
 return academic_credit(p);
end $function$
;
