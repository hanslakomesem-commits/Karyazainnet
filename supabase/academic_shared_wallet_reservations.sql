
-- General wallet reservations, matching Link 7's 2-hour expiry.
create table public.academic_tool_holds(
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 tool_id text not null references public.academic_catalog(tool_id), amount numeric not null check(amount>=0),
 status text not null default 'pending' check(status in ('pending','completed','refunded')),
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '2 hours',
 closed_at timestamptz, session_id text
);
alter table public.academic_tool_holds enable row level security;
revoke all on public.academic_tool_holds from public,anon,authenticated;
create unique index academic_tool_hold_pending on public.academic_tool_holds(user_id,tool_id) where status='pending';
create index academic_tool_hold_expiry on public.academic_tool_holds(expires_at) where status='pending';
insert into public.academic_catalog(tool_id,category_id,title,price,category_price,public_access)
select 'plag-2',5,'Revisi Similarity & Parafrase DOCX (Link 2)',20000,category_price,true from public.academic_catalog where tool_id='plag-1' on conflict(tool_id) do nothing;
create function public.academic_tool_refund_internal(p_id uuid,p_uid uuid,p_expired boolean) returns boolean language plpgsql set search_path='' as $$
declare h public.academic_tool_holds%rowtype; w jsonb; root text;
begin
 if p_uid is null then return false;end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_uid::text,0));
 update public.academic_tool_holds set status='refunded',closed_at=now() where id=p_id and user_id=p_uid and status='pending' and (not p_expired or expires_at<=now()) returning * into h;
 if not found then return false;end if;
 root:='users/'||p_uid::text;
 select payload into w from public.academic_documents where path=root||'/data/wallet';
 perform public.academic_put(root||'/data/wallet',coalesce(w,'{}')||jsonb_build_object('balance',coalesce((w->>'balance')::numeric,0)+h.amount));
 return true;
end $$;
create function public.academic_tool_hold(p_tool text,p_expected_total numeric) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); root text; h public.academic_tool_holds%rowtype; w jsonb; q jsonb; t jsonb; prices jsonb; cfg jsonb; price numeric; bal numeric; reseller boolean;
begin
 if uid is null then raise exception 'Silakan masuk';end if;
 if p_tool not in ('num-2','num-3','foto-1','label-103','gabung-1','split-3','plag-2') then raise exception 'Modul tidak mendukung penahanan saldo';end if;
 if public.academic_is_admin() then raise exception 'Admin tidak perlu membayar';end if;
 root:='users/'||uid::text;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 select * into h from public.academic_tool_holds where user_id=uid and tool_id=p_tool and status='pending';
 if found then
  if h.expires_at<=now() then perform public.academic_tool_refund_internal(h.id,uid,true);
  else
   select payload into w from public.academic_documents where path=root||'/data/wallet';
   return jsonb_build_object('id',h.id,'toolId',p_tool,'amount',h.amount,'expiresAt',h.expires_at,'balance',coalesce((w->>'balance')::numeric,0),'existing',true);
  end if;
 end if;
 select payload into q from public.academic_documents where path=root||'/data/quotas';
 select payload into t from public.academic_documents where path=root||'/data/reseller_trials';
 reseller:=coalesce(auth.jwt()->'app_metadata'->>'academic_role'='reseller',false);
 if coalesce((q->>p_tool)::int,0)>0 or (reseller and coalesce((t->>p_tool)::int,0)<3) then raise exception 'Kuota masih tersedia. Gunakan kuota terlebih dahulu.';end if;
 select payload into prices from public.academic_documents where path='settings/prices';
 select payload into cfg from public.academic_documents where path='settings/roles_config';
 select coalesce((prices->'itemPrices'->>p_tool)::numeric,c.price) into price from public.academic_catalog c where c.tool_id=p_tool and c.public_access;
 if price is null or price<0 then raise exception 'Modul tidak tersedia';end if;
 if reseller then price:=round(price*(100-greatest(0,least(100,coalesce((cfg->>'resellerDiscountPercentage')::numeric,50))))/100);end if;
 if p_expected_total is distinct from price then raise exception 'Harga berubah. Muat ulang sebelum membayar.';end if;
 select payload into w from public.academic_documents where path=root||'/data/wallet';
 bal:=coalesce((w->>'balance')::numeric,0);
 if bal<price then raise exception 'Saldo tidak mencukupi';end if;
 insert into public.academic_tool_holds(user_id,tool_id,amount) values(uid,p_tool,price) returning * into h;
 perform public.academic_put(root||'/data/wallet',coalesce(w,'{}')||jsonb_build_object('balance',bal-price));
 return jsonb_build_object('id',h.id,'toolId',p_tool,'amount',price,'expiresAt',h.expires_at,'balance',bal-price,'existing',false);
end $$;
create function public.academic_tool_current() returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); result jsonb;
begin
 if uid is null then raise exception 'Silakan masuk';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'toolId',tool_id,'amount',amount,'expiresAt',expires_at) order by created_at),'[]') into result from public.academic_tool_holds where user_id=uid and status='pending' and expires_at>now();
 return result;
end $$;
create function public.academic_tool_cancel(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); h public.academic_tool_holds%rowtype; w jsonb;
begin
 if uid is null then raise exception 'Silakan masuk';end if;
 perform public.academic_tool_refund_internal(p_id,uid,false);
 select * into h from public.academic_tool_holds where id=p_id and user_id=uid;
 if not found then raise exception 'Transaksi tidak ditemukan';end if;
 select payload into w from public.academic_documents where path='users/'||uid::text||'/data/wallet';
 return jsonb_build_object('status',h.status,'balance',coalesce((w->>'balance')::numeric,0));
end $$;
create function public.academic_tool_finish(p_id uuid,p_session jsonb,p_details text) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); h public.academic_tool_holds%rowtype; root text; sid text; q jsonb; t jsonb; w jsonb; purchase jsonb; title text; ms bigint;
begin
 if uid is null then raise exception 'Silakan masuk';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text,0));
 select * into h from public.academic_tool_holds where id=p_id and user_id=uid;
 if not found then raise exception 'Transaksi tidak ditemukan';end if;
 sid:='sess-tool-'||p_id::text;
 if p_session->>'id' is distinct from sid or p_session->>'userId' is distinct from uid::text or p_session->>'toolId' is distinct from h.tool_id then raise exception 'Identitas sesi tidak sesuai';end if;
 root:='users/'||uid::text;
 if h.status<>'completed' then
  if h.status<>'pending' or h.expires_at<=now() then raise exception 'Transaksi kedaluwarsa atau dibatalkan. Periksa saldo.';end if;
  if exists(select 1 from public.academic_completions where user_id=uid and session_id=sid) then raise exception 'Sesi sudah digunakan';end if;
  select c.title into title from public.academic_catalog c where c.tool_id=h.tool_id;
  ms:=floor(extract(epoch from now())*1000);
  purchase:=jsonb_build_object('id','TOOL-'||p_id::text,'userId',uid,'userEmail',auth.jwt()->>'email','itemType','tool','itemId','tool:'||h.tool_id,'itemTitle',title,'amountPaid',h.amount,'quotaGranted',1,'status','completed','method','wallet_balance','paymentType','wallet_balance','purchasedAt',ms);
  perform public.academic_credit(purchase);
  select payload into q from public.academic_documents where path=root||'/data/quotas';
  perform public.academic_put(root||'/data/quotas',jsonb_set(q,array[h.tool_id],to_jsonb(greatest(0,coalesce((q->>h.tool_id)::int,0)-1))));
  insert into public.academic_completions(user_id,session_id,tool_id) values(uid,sid,h.tool_id);
  perform public.academic_put(root||'/sessions/'||h.tool_id,p_session||jsonb_build_object('status','completed','completedAt',ms,'notes',left(coalesce(p_details,''),1000)));
  perform public.academic_put(root||'/documents/'||sid,jsonb_build_object('id',sid,'userId',uid,'toolId',h.tool_id,'toolTitle',title,'title',title||' — Hasil Pembuatan','content',left(coalesce(p_details,''),1000),'createdAt',ms,'updatedAt',ms));
  update public.academic_tool_holds set status='completed',closed_at=now(),session_id=sid where id=p_id;
  perform public.academic_notify_reseller_wallet_purchase(purchase);
 end if;
 select payload into q from public.academic_documents where path=root||'/data/quotas';
 select payload into t from public.academic_documents where path=root||'/data/reseller_trials';
 select payload into w from public.academic_documents where path=root||'/data/wallet';
 select payload into purchase from public.academic_documents where path='transactions/TOOL-'||p_id::text;
 return jsonb_build_object('status','completed','quotas',coalesce(q,'{}'),'trials',coalesce(t,'{}'),'balance',coalesce((w->>'balance')::numeric,0),'purchase',purchase);
end $$;
create function public.academic_tool_expire() returns integer language plpgsql set search_path='' as $$
declare h record;n integer:=0;
begin
 for h in select id,user_id from public.academic_tool_holds where status='pending' and expires_at<=now() order by user_id,id limit 100 loop
 if public.academic_tool_refund_internal(h.id,h.user_id,true) then n:=n+1;end if;
 end loop;return n;
end $$;
revoke all on function public.academic_tool_refund_internal(uuid,uuid,boolean),public.academic_tool_expire(),public.academic_tool_hold(text,numeric),public.academic_tool_current(),public.academic_tool_cancel(uuid),public.academic_tool_finish(uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.academic_tool_hold(text,numeric),public.academic_tool_current(),public.academic_tool_cancel(uuid),public.academic_tool_finish(uuid,jsonb,text) to authenticated;
select cron.schedule('academic-tool-expired-refunds','*/5 * * * *','select public.academic_tool_expire();');
