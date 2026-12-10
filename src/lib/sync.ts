import type { RealtimeChannel } from '@supabase/supabase-js'
import { db, getMeta, setMeta } from './db'
import { getSession, patchSession } from './session'
import { supa } from './supabase'
import type { SyncTable } from './types'

type UpsertTable = Exclude<SyncTable, 'events'>

/** Note une ligne à envoyer. Une seule entrée par ligne : on envoie son état le plus récent. */
export async function queueUpsert(table: UpsertTable, id: string) {
  const exists = await db.outbox.where('[kind+id]').equals(['upsert', id]).first()
  if (!exists) await db.outbox.add({ kind: 'upsert', table, id })
}

export async function queueEvent(id: string) {
  await db.outbox.add({ kind: 'event', id })
}

/**
 * Ajuste une quantité. Si la ligne attend déjà un envoi complet, sa nouvelle valeur part avec ;
 * sinon on envoie un delta pour ne pas écraser l'autre téléphone.
 */
export async function queueAdjust(id: string, delta: number) {
  const pendingUpsert = await db.outbox.where('[kind+id]').equals(['upsert', id]).first()
  if (pendingUpsert) return
  await db.outbox.add({ kind: 'adjust', id, delta, op_id: crypto.randomUUID() })
}

async function refreshPending() {
  patchSession({ pending: await db.outbox.count() })
}

let flushing: Promise<void> | null = null

export function flush(): Promise<void> {
  if (flushing) return flushing
  flushing = doFlush().finally(() => {
    flushing = null
  })
  return flushing
}

async function doFlush() {
  const s = getSession()
  const client = supa()
  await refreshPending()
  if (s.demo || !client || !s.householdId || !navigator.onLine) return
  const ops = await db.outbox.orderBy('seq').toArray()
  for (const op of ops) {
    try {
      if (op.kind === 'upsert' && op.table === 'households') {
        const row = await db.households.get(op.id)
        if (row) {
          const { error } = await client.from('households').update({ name: row.name, aisle_order: row.aisle_order }).eq('id', row.id)
          if (error) throw error
        }
      } else if (op.kind === 'upsert' && op.table === 'members') {
        const row = await db.members.get([s.householdId, op.id])
        if (row) {
          const { error } = await client
            .from('members')
            .update({ display_name: row.display_name, avatar_color: row.avatar_color, theme: row.theme })
            .eq('household_id', row.household_id)
            .eq('user_id', row.user_id)
          if (error) throw error
        }
      } else if (op.kind === 'upsert') {
        const row = await db.table(op.table).get(op.id)
        if (row) {
          const { error } = await client.from(op.table).upsert(stripLocal(row))
          if (error) throw error
        }
      } else if (op.kind === 'event') {
        const row = await db.events.get(op.id)
        if (row) {
          const { synced_at: _s, ...rest } = row
          void _s
          const { error } = await client.from('events').upsert(rest, { onConflict: 'id', ignoreDuplicates: true })
          if (error) throw error
        }
      } else {
        const { data, error } = await client.rpc('adjust_qty', { p_item: op.id, p_delta: op.delta, p_op: op.op_id })
        if (error) throw error
        if (data && (data as { id?: string }).id) await db.items.put(data)
      }
      await db.outbox.delete(op.seq!)
    } catch (e) {
      const msg = e instanceof Error ? e.message : (e as { message?: string }).message ?? String(e)
      // Erreur réseau : on réessaiera. Erreur de droits ou de données : on écarte l'opération pour ne pas bloquer la file.
      if (/fetch|network|Failed|timeout/i.test(msg)) {
        patchSession({ syncError: 'Hors ligne, envoi en attente.' })
        break
      }
      console.warn('Opération écartée', op, msg)
      await db.outbox.delete(op.seq!)
      patchSession({ syncError: msg })
    }
  }
  await refreshPending()
}

function stripLocal<T extends Record<string, unknown>>(row: T): T {
  const copy = { ...row }
  delete (copy as Record<string, unknown>).updated_at
  return copy
}

const PULL_TABLES: { table: SyncTable; cursor: 'updated_at' | 'synced_at'; key: 'household_id' | 'id' }[] = [
  { table: 'households', cursor: 'updated_at', key: 'id' },
  { table: 'members', cursor: 'updated_at', key: 'household_id' },
  { table: 'locations', cursor: 'updated_at', key: 'household_id' },
  { table: 'products', cursor: 'updated_at', key: 'household_id' },
  { table: 'items', cursor: 'updated_at', key: 'household_id' },
  { table: 'shopping_items', cursor: 'updated_at', key: 'household_id' },
  { table: 'events', cursor: 'synced_at', key: 'household_id' },
]

/** Récupère tout ce qui a changé depuis la dernière synchro. */
export async function pull() {
  const s = getSession()
  const client = supa()
  if (s.demo || !client || !s.householdId || !navigator.onLine) return
  const hid = s.householdId
  const pendingIds = new Set((await db.outbox.toArray()).map((o) => o.id))
  for (const { table, cursor, key } of PULL_TABLES) {
    const metaKey = `cursor:${hid}:${table}`
    let since = (await getMeta<string>(metaKey)) ?? '1970-01-01T00:00:00Z'
    for (;;) {
      const { data, error } = await client
        .from(table)
        .select('*')
        .eq(key, hid)
        .gte(cursor, since)
        .order(cursor, { ascending: true })
        .limit(500)
      if (error) throw error
      if (!data?.length) break
      const rows = data.filter((r: Record<string, unknown>) => table === 'members' || !pendingIds.has(r.id as string))
      await db.table(table).bulkPut(rows)
      since = data[data.length - 1][cursor] as string
      await setMeta(metaKey, since)
      if (data.length < 500) break
    }
  }
  patchSession({ lastSync: new Date().toISOString() })
}

export async function syncNow() {
  const s = getSession()
  if (s.demo || s.syncing) return
  patchSession({ syncing: true })
  try {
    await flush()
    await pull()
    patchSession({ syncError: null })
  } catch (e) {
    patchSession({ syncError: e instanceof Error ? e.message : String(e) })
  } finally {
    patchSession({ syncing: false })
    await refreshPending()
  }
}

let channel: RealtimeChannel | null = null
let pullTimer: ReturnType<typeof setTimeout> | null = null
let flushTimer: ReturnType<typeof setTimeout> | null = null

/** À appeler après chaque action locale : envoi groupé, quasi immédiat. */
export function scheduleFlush() {
  void refreshPending()
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = setTimeout(() => void flush(), 400)
}

function schedulePull() {
  if (pullTimer) clearTimeout(pullTimer)
  pullTimer = setTimeout(() => void pull().catch(() => undefined), 350)
}

/** Démarre la synchro : temps réel, retour réseau, retour au premier plan. */
export function startSync() {
  const s = getSession()
  const client = supa()
  if (s.demo || !client || !s.householdId) return () => undefined
  const hid = s.householdId
  void syncNow()

  channel?.unsubscribe()
  channel = client.channel(`foyer-${hid}`)
  for (const { table, key } of PULL_TABLES) {
    channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `${key}=eq.${hid}` }, schedulePull)
  }
  channel.subscribe()

  const onOnline = () => {
    patchSession({ online: true })
    void syncNow()
  }
  const onOffline = () => patchSession({ online: false })
  const onVisible = () => {
    if (document.visibilityState === 'visible') void syncNow()
  }
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)
  document.addEventListener('visibilitychange', onVisible)
  const interval = setInterval(() => void syncNow(), 60_000)

  return () => {
    channel?.unsubscribe()
    channel = null
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
    document.removeEventListener('visibilitychange', onVisible)
    clearInterval(interval)
  }
}
