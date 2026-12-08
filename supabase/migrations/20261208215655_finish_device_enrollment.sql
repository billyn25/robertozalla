-- Once the technical shared workspace exists, only its verified identity may read/write.
-- Legacy configuration is retained, but no second independent account may share a different workspace.
create or replace function parte_private.can_sync() returns boolean language sql stable security definer set search_path='' as $$
 select exists (
 select 1 from auth.users u join parte_private.device_workspace w on w.owner_id=u.id
 where u.id=(select auth.uid()) and u.email_confirmed_at is not null and not u.is_anonymous
 )
$$;
create or replace function parte_private.device_take(p_hash text) returns table(owner_id uuid,bootstrap boolean,email text)
 language plpgsql security definer set search_path='' as $$
declare v_inv parte_private.device_invites%rowtype; v_space parte_private.device_workspace%rowtype;
begin
 if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then return; end if;
 select * into v_space from parte_private.device_workspace where singleton=true for update;
 select * into v_inv from parte_private.device_invites i where i.token_hash=p_hash and not i.bootstrap and i.used_at is null and i.expires_at>now() for update;
 if not found or v_space.owner_id is null or v_space.owner_id is distinct from v_inv.owner_id then return; end if;
 if not exists(select 1 from auth.users u where u.id=v_inv.owner_id and u.email_confirmed_at is not null and not u.is_anonymous) then return; end if;
 update parte_private.device_invites set used_at=now() where token_hash=p_hash;
 return query select v_inv.owner_id,false,(select u.email::text from auth.users u where u.id=v_inv.owner_id);
end $$;
revoke all on function public.parte_device_finish(text,uuid) from public,anon,authenticated,service_role;
revoke all on function parte_private.device_finish(text,uuid) from public,anon,authenticated,service_role;

