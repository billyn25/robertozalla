create index if not exists parte_sync_owner_updated_idx on public.parte_sync_records(owner_id,server_updated_at desc);
