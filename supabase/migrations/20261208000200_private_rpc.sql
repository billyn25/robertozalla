begin;
create schema parte_private;
revoke all on schema parte_private from public, anon, authenticated;
grant usage on schema parte_private to authenticated;
alter function public.parte_sync_put(uuid,text,text,text,text,bigint,jsonb,boolean) set schema parte_private;
revoke all on function parte_private.parte_sync_put(uuid,text,text,text,text,bigint,jsonb,boolean) from public, anon, authenticated;
grant execute on function parte_private.parte_sync_put(uuid,text,text,text,text,bigint,jsonb,boolean) to authenticated;
create function public.parte_sync_put(
 p_expected_owner uuid, p_kind text, p_entity_id text, p_company_id text, p_document_number text,
 p_expected_revision bigint, p_payload jsonb, p_delete boolean default false
) returns public.parte_sync_records
language sql security invoker set search_path = ''
as $$
 select parte_private.parte_sync_put($1,$2,$3,$4,$5,$6,$7,$8)
$$;
revoke all on function public.parte_sync_put(uuid,text,text,text,text,bigint,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.parte_sync_put(uuid,text,text,text,text,bigint,jsonb,boolean) to authenticated;
commit;