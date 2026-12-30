-- Private owner inbox for confirmed remote signatures. Never changes acceptance evidence.
begin;
create table parte_firma_private.avisos_vistos (
 solicitud_id uuid primary key references parte_firma_private.solicitudes(id),
 visto_at timestamptz not null default now()
);
alter table parte_firma_private.avisos_vistos enable row level security;
revoke all on parte_firma_private.avisos_vistos from public,anon,authenticated;
create index solicitudes_owner_accepted on parte_firma_private.solicitudes(owner_id,accepted_at desc,id) where accepted_at is not null;
create function parte_firma_private.owner_alerts() returns jsonb
language plpgsql stable security definer set search_path='' as $$
 declare u uuid:=parte_firma_private.owner_required();
 begin
  return (with unread as (
    select r.id,r.document_type,r.document_number,r.accepted_at from parte_firma_private.solicitudes r
    where r.owner_id=u and r.accepted_at is not null and not exists
    (select 1 from parte_firma_private.avisos_vistos v where v.solicitud_id=r.id)
  ) select jsonb_build_object('count',(select count(*) from unread),'items',
    coalesce((select jsonb_agg(to_jsonb(x) order by x.accepted_at desc,x.id) from
    (select * from unread order by accepted_at desc,id limit 20) x),'[]'::jsonb)));
 end
$$;
create function parte_firma_private.owner_read_alert(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
 declare u uuid:=parte_firma_private.owner_required();
 begin
  if not exists(select 1 from parte_firma_private.solicitudes where owner_id=u and id=p_id and accepted_at is not null) then return false;end if;
  insert into parte_firma_private.avisos_vistos(solicitud_id) values(p_id) on conflict(solicitud_id) do nothing;
  return true;
 end
$$;
create function public.parte_firma_alerts() returns jsonb language sql stable security invoker set search_path='' as $$select parte_firma_private.owner_alerts()$$;
create function public.parte_firma_read_alert(p_id uuid) returns boolean language sql security invoker set search_path='' as $$select parte_firma_private.owner_read_alert($1)$$;
revoke all on function parte_firma_private.owner_alerts(),parte_firma_private.owner_read_alert(uuid),public.parte_firma_alerts(),public.parte_firma_read_alert(uuid) from public,anon,authenticated;
grant execute on function parte_firma_private.owner_alerts(),parte_firma_private.owner_read_alert(uuid),public.parte_firma_alerts(),public.parte_firma_read_alert(uuid) to authenticated;
commit;
