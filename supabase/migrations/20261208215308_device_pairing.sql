-- Private one-workspace, one-use device invitation facility. No data API access to these tables.
create table parte_private.device_workspace (
 singleton boolean primary key default true check(singleton),
 owner_id uuid unique references auth.users(id) on delete restrict,
 initializing_hash text check(initializing_hash ~ '^[0-9a-f]{64}$'),
 initialized_at timestamptz
);
insert into parte_private.device_workspace(singleton) values(true);
create table parte_private.device_invites (
 token_hash text primary key check(token_hash ~ '^[0-9a-f]{64}$'),
 owner_id uuid references auth.users(id) on delete cascade,
 bootstrap boolean not null default false check(bootstrap=(owner_id is null)),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 used_at timestamptz
);
create index device_invites_owner_created_idx on parte_private.device_invites(owner_id,created_at);
alter table parte_private.device_workspace enable row level security;
alter table parte_private.device_invites enable row level security;
revoke all on parte_private.device_workspace,parte_private.device_invites from public,anon,authenticated;
create policy deny_device_workspace_client on parte_private.device_workspace for all to anon,authenticated using(false) with check(false);
create policy deny_device_invites_client on parte_private.device_invites for all to anon,authenticated using(false) with check(false);

create or replace function parte_private.can_sync() returns boolean language sql stable security definer set search_path='' as $$
 select exists (
 select 1 from auth.users u
 where u.id=(select auth.uid()) and u.email_confirmed_at is not null and not u.is_anonymous
 and (exists(select 1 from parte_private.allowed_accounts a where a.email=lower(u.email))
      or exists(select 1 from parte_private.device_workspace w where w.owner_id=u.id))
 )
$$;

-- Only the already-linked shared workspace may issue a ten-minute one-time invite.
create function parte_private.device_issue(p_hash text) returns boolean language plpgsql security definer set search_path='' as $$
declare v_owner uuid:=auth.uid();
begin
 if v_owner is null or not parte_private.can_sync() or p_hash is null or p_hash !~ '^[0-9a-f]{64}$'
 or not exists(select 1 from parte_private.device_workspace where owner_id=v_owner) then
  raise exception using errcode='42501',message='PARTE_PAIR_DENIED';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_owner::text,1));
 if (select count(*) from parte_private.device_invites where owner_id=v_owner and created_at>now()-interval '1 hour')>=10 then
  raise exception using errcode='22023',message='PARTE_PAIR_LIMIT';
 end if;
 insert into parte_private.device_invites(token_hash,owner_id,expires_at) values(p_hash,v_owner,now()+interval '10 minutes');
 return true;
end $$;
revoke all on function parte_private.device_issue(text) from public,anon,authenticated;
grant execute on function parte_private.device_issue(text) to authenticated;
create function public.parte_device_issue(p_hash text) returns boolean language sql set search_path='' as $$
 select parte_private.device_issue($1)
$$;
revoke all on function public.parte_device_issue(text) from public,anon,authenticated;
grant execute on function public.parte_device_issue(text) to authenticated;

-- Service-only calls made from the Edge Function, never exposed to browser roles.
create function parte_private.device_take(p_hash text) returns table(owner_id uuid,bootstrap boolean,email text)
 language plpgsql security definer set search_path='' as $$
declare v_inv parte_private.device_invites%rowtype; v_space parte_private.device_workspace%rowtype;
begin
 if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return; end if;
 select * into v_space from parte_private.device_workspace where singleton=true for update;
 select * into v_inv from parte_private.device_invites i where i.token_hash=p_hash and i.used_at is null and i.expires_at>now() for update;
 if not found then return; end if;
 if v_inv.bootstrap then
   if v_space.owner_id is not null or v_space.initializing_hash is not null then return; end if;
   update parte_private.device_workspace set initializing_hash=p_hash where singleton=true;
 else
   if v_space.owner_id is null or v_space.owner_id is distinct from v_inv.owner_id then return; end if;
   if not exists(select 1 from auth.users u where u.id=v_inv.owner_id and u.email_confirmed_at is not null and not u.is_anonymous) then return; end if;
 end if;
 update parte_private.device_invites set used_at=now() where token_hash=p_hash;
 return query select v_inv.owner_id,v_inv.bootstrap,(select u.email::text from auth.users u where u.id=v_inv.owner_id);
end $$;
revoke all on function parte_private.device_take(text) from public,anon,authenticated;
grant execute on function parte_private.device_take(text) to service_role;
create function public.parte_device_take(p_hash text) returns table(owner_id uuid,bootstrap boolean,email text)
 language sql set search_path='' as $$ select * from parte_private.device_take($1) $$;
revoke all on function public.parte_device_take(text) from public,anon,authenticated;
grant execute on function public.parte_device_take(text) to service_role;
create function parte_private.device_finish(p_hash text,p_owner uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if p_hash is null or p_owner is null or not exists(
  select 1 from parte_private.device_invites i where i.token_hash=p_hash and i.bootstrap and i.used_at is not null
 ) or not exists(
  select 1 from auth.users u where u.id=p_owner and u.email_confirmed_at is not null and not u.is_anonymous
  and u.email ~ '^parte-workspace-[0-9a-f]{32}@example\.invalid$'
 ) then return false; end if;
 update parte_private.device_workspace set owner_id=p_owner,initializing_hash=null,initialized_at=now()
 where singleton=true and owner_id is null and initializing_hash=p_hash;
 return found;
end $$;
revoke all on function parte_private.device_finish(text,uuid) from public,anon,authenticated;
grant execute on function parte_private.device_finish(text,uuid) to service_role;
create function public.parte_device_finish(p_hash text,p_owner uuid) returns boolean language sql set search_path='' as $$ select parte_private.device_finish($1,$2) $$;
revoke all on function public.parte_device_finish(text,uuid) from public,anon,authenticated;
grant execute on function public.parte_device_finish(text,uuid) to service_role;
grant usage on schema parte_private to service_role;

