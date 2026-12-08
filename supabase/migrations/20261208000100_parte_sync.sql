-- Parte Digital: opt-in private cloud storage. Apply only to the verified project.
-- This migration is additive. No existing local data is migrated by this SQL.
begin;

create table if not exists public.parte_sync_records (
  owner_id uuid not null references auth.users(id) on delete restrict,
  kind text not null check (kind in ('company','document')),
  entity_id text not null check (length(entity_id) between 1 and 200),
  company_id text not null check (length(company_id) between 1 and 200),
  document_number text,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  revision bigint not null default 1 check (revision > 0),
  deleted_at timestamptz,
  server_created_at timestamptz not null default now(),
  server_updated_at timestamptz not null default now(),
  primary key (owner_id, kind, entity_id),
  check (payload->>'id' is not distinct from entity_id),
  check (
    (kind = 'company' and company_id = entity_id and document_number is null and nullif(btrim(payload->>'name'), '') is not null)
    or
    (kind = 'document' and payload->>'companyId' = company_id
      and jsonb_typeof(payload->'fields') = 'object'
      and document_number is not distinct from nullif(btrim(payload->'fields'->>'documentNumber'), ''))
  )
);

-- Deleted document numbers remain reserved. Blank historical numbers are kept verbatim.
create unique index if not exists parte_sync_unique_document_number
  on public.parte_sync_records(owner_id, company_id, document_number)
  where kind = 'document' and document_number is not null;

alter table public.parte_sync_records enable row level security;
revoke all on public.parte_sync_records from public, anon, authenticated;
grant select on public.parte_sync_records to authenticated;
drop policy if exists parte_sync_owner_read on public.parte_sync_records;
create policy parte_sync_owner_read on public.parte_sync_records
  for select to authenticated
  using (
    owner_id = (select auth.uid())
    and not coalesce(((select auth.jwt())->>'is_anonymous')::boolean, false)
  );

-- Direct writes are disabled. This RPC is the only authenticated write path.
-- Every invocation is explicitly bound to the caller and expected server revision.
create or replace function public.parte_sync_put(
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
     or coalesce((auth.jwt()->>'is_anonymous')::boolean, false) then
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
revoke all on function public.parte_sync_put(uuid,text,text,text,text,bigint,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.parte_sync_put(uuid,text,text,text,text,bigint,jsonb,boolean) to authenticated;

commit;
