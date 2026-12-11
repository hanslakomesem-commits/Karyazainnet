create table public.academic_reseller_purchase_notifications(
 transaction_id text primary key,
 reseller_id uuid not null,
 reseller_name text not null,
 reseller_email text,
 item_id text not null,
 item_title text not null,
 quantity integer not null check(quantity>0),
 amount numeric not null check(amount>0),
 created_at timestamptz not null default now(),
 read_at timestamptz
);
alter table public.academic_reseller_purchase_notifications enable row level security;
revoke all on public.academic_reseller_purchase_notifications from public,anon,authenticated;
grant select,update(read_at) on public.academic_reseller_purchase_notifications to authenticated;
create policy reseller_purchase_admin_read on public.academic_reseller_purchase_notifications for select to authenticated using ((select public.academic_is_admin()));
create policy reseller_purchase_admin_mark_read on public.academic_reseller_purchase_notifications for update to authenticated using ((select public.academic_is_admin())) with check ((select public.academic_is_admin()));
create index academic_reseller_purchase_notifications_latest on public.academic_reseller_purchase_notifications(created_at desc);
create index academic_reseller_purchase_notifications_unread on public.academic_reseller_purchase_notifications(created_at desc) where read_at is null;
-- Internal function; called only by successful wallet transactions.
create function public.academic_notify_reseller_wallet_purchase(p jsonb) returns void
language plpgsql set search_path='' as $$
declare u record;
begin
 if p->>'status' is distinct from 'completed' or p->>'method' is distinct from 'wallet_balance' or p->>'itemType' not in ('tool','category','all_access') or coalesce((p->>'amountPaid')::numeric,0)<=0 then return;end if;
 select id,email,raw_user_meta_data into u from auth.users where id::text=p->>'userId' and raw_app_meta_data->>'academic_role'='reseller';
 if not found then return;end if;
 insert into public.academic_reseller_purchase_notifications(transaction_id,reseller_id,reseller_name,reseller_email,item_id,item_title,quantity,amount)
 values(p->>'id',u.id,left(coalesce(nullif(u.raw_user_meta_data->>'full_name',''),nullif(u.raw_user_meta_data->>'name',''),u.email,'Reseller'),200),u.email,p->>'itemId',left(coalesce(nullif(p->>'itemTitle',''),p->>'itemId'),300),greatest(1,coalesce((p->>'quotaGranted')::int,1)),(p->>'amountPaid')::numeric)
 on conflict(transaction_id) do nothing;
end $$;
revoke all on function public.academic_notify_reseller_wallet_purchase(jsonb) from public,anon,authenticated;
alter publication supabase_realtime add table public.academic_reseller_purchase_notifications;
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
  if h.status<>'pending' or h.expires_at<=now() then raise exception 'Transaksi kedaluwarsa atau dibatalkan. Saldo dikembalikan.'; end if;
  if exists(select 1 from public.academic_completions where user_id=uid and session_id=sid) then raise exception 'Sesi sudah digunakan'; end if;
  select c.title into title from public.academic_catalog c where c.tool_id='art-7';
  ms:=floor(extract(epoch from now())*1000);
  purchase:=jsonb_build_object('id','L7-'||h.id::text,'userId',uid,'userEmail',auth.jwt()->>'email','itemType','tool','itemId','tool:art-7','itemTitle',coalesce(title,'Generator Artikel Link 7'),'amountPaid',h.amount,'quotaGranted',1,'status','completed','method','wallet_balance','paymentType','wallet_balance','purchasedAt',ms);
  perform public.academic_credit(purchase);
  perform public.academic_notify_reseller_wallet_purchase(purchase);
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
 p:=academic_credit(p);
 perform public.academic_notify_reseller_wallet_purchase(p);
 return p;
end $function$
;
