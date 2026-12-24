begin;

alter table public.circle_requests drop constraint circle_requests_kind_check;
alter table public.circle_requests add constraint circle_requests_kind_check
  check (kind in ('manual', 'cancelled', 'urgent'));

-- The inbox and the provider hand-off have different outcomes. Keep the
-- attempt token private and expose only the status to the paired senior.
create table circle_private.deliveries (
  pair_id uuid not null,
  id uuid not null,
  attempt_id uuid not null,
  status text not null check (status in ('unknown', 'email', 'push', 'failed')),
  primary key (pair_id, id),
  foreign key (pair_id, id) references public.circle_requests(pair_id, id) on delete cascade
);
revoke all on circle_private.deliveries from public, anon, authenticated;

create function public.circle_deliveries()
returns table (id uuid, pair_id uuid, status text)
language sql stable security definer set search_path = '' as $$
  select d.id, d.pair_id, d.status
    from circle_private.deliveries d join public.circle_pairs p on p.id = d.pair_id
    where p.senior_id = auth.uid() and p.accepted_at is not null
$$;
revoke all on function public.circle_deliveries() from public, anon;
grant execute on function public.circle_deliveries() to authenticated;

-- One opted-in device per pairing. No client reads the capability URL or
-- subscription key; both disappear when either party stops sharing.
create table circle_private.subscriptions (
  pair_id uuid primary key references public.circle_pairs(id) on delete cascade,
  endpoint text not null check (length(endpoint) <= 2048 and endpoint ~
    '^https://(fcm\.googleapis\.com/fcm/send|updates\.push\.services\.mozilla\.com/wpush/v2|web\.push\.apple\.com)/[a-zA-Z0-9:_-]+$'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth_key text not null check (auth_key ~ '^[A-Za-z0-9_-]{22}$')
);
revoke all on circle_private.subscriptions from public, anon, authenticated;
create function public.circle_subscribe(pairing uuid, endpoint text, p256dh text, auth_key text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.circle_pairs
    where id = pairing and contact_id = auth.uid() and accepted_at is not null for update;
  if not found then raise exception 'Unavailable'; end if;
  insert into circle_private.subscriptions values (pairing, endpoint, p256dh, auth_key)
    on conflict (pair_id) do update set endpoint = excluded.endpoint,
      p256dh = excluded.p256dh, auth_key = excluded.auth_key;
end;
$$;
revoke all on function public.circle_subscribe(uuid, text, text, text) from public, anon;
grant execute on function public.circle_subscribe(uuid, text, text, text) to authenticated;

-- Only the server may claim work or set a delivery outcome. sender comes
-- from a verified session. Removal and acknowledgement take the pair lock.
create function public.circle_dispatch(sender uuid, pairing uuid, incident uuid,
  category text, operation text, attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  destination text;
  receipt public.circle_requests;
  delivery circle_private.deliveries;
  device circle_private.subscriptions;
begin
  select c.email into destination
    from public.circle_pairs p
    join auth.users c on c.id = p.contact_id and lower(c.email) = p.contact_email
    join auth.users s on s.id = p.senior_id and lower(s.email) = p.senior_email
    where p.id = pairing and p.senior_id = sender and p.accepted_at is not null
      and c.email_confirmed_at is not null and s.email_confirmed_at is not null
    for update of p;
  if not found or category not in ('cancelled', 'urgent') then raise exception 'Unavailable'; end if;

  select * into receipt from public.circle_requests where pair_id = pairing and id = incident;
  if not found then
    if operation <> 'start' then raise exception 'Unavailable'; end if;
    insert into public.circle_requests(pair_id, id, kind)
      values (pairing, incident, category) returning * into receipt;
    insert into circle_private.deliveries values (pairing, incident, attempt, 'unknown');
  else
    if receipt.kind is distinct from category then raise exception 'Unavailable'; end if;
    select * into strict delivery from circle_private.deliveries where pair_id = pairing and id = incident;
    if operation = 'retry' and delivery.status = 'failed' and receipt.acknowledged_at is null then
      update circle_private.deliveries set attempt_id = attempt, status = 'unknown'
        where pair_id = pairing and id = incident;
    elsif operation in ('start', 'retry') then
      return jsonb_build_object('status', delivery.status);
    elsif attempt = delivery.attempt_id and delivery.status = 'unknown' then
      if operation = 'fallback' then
        if receipt.acknowledged_at is not null then return jsonb_build_object('status', 'unknown'); end if;
        return jsonb_build_object('email', destination);
      end if;
      update circle_private.deliveries set status = operation where pair_id = pairing and id = incident;
      return jsonb_build_object('status', operation);
    else
      raise exception 'Unavailable';
    end if;
  end if;
  select * into device from circle_private.subscriptions where pair_id = pairing;
  if found then
    return jsonb_build_object('time', receipt.sent_at, 'device', jsonb_build_object(
      'endpoint', device.endpoint, 'keys', jsonb_build_object('auth', device.auth_key, 'p256dh', device.p256dh)));
  end if;
  return jsonb_build_object('email', destination, 'time', receipt.sent_at);
end;
$$;
revoke all on function public.circle_dispatch(uuid, uuid, uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.circle_dispatch(uuid, uuid, uuid, text, text, uuid) to service_role;
commit;
