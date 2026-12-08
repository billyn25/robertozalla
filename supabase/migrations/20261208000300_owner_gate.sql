begin;
create table parte_private.allowed_accounts (
 email text primary key check (email=lower(btrim(email)) and length(email) between 3 and 320)
);
alter table parte_private.allowed_accounts enable row level security;
revoke all on parte_private.allowed_accounts from public, anon, authenticated;
-- Add the verified owner email separately through a private administrative setup step.
-- Do not embed real user addresses in a public repository.
create function parte_private.can_sync() returns boolean
language sql stable security definer set search_path=''
as $$
 select exists (
 select 1 from auth.users u join parte_private.allowed_accounts a on a.email=lower(u.email)
 where u.id=(select auth.uid()) and u.email_confirmed_at is not null
 and not u.is_anonymous
 )
$$;
revoke all on function parte_private.can_sync() from public, anon, authenticated;
grant execute on function parte_private.can_sync() to authenticated;
alter policy parte_sync_owner_read on public.parte_sync_records
 using (owner_id=(select auth.uid()) and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false) and (select parte_private.can_sync()));
create or replace function parte_private.parte_sync_put(
  p_expected_owner uuid,
  p_kind text,
  p_entity_id text,
  p_company_id text,
  p_document_number text,
  p_expected_revision bigint,
  p_payload jsonb,
  p_delete boolean default false
) returns public.parte_sync_records
language plpgsql security definer set search_path = ''
as $$
declare
  v_owner uuid := auth.uid();
  v_existing public.parte_sync_records%rowtype;
  v_result public.parte_sync_records%rowtype;
  v_number text := nullif(btrim(p_document_number), '');
  v_found boolean;
begin
  if v_owner is null or v_owner is distinct from p_expected_owner
     or coalesce((auth.jwt()->>'is_anonymous')::boolean, false)
     or not parte_private.can_sync() then
    raise exception using errcode = '42501', message = 'PARTE_AUTH_REQUIRED';
  end if;
  if p_kind is null or p_kind not in ('company','document')
     or p_entity_id is null or length(p_entity_id) not between 1 and 200
     or p_company_id is null or length(p_company_id) not between 1 and 200
     or p_expected_revision is null or p_expected_revision < 0
     or p_delete is null
     or jsonb_typeof(p_payload) is distinct from 'object'
     or p_payload->>'id' is distinct from p_entity_id
     or (p_kind = 'company' and (p_company_id <> p_entity_id or v_number is not null or nullif(btrim(p_payload->>'name'), '') is null))
     or (p_kind = 'document' and
       (p_payload->>'companyId' is distinct from p_company_id
        or jsonb_typeof(p_payload->'fields') is distinct from 'object'
        or nullif(btrim(p_payload->'fields'->>'documentNumber'), '') is distinct from v_number)) then
    raise exception using errcode = '22023', message = 'PARTE_INVALID_RECORD';
  end if;

  -- Serialize writes within this owner only, including document-number allocation
  -- and parent company deletion. An exact replay of an acknowledged operation is safe.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_owner::text, 0));
  select * into v_existing from public.parte_sync_records
    where owner_id = v_owner and kind = p_kind and entity_id = p_entity_id;
  v_found := found;

  if v_found then
    if v_existing.company_id <> p_company_id then
      raise exception using errcode = 'P0001', message = 'PARTE_IDENTITY_CONFLICT';
    end if;
    if v_existing.payload = p_payload
       and v_existing.document_number is not distinct from v_number
       and (v_existing.deleted_at is not null) = p_delete then
      return v_existing;
    end if;
    if v_existing.revision <> p_expected_revision then
      raise exception using errcode = 'P0001', message = 'PARTE_VERSION_CONFLICT';
    end if;
    if v_existing.deleted_at is not null then
      raise exception using errcode = 'P0001', message = 'PARTE_DELETED_CONFLICT';
    end if;
  elsif p_expected_revision <> 0 or p_delete then
    raise exception using errcode = 'P0001', message = 'PARTE_VERSION_CONFLICT';
  end if;

  if p_kind = 'document' and not p_delete and not exists (
    select 1 from public.parte_sync_records
    where owner_id = v_owner and kind = 'company' and entity_id = p_company_id and deleted_at is null
  ) then
    raise exception using errcode = 'P0001', message = 'PARTE_COMPANY_REQUIRED';
  end if;
  if p_kind = 'company' and p_delete and exists (
    select 1 from public.parte_sync_records
    where owner_id = v_owner and kind = 'document' and company_id = p_company_id and deleted_at is null
  ) then
    raise exception using errcode = 'P0001', message = 'PARTE_COMPANY_IN_USE';
  end if;

  if v_found then
    update public.parte_sync_records
      set payload = case when p_delete then v_existing.payload else p_payload end,
          document_number = case when p_delete then v_existing.document_number else v_number end,
          revision = v_existing.revision + 1,
          deleted_at = case when p_delete then now() else null end,
          server_updated_at = now()
      where owner_id = v_owner and kind = p_kind and entity_id = p_entity_id
      returning * into v_result;
  else
    insert into public.parte_sync_records(owner_id, kind, entity_id, company_id, document_number, payload)
      values(v_owner, p_kind, p_entity_id, p_company_id, v_number, p_payload)
      returning * into v_result;
  end if;
  return v_result;
exception
  when unique_violation then
    raise exception using errcode = 'P0001', message = 'PARTE_NUMBER_CONFLICT';
end;
$$;
revoke all on function parte_private.parte_sync_put(uuid,text,text,text,text,bigint,jsonb,boolean) from public, anon, authenticated;
grant execute on function parte_private.parte_sync_put(uuid,text,text,text,text,bigint,jsonb,boolean) to authenticated;
commit;
create policy parte_allowlist_deny_client on parte_private.allowed_accounts for all to authenticated using (false) with check (false);
create function public.parte_sync_can_use() returns boolean
language sql stable security invoker set search_path=''
as $$ select not coalesce(((select auth.jwt())->>'is_anonymous')::boolean,false) and (select parte_private.can_sync()) $$;
revoke all on function public.parte_sync_can_use() from public, anon, authenticated;
grant execute on function public.parte_sync_can_use() to authenticated;