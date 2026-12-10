import Dexie, { type Table } from 'dexie'
import type { HHEvent, Household, Item, Location, Member, OutboxOp, Product, ShoppingItem } from './types'

export interface MetaRow {
  key: string
  value: unknown
}

export interface OffCacheRow {
  barcode: string
  found: boolean
  name?: string
  brand?: string
  image_url?: string
  tags?: string[]
  fetched_at: string
}

export class HappyDB extends Dexie {
  households!: Table<Household, string>
  members!: Table<Member, [string, string]>
  locations!: Table<Location, string>
  products!: Table<Product, string>
  items!: Table<Item, string>
  shopping_items!: Table<ShoppingItem, string>
  events!: Table<HHEvent, string>
  outbox!: Table<OutboxOp, number>
  meta!: Table<MetaRow, string>
  off_cache!: Table<OffCacheRow, string>

  constructor(name = 'happyhome') {
    super(name)
    this.version(1).stores({
      households: 'id',
      members: '[household_id+user_id], household_id, user_id',
      locations: 'id, household_id',
      products: 'id, household_id, barcode',
      items: 'id, household_id, product_id, location_id',
      shopping_items: 'id, household_id, product_id, status',
      events: 'id, household_id, created_at, item_id, product_id',
      outbox: '++seq, [kind+id]',
      meta: 'key',
      off_cache: 'barcode',
    })
  }
}

export const db = new HappyDB()

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined
}

export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value })
}

export const DATA_TABLES = ['households', 'members', 'locations', 'products', 'items', 'shopping_items', 'events'] as const

export async function wipeLocal() {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.filter((t) => t.name !== 'off_cache').map((t) => t.clear()))
  })
}
