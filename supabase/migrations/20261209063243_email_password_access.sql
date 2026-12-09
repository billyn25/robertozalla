do $$ begin
 if exists (select 1 from public.parte_sync_records) or exists (select 1 from auth.sessions s join parte_private.device_workspace w on w.owner_id=s.user_id) then raise exception 'Existing workspace data or active sessions; abort switch'; end if;
 if (select count(*) from parte_private.allowed_accounts)<>1 then raise exception 'Expected exactly one authorized address'; end if;
end $$;
create or replace function parte_private.can_sync() returns boolean language sql stable security definer set search_path='' as $$
select exists (select 1 from auth.users u join parte_private.allowed_accounts a on a.email=lower(u.email)
where u.id=(select auth.uid()) and u.email_confirmed_at is not null and not u.is_anonymous)
$$;
revoke execute on function public.parte_device_issue(text) from public,authenticated,anon;
revoke execute on function parte_private.device_issue(text) from public,authenticated,anon;
revoke execute on function public.parte_device_take(text) from public,authenticated,anon,service_role;
revoke execute on function parte_private.device_take(text) from public,authenticated,anon,service_role;
