begin;

-- The manual summary is fixed, translated by the recipient's app. No page,
-- form or message fields cross the boundary. Removing the pair clears it.
create table public.circle_requests (
  id uuid not null,
  pair_id uuid not null references public.circle_pairs(id) on delete cascade,
  kind text not null default 'manual' check (kind = 'manual'),
  sent_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  primary key (pair_id, id)
);
create unique index circle_manual_request on public.circle_requests (pair_id) where kind = 'manual';

alter table public.circle_requests enable row level security;
revoke all on public.circle_requests from public, anon, authenticated;
grant select on public.circle_requests to authenticated;
create policy participants on public.circle_requests for select to authenticated using (
  exists (
    select 1 from public.circle_pairs p
    where p.id = pair_id and p.accepted_at is not null
      and (select auth.uid()) in (p.senior_id, p.contact_id)
  )
);

create function public.circle_request_help(pairing uuid, previous uuid, request_id uuid)
returns setof public.circle_requests
language plpgsql security definer set search_path = '' as $$
declare
  latest uuid;
begin
  perform 1 from public.circle_pairs
    where id = pairing and senior_id = auth.uid() and accepted_at is not null
    for update;
  if not found then raise exception 'Pairing unavailable'; end if;

  -- Hold the pair lock across the comparison and write, including first use.
  -- Only a deliberate new ask naming the latest receipt can replace it.
  select id into latest from public.circle_requests where pair_id = pairing and kind = 'manual';
  if latest is distinct from request_id then
    if latest is distinct from previous then raise exception 'Refresh requests'; end if;
    delete from public.circle_requests where pair_id = pairing and id = latest;
    insert into public.circle_requests (pair_id, id) values (pairing, request_id);
  end if;
  return query select * from public.circle_requests where pair_id = pairing and id = request_id;
end;
$$;

create function public.circle_acknowledge(pairing uuid, request_id uuid)
returns setof public.circle_requests
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.circle_pairs
    where id = pairing and contact_id = auth.uid() and accepted_at is not null
    for share;
  if not found then raise exception 'Request unavailable'; end if;

  return query update public.circle_requests
    set acknowledged_at = coalesce(acknowledged_at, clock_timestamp())
    where pair_id = pairing and id = request_id returning *;
  if not found then raise exception 'Request unavailable'; end if;
end;
$$;

revoke all on function public.circle_request_help(uuid, uuid, uuid),
  public.circle_acknowledge(uuid, uuid) from public, anon;
grant execute on function public.circle_request_help(uuid, uuid, uuid),
  public.circle_acknowledge(uuid, uuid) to authenticated;
commit;
