-- SYNTHETIC ONLY. Do not fund from snapshots or expose via Data API.
create schema if not exists academic_link_v43_lab;
revoke all on schema academic_link_v43_lab from public,anonymous,authenticated;
create table if not exists academic_link_v43_lab.wallet(uid uuid primary key, account_role text not null check(account_role in ('admin','reseller','public')), balance bigint not null check(balance between 0 and 1000000000), quota6 int not null default 0 check(quota6>=0), quota7 int not null default 0 check(quota7>=0), reconciled boolean not null default false);
create table if not exists academic_link_v43_lab.tariff(tool text primary key check(tool in ('art-6','art-7')), price bigint not null check(price between 0 and 1000000000), discount integer not null check(discount between 0 and 100));
create table if not exists academic_link_v43_lab.reservation(id uuid primary key, uid uuid not null references academic_link_v43_lab.wallet(uid), tool text not null references academic_link_v43_lab.tariff(tool), amount bigint not null check(amount>=0), state text not null check(state in ('held','completed','refunded')), expires_at timestamptz not null, delivery_receipt text unique, check(state<>'completed' or delivery_receipt is not null));
create unique index if not exists link_v43_one_pending on academic_link_v43_lab.reservation(uid,tool) where state='held';
create or replace function academic_link_v43_lab.reserve(p_uid uuid,p_id uuid,p_tool text,p_expected bigint) returns jsonb language plpgsql security invoker set search_path='' as $$
declare w academic_link_v43_lab.wallet%rowtype;r academic_link_v43_lab.reservation%rowtype;t academic_link_v43_lab.tariff%rowtype;price bigint;
begin
 if p_uid is null or p_id is null or p_tool is null or p_tool not in ('art-6','art-7') or p_expected is null or p_expected<0 then raise exception 'INVALID_INPUT';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_id::text,43));
 select * into w from academic_link_v43_lab.wallet where uid=p_uid for update;
 if not found or not w.reconciled then raise exception 'RECONCILIATION_REQUIRED';end if;
 if w.account_role='reseller' and p_tool='art-6' then raise exception 'ROLE_DENIED';end if;
 select * into r from academic_link_v43_lab.reservation where id=p_id;
 if found then
  if r.uid<>p_uid or r.tool<>p_tool or r.amount<>p_expected then raise exception 'IDEMPOTENCY_CONFLICT';end if;
  return pg_catalog.jsonb_build_object('id',r.id,'status',r.state,'amount',r.amount,'balance',w.balance);
 end if;
 if exists(select 1 from academic_link_v43_lab.reservation where uid=p_uid and tool=p_tool and state='held') then raise exception 'PENDING_EXISTS';end if;
 if (p_tool='art-6' and w.quota6>0) or (p_tool='art-7' and w.quota7>0) then raise exception 'EXISTING_QUOTA';end if;
 select * into t from academic_link_v43_lab.tariff where tool=p_tool;
 if not found then raise exception 'TARIFF_MISSING';end if;
 price:=case when w.account_role='admin' then 0 when w.account_role='reseller' then pg_catalog.round(t.price::numeric*(100-t.discount)/100)::bigint else t.price end;
 if price<>p_expected then raise exception 'PRICE_CHANGED';end if;
 if w.balance<price then raise exception 'INSUFFICIENT_BALANCE';end if;
 update academic_link_v43_lab.wallet set balance=balance-price where uid=p_uid;
 insert into academic_link_v43_lab.reservation(id,uid,tool,amount,state,expires_at) values(p_id,p_uid,p_tool,price,'held',pg_catalog.now()+interval '30 minutes');
 return pg_catalog.jsonb_build_object('id',p_id,'status','held','amount',price,'balance',w.balance-price);
end $$;
create or replace function academic_link_v43_lab.close_reservation(p_uid uuid,p_id uuid,p_target text,p_receipt text default null,p_expired_only boolean default false) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r academic_link_v43_lab.reservation%rowtype; b bigint;
begin
 if p_uid is null or p_id is null or p_target is null or p_target not in ('completed','refunded') or p_expired_only is null or (p_expired_only and p_target<>'refunded') then raise exception 'INVALID_INPUT';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_id::text,43));
 select balance into b from academic_link_v43_lab.wallet where uid=p_uid for update;
 if not found then raise exception 'NOT_FOUND';end if;
 select * into r from academic_link_v43_lab.reservation where id=p_id and uid=p_uid for update;
 if not found then raise exception 'NOT_FOUND';end if;
 if r.state=p_target then
  if p_target='completed' and r.delivery_receipt is distinct from p_receipt then raise exception 'RECEIPT_CONFLICT';end if;
  return pg_catalog.jsonb_build_object('id',r.id,'status',r.state,'balance',b);
 end if;
 if r.state<>'held' then raise exception 'ALREADY_FINAL';end if;
 if p_target='completed' then
  if r.expires_at<=pg_catalog.now() then raise exception 'EXPIRED';end if;
  if p_receipt is null or pg_catalog.length(p_receipt)<16 or pg_catalog.length(p_receipt)>200 then raise exception 'DELIVERY_PROOF_REQUIRED';end if;
  update academic_link_v43_lab.reservation set state='completed',delivery_receipt=p_receipt where id=p_id;
 else
  if p_expired_only and r.expires_at>pg_catalog.now() then raise exception 'NOT_EXPIRED';end if;
  update academic_link_v43_lab.wallet set balance=balance+r.amount where uid=p_uid returning balance into b;
  update academic_link_v43_lab.reservation set state='refunded' where id=p_id;
 end if;
 return pg_catalog.jsonb_build_object('id',p_id,'status',p_target,'balance',b);
end $$;
alter table academic_link_v43_lab.wallet enable row level security;
alter table academic_link_v43_lab.tariff enable row level security;
alter table academic_link_v43_lab.reservation enable row level security;
revoke all on all tables in schema academic_link_v43_lab from public,anonymous,authenticated;
revoke all on all functions in schema academic_link_v43_lab from public,anonymous,authenticated;
