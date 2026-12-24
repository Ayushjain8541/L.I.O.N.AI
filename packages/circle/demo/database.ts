import { PGlite } from '@electric-sql/pglite'
import { readdir, readFile } from 'node:fs/promises'
import type { Dispatch } from '../src/delivery.ts'

const accounts = ['senior@example.test', 'contact@example.test', 'other@example.test']

// Minimal Supabase auth schema for synthetic sessions. Never used in deployment.
export async function database() {
  const db = new PGlite()
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role;
    create schema auth;
    create table auth.users (
      id uuid primary key default gen_random_uuid(), email text unique,
      email_confirmed_at timestamptz default now()
    );
    create function auth.uid() returns uuid language sql stable as $$
      select current_setting('request.jwt.claim.sub', true)::uuid
    $$;
    grant usage on schema auth to authenticated;
  `)
  await db.query('insert into auth.users(email) select unnest($1::text[])', [accounts])
  const migrations = new URL('../../../supabase/migrations/', import.meta.url)
  for (const file of (await readdir(migrations)).sort()) {
    if (file.endsWith('.sql')) await db.exec(await readFile(new URL(file, migrations), 'utf8'))
  }
  return db
}

export function dispatcher(db: PGlite): Dispatch {
  return ({ sender, pairing, incident, category, operation, attempt }) => db.transaction(async tx => {
    await tx.exec('set local role service_role')
    const result = await tx.query<{ result: Awaited<ReturnType<Dispatch>> }>(
      'select public.circle_dispatch($1,$2,$3,$4,$5,$6) as result',
      [sender, pairing, incident, category, operation, attempt])
    return result.rows[0]!.result
  })
}

// Explicit subset of PostgREST. Run even reads as authenticated, under RLS.
export function request(db: PGlite, user: string, route: string, body: Record<string, unknown>) {
  return db.transaction(async tx => {
    await tx.exec('set local role authenticated')
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user])
    switch (route) {
      case 'GET /rest/v1/circle_pairs':
        return (await tx.query('select * from public.circle_pairs')).rows
      case 'GET /rest/v1/circle_requests':
        return (await tx.query('select * from public.circle_requests')).rows
      case 'POST /rest/v1/rpc/circle_deliveries':
        return (await tx.query('select * from public.circle_deliveries()')).rows
      case 'POST /rest/v1/rpc/circle_subscribe':
        await tx.query('select public.circle_subscribe($1,$2,$3,$4)',
          [body.pairing, body.endpoint, body.p256dh, body.auth_key])
        return
      case 'POST /rest/v1/rpc/circle_request_help':
        return (await tx.query('select * from public.circle_request_help($1, $2, $3)',
          [body.pairing, body.previous, body.request_id])).rows
      case 'POST /rest/v1/rpc/circle_acknowledge':
        return (await tx.query('select * from public.circle_acknowledge($1, $2)', [body.pairing, body.request_id])).rows
      case 'POST /rest/v1/rpc/circle_invite':
        if (!accounts.includes(String(body.recipient).toLowerCase())) throw new Error('Demo accounts only')
        return (await tx.query<{ id: string }>('select public.circle_invite($1) as id', [body.recipient])).rows[0]?.id
      case 'POST /rest/v1/rpc/circle_accept':
        await tx.query('select public.circle_accept($1)', [body.invitation])
        return
      case 'POST /rest/v1/rpc/circle_decline':
        await tx.query('select public.circle_decline($1)', [body.invitation])
        return
      case 'POST /rest/v1/rpc/circle_revoke':
        await tx.query('select public.circle_revoke($1)', [body.pairing])
        return
      default:
        throw new Error('Unsupported route')
    }
  })
}
