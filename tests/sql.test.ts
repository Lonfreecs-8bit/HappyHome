// @vitest-environment node
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'

let pg: PGlite

// Simule ce que Supabase fournit : schéma auth, rôles, publication temps réel.
const SUPABASE_STUB = `
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create role anon nologin;
create role authenticated nologin;
grant usage on schema public, auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
create publication supabase_realtime;
insert into auth.users values ('${A}'), ('${B}'), ('${C}');
`

async function as(user: string, sql: string, params: unknown[] = []) {
  await pg.exec(`reset role; set request.jwt.claim.sub = '${user}'; set role authenticated;`)
  try {
    return await pg.query(sql, params)
  } finally {
    await pg.exec('reset role')
  }
}

beforeAll(async () => {
  pg = new PGlite()
  await pg.exec(SUPABASE_STUB)
  const schema = readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8')
  await pg.exec(schema)
  await pg.exec(schema) // relançable sans erreur
  await pg.exec('grant all on all tables in schema public to authenticated')
}, 60_000)

describe('schéma Supabase', () => {
  let hid = ''
  let code = ''

  it('crée un foyer avec ses 4 lieux', async () => {
    const r = await as(A, `select * from public.create_household('Coloc', 'Rayan', '#B69CFF')`)
    const h = r.rows[0] as { id: string; invite_code: string }
    hid = h.id
    code = h.invite_code
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
    const locs = await as(A, 'select name from public.locations order by sort')
    expect(locs.rows.map((x) => (x as { name: string }).name)).toEqual(['Frigo', 'Congélateur', 'Placards', 'Ménage'])
  })

  it('le coloc rejoint avec le code, un 3e est refusé', async () => {
    await as(B, `select public.join_household($1, 'Coloc', '#7FE0BE')`, [code.toLowerCase()])
    const members = await as(B, 'select user_id from public.members')
    expect(members.rows).toHaveLength(2)
    await expect(as(C, `select public.join_household($1, 'Intrus', '#000')`, [code])).rejects.toThrow(/complet/)
  })

  it('un inconnu ne voit ni ne modifie rien', async () => {
    expect((await as(C, 'select * from public.locations')).rows).toHaveLength(0)
    expect((await as(C, 'select * from public.households')).rows).toHaveLength(0)
    await expect(as(C, `insert into public.products (household_id, name) values ($1, 'X')`, [hid])).rejects.toThrow(/row-level security/)
  })

  it('stock, delta de quantité idempotent', async () => {
    const p = await as(A, `insert into public.products (household_id, name) values ($1, 'Yaourt') returning id`, [hid])
    const pid = (p.rows[0] as { id: string }).id
    const i = await as(A, `insert into public.items (household_id, product_id, qty) values ($1, $2, 4) returning id`, [hid, pid])
    const iid = (i.rows[0] as { id: string }).id
    const op1 = crypto.randomUUID()
    await as(A, 'select public.adjust_qty($1, -1, $2)', [iid, op1])
    await as(B, 'select public.adjust_qty($1, -1, $2)', [iid, crypto.randomUUID()])
    await as(A, 'select public.adjust_qty($1, -1, $2)', [iid, op1]) // rejouée : ignorée
    const q = await as(B, 'select qty from public.items where id = $1', [iid])
    expect(Number((q.rows[0] as { qty: string }).qty)).toBe(2)
    await expect(as(C, 'select public.adjust_qty($1, -1, $2)', [iid, crypto.randomUUID()])).rejects.toThrow(/refusé/)
  })

  it('historique : à son nom seulement, jamais modifiable', async () => {
    await as(A, `insert into public.events (household_id, actor_id, type, label) values ($1, $2, 'added', 'Lait')`, [hid, A])
    await expect(as(A, `insert into public.events (household_id, actor_id, type) values ($1, $2, 'added')`, [hid, B])).rejects.toThrow(/row-level security/)
    const upd = await as(A, `update public.events set label = 'X'`)
    expect(upd.affectedRows ?? 0).toBe(0)
    const del = await as(B, `delete from public.events`)
    expect(del.affectedRows ?? 0).toBe(0)
  })

  it('updated_at est posé par le serveur', async () => {
    const r = await as(A, `update public.households set name = 'Maison' where id = $1 returning updated_at`, [hid])
    expect(r.rows).toHaveLength(1)
  })
})
