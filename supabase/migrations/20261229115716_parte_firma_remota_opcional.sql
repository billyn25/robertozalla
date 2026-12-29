-- Capability-based external acceptance. No public table, no change to document or account RLS.
begin;
create schema parte_firma_private;
revoke all on schema parte_firma_private from public, anon, authenticated;
grant usage on schema parte_firma_private to anon, authenticated;
create table parte_firma_private.solicitudes (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id),
 document_id text not null check(length(document_id) between 1 and 200),
 document_version text not null check(document_version ~ '^[0-9a-f]{64}$'),
 document_type text not null check(document_type in ('Presupuesto','Parte de trabajo','Albarán','Factura')),
 document_number text not null check(length(document_number) between 1 and 120),
 token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 pdf bytea not null check(octet_length(pdf) between 10 and 4194304),
 pdf_hash text not null check(pdf_hash=encode(sha256(pdf),'hex')),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null,
 canceled_at timestamptz,
 accepted_at timestamptz,
 signer text,
 signer_dni text check(signer_dni is null or signer_dni ~ '^[A-Z0-9 -]{3,20}$'),
 signature bytea,
 consent text not null,
 check ((accepted_at is null and signer is null and signer_dni is null and signature is null) or
        (accepted_at is not null and signer is not null and signature is not null and canceled_at is null))
);
alter table parte_firma_private.solicitudes enable row level security;
revoke all on parte_firma_private.solicitudes from public, anon, authenticated;
create index solicitudes_owner_doc on parte_firma_private.solicitudes(owner_id,document_id,created_at desc);
create unique index solicitudes_pending on parte_firma_private.solicitudes(owner_id,document_id) where accepted_at is null and canceled_at is null;
create function parte_firma_private.estado(r parte_firma_private.solicitudes) returns text
language sql stable set search_path='' as $$
 select case when r.accepted_at is not null then 'accepted' when r.canceled_at is not null then 'canceled' when r.expires_at <= now() then 'expired' else 'pending' end
$$;
revoke all on function parte_firma_private.estado(parte_firma_private.solicitudes) from public,anon,authenticated;
create function parte_firma_private.resumen(r parte_firma_private.solicitudes) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'document_id',r.document_id,'document_version',r.document_version,
 'document_type',r.document_type,'document_number',r.document_number,'pdf_hash',r.pdf_hash,
 'status',parte_firma_private.estado(r),'created_at',r.created_at,'expires_at',r.expires_at,'accepted_at',r.accepted_at)
$$;
revoke all on function parte_firma_private.resumen(parte_firma_private.solicitudes) from public,anon,authenticated;
-- A token recipient sees only the frozen document and the limited acceptance evidence.
create function parte_firma_private.detalle(r parte_firma_private.solicitudes) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('document_type',r.document_type,'document_number',r.document_number,
 'pdf_hash',r.pdf_hash,'pdf',replace(encode(r.pdf,'base64'),chr(10),''),
 'status',parte_firma_private.estado(r),'expires_at',r.expires_at,'accepted_at',r.accepted_at,'consent',r.consent,
 'signer',r.signer,'signer_dni',r.signer_dni,'signature',case when r.signature is null then null else replace(encode(r.signature,'base64'),chr(10),'') end)
$$;
revoke all on function parte_firma_private.detalle(parte_firma_private.solicitudes) from public,anon,authenticated;
create function parte_firma_private.owner_required() returns uuid language plpgsql stable security definer set search_path='' as $$
 declare u uuid := auth.uid();
 begin
  if u is null or not parte_private.can_sync() then raise exception using errcode='42501',message='PARTE_FIRMA_LOGIN';end if;
  return u;
 end
$$;
revoke all on function parte_firma_private.owner_required() from public,anon,authenticated;
create function parte_firma_private.issue(p_document_id text,p_version text,p_type text,p_number text,p_token_hash text,p_pdf text) returns jsonb
language plpgsql security definer set search_path='' as $$
 declare u uuid:=parte_firma_private.owner_required(); b bytea; r parte_firma_private.solicitudes; msg text;
 begin
  if p_document_id is null or length(p_document_id) not between 1 and 200 or p_version is null or p_version !~ '^[0-9a-f]{64}$'
     or p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' or p_number is null or length(btrim(p_number)) not between 1 and 120
     or p_pdf is null or length(p_pdf) not between 16 and 5592410 then raise exception using errcode='22023',message='PARTE_FIRMA_DATOS';end if;
  msg:=case p_type when 'Presupuesto' then 'He revisado este presupuesto, lo acepto y autorizo los trabajos descritos.'
       when 'Parte de trabajo' then 'He revisado este parte de trabajo y manifiesto mi conformidad con su contenido.'
       when 'Albarán' then 'He revisado este albarán y manifiesto mi conformidad con su contenido.'
       when 'Factura' then 'He revisado esta factura y manifiesto mi conformidad con su contenido. Esta aceptación no implica un pago.'
       else null end;
  if msg is null then raise exception using errcode='22023',message='PARTE_FIRMA_DATOS';end if;
  b:=decode(p_pdf,'base64');
  if octet_length(b)>4194304 or substring(b from 1 for 5)<>convert_to('%PDF-','UTF8') then raise exception using errcode='22023',message='PARTE_FIRMA_PDF';end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text||':'||p_document_id,0));
  -- Exact retries after a lost response do not revoke or duplicate a request.
  select * into r from parte_firma_private.solicitudes where owner_id=u and token_hash=p_token_hash;
  if found then
   if r.document_id=p_document_id and r.document_version=p_version and r.pdf_hash=encode(sha256(b),'hex') then return parte_firma_private.resumen(r);end if;
   raise exception using errcode='22023',message='PARTE_FIRMA_DATOS';
  end if;
  -- New links replace only unaccepted requests for this document. Never modify evidence.
  update parte_firma_private.solicitudes set canceled_at=now() where owner_id=u and document_id=p_document_id and accepted_at is null and canceled_at is null;
  insert into parte_firma_private.solicitudes(owner_id,document_id,document_version,document_type,document_number,token_hash,pdf,pdf_hash,expires_at,consent)
   values(u,p_document_id,p_version,p_type,btrim(p_number),p_token_hash,b,encode(sha256(b),'hex'),now()+interval '30 days',msg) returning * into r;
  return parte_firma_private.resumen(r);
 end
$$;
create function parte_firma_private.owner_list(p_document_id text) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare u uuid:=parte_firma_private.owner_required();
 begin
  return coalesce((select jsonb_agg(parte_firma_private.resumen(r) order by r.created_at desc) from
    (select * from parte_firma_private.solicitudes where owner_id=u and document_id=p_document_id order by created_at desc limit 25) r),'[]'::jsonb);
 end
$$;
create function parte_firma_private.owner_status(p_document_ids text[]) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare u uuid:=parte_firma_private.owner_required();
 begin
  if p_document_ids is null or cardinality(p_document_ids)>100 then raise exception using errcode='22023',message='PARTE_FIRMA_DATOS';end if;
  return coalesce((select jsonb_agg(parte_firma_private.resumen(r)) from
    (select distinct on(document_id) * from parte_firma_private.solicitudes where owner_id=u and document_id=any(p_document_ids)
     and (accepted_at is not null or (canceled_at is null and expires_at>now())) order by document_id,created_at desc) r),'[]'::jsonb);
 end
$$;
create function parte_firma_private.owner_get(p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare u uuid:=parte_firma_private.owner_required();r parte_firma_private.solicitudes;
 begin
  select * into r from parte_firma_private.solicitudes where id=p_id and owner_id=u;
  if not found then return null;end if;
  return parte_firma_private.detalle(r)||parte_firma_private.resumen(r);
 end
$$;
create function parte_firma_private.cancel(p_id uuid) returns boolean language plpgsql security definer set search_path='' as $$
 declare u uuid:=parte_firma_private.owner_required();
 begin
  update parte_firma_private.solicitudes set canceled_at=now() where id=p_id and owner_id=u and accepted_at is null and canceled_at is null;
  return found;
 end
$$;
create function parte_firma_private.open_link(p_token text) returns jsonb language plpgsql stable security definer set search_path='' as $$
 declare r parte_firma_private.solicitudes;
 begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null;end if;
  select * into r from parte_firma_private.solicitudes where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') and canceled_at is null and expires_at>now();
  if not found then return null;end if;
  return parte_firma_private.detalle(r);
 end
$$;
create function parte_firma_private.accept_link(p_token text,p_pdf_hash text,p_signer text,p_signature text,p_dni text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
 declare r parte_firma_private.solicitudes;b bytea;w int;h int;dni text:=nullif(upper(btrim(p_dni)),'');
 begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' or p_pdf_hash is null or p_pdf_hash !~ '^[0-9a-f]{64}$' then return null;end if;
  select * into r from parte_firma_private.solicitudes
   where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') and pdf_hash=p_pdf_hash and canceled_at is null and expires_at>now() for update;
  if not found then return null;end if;
  if r.accepted_at is not null then return parte_firma_private.detalle(r);end if;
  if dni is not null and dni !~ '^[A-Z0-9 -]{3,20}$' then raise exception using errcode='22023',message='PARTE_FIRMA_DNI';end if;
  if p_signer is null or length(btrim(p_signer)) not between 2 and 120 or p_signer ~ '[[:cntrl:]]'
     or p_signature is null or length(p_signature) not between 80 and 200000 then raise exception using errcode='22023',message='PARTE_FIRMA_TRAZO';end if;
  b:=decode(p_signature,'base64');
  if octet_length(b) not between 64 and 150000 or substring(b from 1 for 8)<>decode('89504e470d0a1a0a','hex') or substring(b from 13 for 4)<>convert_to('IHDR','UTF8') then raise exception using errcode='22023',message='PARTE_FIRMA_TRAZO';end if;
  w:=get_byte(b,16)*16777216+get_byte(b,17)*65536+get_byte(b,18)*256+get_byte(b,19);
  h:=get_byte(b,20)*16777216+get_byte(b,21)*65536+get_byte(b,22)*256+get_byte(b,23);
  if w not between 80 and 1024 or h not between 40 and 512 then raise exception using errcode='22023',message='PARTE_FIRMA_TRAZO';end if;
  update parte_firma_private.solicitudes set accepted_at=now(),signer=btrim(p_signer),signer_dni=dni,signature=b where id=r.id returning * into r;
  return parte_firma_private.detalle(r);
 end
$$;
-- Public exposed invoker wrappers delegate to only these narrowly scoped functions.
create function public.parte_firma_issue(p_document_id text,p_version text,p_type text,p_number text,p_token_hash text,p_pdf text) returns jsonb language sql security invoker set search_path='' as $$select parte_firma_private.issue($1,$2,$3,$4,$5,$6)$$;
create function public.parte_firma_list(p_document_id text) returns jsonb language sql stable security invoker set search_path='' as $$select parte_firma_private.owner_list($1)$$;
create function public.parte_firma_status(p_document_ids text[]) returns jsonb language sql stable security invoker set search_path='' as $$select parte_firma_private.owner_status($1)$$;
create function public.parte_firma_get(p_id uuid) returns jsonb language sql stable security invoker set search_path='' as $$select parte_firma_private.owner_get($1)$$;
create function public.parte_firma_cancel(p_id uuid) returns boolean language sql security invoker set search_path='' as $$select parte_firma_private.cancel($1)$$;
create function public.parte_firma_open(p_token text) returns jsonb language sql stable security invoker set search_path='' as $$select parte_firma_private.open_link($1)$$;
create function public.parte_firma_accept(p_token text,p_pdf_hash text,p_signer text,p_signature text,p_dni text default null) returns jsonb language sql security invoker set search_path='' as $$select parte_firma_private.accept_link($1,$2,$3,$4,$5)$$;
revoke all on function parte_firma_private.issue(text,text,text,text,text,text),parte_firma_private.owner_list(text),parte_firma_private.owner_status(text[]),parte_firma_private.owner_get(uuid),parte_firma_private.cancel(uuid),public.parte_firma_issue(text,text,text,text,text,text),public.parte_firma_list(text),public.parte_firma_status(text[]),public.parte_firma_get(uuid),public.parte_firma_cancel(uuid) from public,anon,authenticated;
grant execute on function parte_firma_private.issue(text,text,text,text,text,text),parte_firma_private.owner_list(text),parte_firma_private.owner_status(text[]),parte_firma_private.owner_get(uuid),parte_firma_private.cancel(uuid),public.parte_firma_issue(text,text,text,text,text,text),public.parte_firma_list(text),public.parte_firma_status(text[]),public.parte_firma_get(uuid),public.parte_firma_cancel(uuid) to authenticated;
revoke all on function parte_firma_private.open_link(text),parte_firma_private.accept_link(text,text,text,text,text),public.parte_firma_open(text),public.parte_firma_accept(text,text,text,text,text) from public,anon,authenticated;
grant execute on function parte_firma_private.open_link(text),parte_firma_private.accept_link(text,text,text,text,text),public.parte_firma_open(text),public.parte_firma_accept(text,text,text,text,text) to anon,authenticated;
commit;
