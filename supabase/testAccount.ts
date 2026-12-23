import { PGlite } from '@electric-sql/pglite'
import setupSql from './setup.sql?raw'

export const GAB = '00000000-0000-4000-8000-000000000001'
export const MOM = '7c1e5a2b-93d4-4f60-8a17-000000000002'
export const SAM = 'b3d90f16-2c7e-4d1a-9e55-000000000003'
export { setupSql }

/** A local Postgres with setup.sql run in it, and stand-ins for the parts Supabase provides. */
export async function startAccount() {
  const pg = new PGlite()
  await pg.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${GAB}'), ('${MOM}'), ('${SAM}');
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    -- Older projects give both roles full access to new tables. The script has to take that back.
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;`)
  await pg.exec(setupSql)
  /** Runs a query as a signed-in person, or as a signed-out visitor. */
  const as = (user: string | null, query: string, values: unknown[] = []) =>
    pg.transaction(async (tx) => {
      await tx.exec(`set local request.jwt.claim.sub = '${user ?? ''}'; set local role ${user ? 'authenticated' : 'anon'}`)
      return tx.query<Record<string, unknown>>(query, values)
    })
  /** Runs a query the way the reminder function does, with the server's own key. */
  const asServer = (query: string, values: unknown[] = []) =>
    pg.transaction(async (tx) => {
      await tx.exec('set local role service_role')
      return tx.query<Record<string, unknown>>(query, values)
    })
  return { pg, as, asServer }
}
