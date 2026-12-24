begin;

-- An invitation lives in the recipient's signed-in inbox. No bearer link.
create table public.circle_pairs (
  id uuid primary key default gen_random_uuid(),
  senior_id uuid not null unique references auth.users(id) on delete cascade,
  senior_email text not null,
  contact_email text not null,
  contact_id uuid references auth.users(id) on delete cascade,
  invited_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  accepted_at timestamptz,
  check ((accepted_at is null) = (contact_id is null)),
  check (senior_id <> contact_id and senior_email <> contact_email)
);

alter table public.circle_pairs enable row level security;
revoke all on public.circle_pairs from public, anon, authenticated;
grant select on public.circle_pairs to authenticated;

-- Read current verified identity, never an email supplied by the caller or
-- taken from mutable profile metadata. Keep this helper outside the Data API.
create schema if not exists circle_private;
revoke all on schema circle_private from public, anon;
grant usage on schema circle_private to authenticated;
create function circle_private.my_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(email) from auth.users
  where id = auth.uid() and email_confirmed_at is not null and email <> ''
$$;
revoke all on function circle_private.my_email() from public, anon;
grant execute on function circle_private.my_email() to authenticated;

create policy participants on public.circle_pairs for select to authenticated using (
  (contact_id is not null and (select auth.uid()) in (senior_id, contact_id)) or
  (contact_id is null and expires_at > now() and (
    senior_id = (select auth.uid()) or contact_email = (select circle_private.my_email())
  ))
);

create function public.circle_invite(recipient text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  sender text := circle_private.my_email();
  destination text := lower(trim(recipient));
  invitation uuid;
begin
  if sender is null or destination is null or destination = sender
     or length(destination) > 254 or destination !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Invalid invitation';
  end if;
  delete from public.circle_pairs
    where senior_id = auth.uid() and contact_id is null and expires_at <= now();
  insert into public.circle_pairs (senior_id, senior_email, contact_email)
    values (auth.uid(), sender, destination) returning id into invitation;
  return invitation;
end;
$$;

create function public.circle_accept(invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.circle_pairs set contact_id = auth.uid(), accepted_at = now()
    where id = invitation and senior_id <> auth.uid() and contact_id is null
    and expires_at > now() and contact_email = circle_private.my_email();
  if not found then raise exception 'Invitation unavailable'; end if;
end;
$$;

create function public.circle_decline(invitation uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.circle_pairs where id = invitation and contact_id is null
    and expires_at > now() and contact_email = circle_private.my_email();
  if not found then raise exception 'Invitation unavailable'; end if;
end;
$$;

create function public.circle_revoke(pairing uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.circle_pairs
    where id = pairing and auth.uid() in (senior_id, contact_id);
  if not found then raise exception 'Pairing unavailable'; end if;
end;
$$;

revoke all on function public.circle_invite(text), public.circle_accept(uuid),
  public.circle_decline(uuid), public.circle_revoke(uuid) from public, anon;
grant execute on function public.circle_invite(text), public.circle_accept(uuid),
  public.circle_decline(uuid), public.circle_revoke(uuid) to authenticated;
commit;
