import { db, setMeta } from './db'
import { getSession } from './session'
import { queueEvent, queueUpsert, scheduleFlush } from './sync'
import { FILL_LABELS, GAUGE_UNIT } from './catalog'
import type { HHEvent, Item, Location, Product, ShoppingItem } from './types'

export interface Backup {
  app: 'happyhome'
  version: 1
  exported_at: string
  household: { name: string }
  locations: Location[]
  products: Product[]
  items: Item[]
  shopping_items: ShoppingItem[]
  events: HHEvent[]
}

export async function buildBackup(): Promise<Backup> {
  const hid = getSession().householdId!
  const by = <T,>(t: { where: (k: string) => { equals: (v: string) => { toArray: () => Promise<T[]> } } }) =>
    t.where('household_id').equals(hid).toArray()
  const household = await db.households.get(hid)
  return {
    app: 'happyhome',
    version: 1,
    exported_at: new Date().toISOString(),
    household: { name: household?.name ?? 'Foyer' },
    locations: await by<Location>(db.locations),
    products: await by<Product>(db.products),
    items: await by<Item>(db.items),
    shopping_items: await by<ShoppingItem>(db.shopping_items),
    events: await by<HHEvent>(db.events),
  }
}

function download(name: string, content: string, type: string) {
  const blob = new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

async function share(name: string, content: string, type: string) {
  const file = new File([content], name, { type })
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean }
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  download(name, content, type)
}

const stamp = () => new Date().toISOString().slice(0, 10)

export async function exportJson() {
  const data = await buildBackup()
  await share(`happyhome-${stamp()}.json`, JSON.stringify(data, null, 2), 'application/json')
  await setMeta('last-export', new Date().toISOString())
}

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v)
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(data: Backup): string {
  const products = new Map(data.products.map((p) => [p.id, p]))
  const locations = new Map(data.locations.map((l) => [l.id, l.name]))
  const header = ['Produit', 'Marque', 'Catégorie', 'Lieu', 'Quantité', 'Unité', 'Péremption', 'Entamé le']
  const lines = data.items
    .filter((i) => !i.deleted_at && !i.finished_at)
    .map((i) => {
      const p = products.get(i.product_id)
      return [
        p?.name,
        p?.brand,
        p?.category,
        i.location_id ? locations.get(i.location_id) : '',
        i.unit === GAUGE_UNIT ? FILL_LABELS[(i.fill_level ?? 3) as 1 | 2 | 3] : i.qty,
        i.unit === GAUGE_UNIT ? '' : i.unit,
        i.expires_on,
        i.opened_on,
      ]
        .map(csvCell)
        .join(';')
    })
  return '﻿' + [header.join(';'), ...lines].join('\n')
}

export async function exportCsv() {
  const data = await buildBackup()
  await share(`happyhome-stock-${stamp()}.csv`, toCsv(data), 'text/csv')
  await setMeta('last-export', new Date().toISOString())
}

export function parseBackup(text: string): Backup {
  const data = JSON.parse(text) as Backup
  if (data.app !== 'happyhome' || !Array.isArray(data.products) || !Array.isArray(data.items)) {
    throw new Error("Ce fichier n'est pas une sauvegarde HappyHome.")
  }
  return data
}

/** Fusionne une sauvegarde dans le foyer actuel, sans doublons (par identifiant). */
export async function importBackup(data: Backup) {
  const hid = getSession().householdId!
  const re = <T extends { household_id: string }>(rows: T[] = []) => rows.map((r) => ({ ...r, household_id: hid }))
  const locations = re(data.locations)
  const products = re(data.products)
  const items = re(data.items)
  const shopping = re(data.shopping_items)
  const events = re(data.events)
  await db.transaction('rw', [db.locations, db.products, db.items, db.shopping_items, db.events, db.outbox], async () => {
    // Les lieux existants du même nom sont réutilisés.
    const existing = await db.locations.where('household_id').equals(hid).toArray()
    const remap = new Map<string, string>()
    for (const l of locations) {
      const twin = existing.find((e) => e.name.toLowerCase() === l.name.toLowerCase() && e.id !== l.id)
      if (twin) remap.set(l.id, twin.id)
      else {
        await db.locations.put(l)
        await queueUpsert('locations', l.id)
      }
    }
    for (const p of products) {
      await db.products.put(p)
      await queueUpsert('products', p.id)
    }
    for (const i of items) {
      if (i.location_id && remap.has(i.location_id)) i.location_id = remap.get(i.location_id)!
      await db.items.put(i)
      await queueUpsert('items', i.id)
    }
    for (const s of shopping) {
      await db.shopping_items.put(s)
      await queueUpsert('shopping_items', s.id)
    }
    const me = getSession().userId!
    for (const e of events) {
      const known = await db.events.get(e.id)
      if (known) continue
      // Le serveur n'accepte que les événements à notre nom : on garde l'auteur d'origine dans le détail.
      const row = { ...e, payload: { ...(e.payload ?? {}), imported_from: e.actor_id }, actor_id: getSession().demo ? e.actor_id : me }
      await db.events.put(row)
      await queueEvent(row.id)
    }
  })
  scheduleFlush()
  return { products: products.length, items: items.length, shopping: shopping.length }
}
