import { db } from './db'
import { getSession } from './session'
import { queueAdjust, queueEvent, queueUpsert, scheduleFlush } from './sync'
import { GAUGE_UNIT, defaultLocationKind, type StarterProduct } from './catalog'
import { localDay, restockAction } from './rules'
import type { EventType, FillLevel, HHEvent, Household, Item, Location, Member, Product, ShoppingItem } from './types'

const now = () => new Date().toISOString()
const uuid = () => crypto.randomUUID()

function ctx() {
  const s = getSession()
  if (!s.householdId || !s.userId) throw new Error('Aucun foyer actif.')
  return { hid: s.householdId, me: s.userId }
}

const TX_TABLES = () => [db.items, db.products, db.shopping_items, db.events, db.outbox, db.locations, db.households, db.members]

async function logEvent(
  type: EventType,
  data: { item_id?: string | null; product_id?: string | null; label?: string | null; delta?: number | null; payload?: Record<string, unknown> | null },
) {
  const { hid, me } = ctx()
  const ev: HHEvent = {
    id: uuid(),
    household_id: hid,
    actor_id: me,
    type,
    item_id: data.item_id ?? null,
    product_id: data.product_id ?? null,
    label: data.label ?? null,
    delta: data.delta ?? null,
    payload: data.payload ?? null,
    created_at: now(),
  }
  await db.events.put(ev)
  await queueEvent(ev.id)
}

/** Ajoute aux courses ce qui doit l'être après un changement de stock. */
async function checkRestock(productId: string) {
  const product = await db.products.get(productId)
  if (!product) return
  const items = await db.items.where('product_id').equals(productId).toArray()
  const shopping = await db.shopping_items.where('product_id').equals(productId).toArray()
  const action = restockAction(product, items, shopping)
  if (!action) return
  const { hid, me } = ctx()
  const row: ShoppingItem = {
    id: uuid(),
    household_id: hid,
    product_id: product.id,
    label: product.name,
    qty: null,
    unit: null,
    category: product.category,
    status: action === 'auto' ? 'to_buy' : 'suggested',
    source: action === 'auto' ? 'auto' : 'suggested',
    added_by: me,
    checked_by: null,
    checked_at: null,
    created_at: now(),
    updated_at: now(),
    deleted_at: null,
  }
  await db.shopping_items.put(row)
  await queueUpsert('shopping_items', row.id)
  if (action === 'auto') await logEvent('shop_added', { product_id: product.id, label: product.name, payload: { auto: true } })
}

async function run<T>(fn: () => Promise<T>): Promise<T> {
  const result = await db.transaction('rw', TX_TABLES(), fn)
  scheduleFlush()
  return result
}

// ───────────── Produits ─────────────

export interface ProductInput {
  name: string
  barcode?: string | null
  brand?: string | null
  category: string
  default_unit: string
  image_url?: string | null
  always_in_stock?: boolean
  min_qty?: number
}

export async function findProduct(input: { barcode?: string | null; name?: string }) {
  const { hid } = ctx()
  if (input.barcode) {
    const byCode = await db.products.where('barcode').equals(input.barcode).filter((p) => p.household_id === hid && !p.deleted_at).first()
    if (byCode) return byCode
  }
  if (input.name) {
    const n = input.name.trim().toLowerCase()
    return db.products.where('household_id').equals(hid).filter((p) => !p.deleted_at && p.name.trim().toLowerCase() === n).first()
  }
  return undefined
}

async function ensureProductInTx(input: ProductInput): Promise<Product> {
  const existing = await findProduct(input)
  if (existing) {
    if (input.barcode && !existing.barcode) {
      existing.barcode = input.barcode
      existing.updated_at = now()
      await db.products.put(existing)
      await queueUpsert('products', existing.id)
    }
    return existing
  }
  const { hid, me } = ctx()
  const p: Product = {
    id: uuid(),
    household_id: hid,
    barcode: input.barcode ?? null,
    name: input.name.trim(),
    brand: input.brand ?? null,
    category: input.category,
    default_unit: input.default_unit,
    always_in_stock: input.always_in_stock ?? false,
    min_qty: input.min_qty ?? 1,
    image_url: input.image_url ?? null,
    created_by: me,
    created_at: now(),
    updated_at: now(),
    deleted_at: null,
  }
  await db.products.put(p)
  await queueUpsert('products', p.id)
  return p
}

export function updateProduct(product: Product, patch: Partial<Product>) {
  return run(async () => {
    const next = { ...product, ...patch, updated_at: now() }
    await db.products.put(next)
    await queueUpsert('products', next.id)
    await logEvent('edited', { product_id: product.id, label: next.name, payload: { fields: Object.keys(patch) } })
    if ('always_in_stock' in patch || 'min_qty' in patch) await checkRestock(product.id)
  })
}

// ───────────── Stock ─────────────

export interface AddItemInput {
  product: ProductInput
  location_id: string
  qty: number | null
  unit: string
  fill_level?: FillLevel | null
  expires_on?: string | null
  scanned?: boolean
}

export function addItem(input: AddItemInput) {
  return run(async () => {
    const product = await ensureProductInTx(input.product)
    const { hid, me } = ctx()
    const gauge = input.unit === GAUGE_UNIT
    const item: Item = {
      id: uuid(),
      household_id: hid,
      product_id: product.id,
      location_id: input.location_id,
      qty: gauge ? null : input.qty ?? 1,
      unit: input.unit,
      fill_level: gauge ? (input.fill_level ?? 3) : null,
      expires_on: input.expires_on || null,
      opened_on: null,
      finished_at: null,
      added_by: me,
      created_at: now(),
      updated_at: now(),
      deleted_at: null,
    }
    await db.items.put(item)
    await queueUpsert('items', item.id)
    await logEvent('added', {
      item_id: item.id,
      product_id: product.id,
      label: product.name,
      delta: item.qty,
      payload: { scanned: Boolean(input.scanned), location_id: input.location_id },
    })
    // Un produit rangé enlève sa suggestion « à racheter ».
    const open = await db.shopping_items.where('product_id').equals(product.id).filter((s) => s.status === 'suggested' && !s.deleted_at).toArray()
    for (const s of open) {
      await db.shopping_items.put({ ...s, status: 'dismissed', updated_at: now() })
      await queueUpsert('shopping_items', s.id)
    }
    return item
  })
}

async function putItem(item: Item) {
  item.updated_at = now()
  await db.items.put(item)
  await queueUpsert('items', item.id)
}

/** −1 / +1. Renvoie une fonction d'annulation. */
export async function adjustItem(item: Item, delta: number) {
  const before = item.qty ?? 0
  const after = Math.max(0, before + delta)
  const real = after - before
  if (real === 0) return null
  const product = await db.products.get(item.product_id)
  await run(async () => {
    const fresh = (await db.items.get(item.id))!
    fresh.qty = Math.max(0, (fresh.qty ?? 0) + real)
    fresh.updated_at = now()
    if (fresh.qty === 0) fresh.finished_at = now()
    await db.items.put(fresh)
    await queueAdjust(item.id, real)
    if (fresh.qty === 0) await queueUpsert('items', item.id)
    await logEvent(fresh.qty === 0 ? 'finished' : real < 0 ? 'consumed' : 'added', {
      item_id: item.id,
      product_id: item.product_id,
      label: product?.name,
      delta: real,
    })
    await checkRestock(item.product_id)
  })
  return () => restoreSnapshot(item)
}

export async function setFill(item: Item, level: FillLevel | 0) {
  const product = await db.products.get(item.product_id)
  await run(async () => {
    const fresh = (await db.items.get(item.id))!
    if (level === 0) {
      fresh.finished_at = now()
    } else {
      fresh.fill_level = level
    }
    await putItem(fresh)
    await logEvent(level === 0 ? 'finished' : 'consumed', { item_id: item.id, product_id: item.product_id, label: product?.name, payload: { fill_level: level } })
    await checkRestock(item.product_id)
  })
  return () => restoreSnapshot(item)
}

export async function finishItem(item: Item) {
  const product = await db.products.get(item.product_id)
  await run(async () => {
    const fresh = (await db.items.get(item.id))!
    fresh.finished_at = now()
    await putItem(fresh)
    await logEvent('finished', { item_id: item.id, product_id: item.product_id, label: product?.name })
    await checkRestock(item.product_id)
  })
  return () => restoreSnapshot(item)
}

/** Remet un article dans l'état d'avant (annuler). */
async function restoreSnapshot(snapshot: Item) {
  const product = await db.products.get(snapshot.product_id)
  await run(async () => {
    await putItem({ ...snapshot })
    await logEvent('restored', { item_id: snapshot.id, product_id: snapshot.product_id, label: product?.name })
    // Si l'annulation rend la ligne de courses auto inutile, on la retire.
    const auto = await db.shopping_items
      .where('product_id')
      .equals(snapshot.product_id)
      .filter((s) => ['to_buy', 'suggested'].includes(s.status) && s.source !== 'manual' && !s.deleted_at)
      .toArray()
    const recent = auto.filter((s) => Date.now() - new Date(s.created_at).getTime() < 60_000)
    for (const s of recent) {
      await db.shopping_items.put({ ...s, deleted_at: now(), updated_at: now() })
      await queueUpsert('shopping_items', s.id)
    }
  })
}

export function openItem(item: Item) {
  return run(async () => {
    const product = await db.products.get(item.product_id)
    const fresh = (await db.items.get(item.id))!
    fresh.opened_on = localDay()
    await putItem(fresh)
    await logEvent('opened', { item_id: item.id, product_id: item.product_id, label: product?.name })
  })
}

export function updateItem(item: Item, patch: Partial<Item>) {
  return run(async () => {
    const product = await db.products.get(item.product_id)
    const fresh = { ...(await db.items.get(item.id))!, ...patch }
    await putItem(fresh)
    const moved = 'location_id' in patch && patch.location_id !== item.location_id
    await logEvent(moved ? 'moved' : 'edited', {
      item_id: item.id,
      product_id: item.product_id,
      label: product?.name,
      payload: moved ? { from: item.location_id, to: patch.location_id } : { fields: Object.keys(patch) },
    })
    if ('qty' in patch || 'fill_level' in patch) await checkRestock(item.product_id)
  })
}

export async function deleteItem(item: Item) {
  const product = await db.products.get(item.product_id)
  await run(async () => {
    const fresh = (await db.items.get(item.id))!
    fresh.deleted_at = now()
    await putItem(fresh)
    await logEvent('deleted', { item_id: item.id, product_id: item.product_id, label: product?.name })
  })
  return () => restoreItem(item)
}

export function restoreItem(item: Item) {
  return run(async () => {
    const product = await db.products.get(item.product_id)
    const fresh = (await db.items.get(item.id))!
    fresh.deleted_at = null
    await putItem(fresh)
    await logEvent('restored', { item_id: item.id, product_id: item.product_id, label: product?.name })
  })
}

export function deleteProduct(product: Product) {
  return run(async () => {
    await db.products.put({ ...product, deleted_at: now(), updated_at: now() })
    await queueUpsert('products', product.id)
    const items = await db.items.where('product_id').equals(product.id).filter((i) => !i.deleted_at).toArray()
    for (const it of items) await putItem({ ...it, deleted_at: now() })
    await logEvent('deleted', { product_id: product.id, label: product.name })
  })
}

export function restoreProduct(product: Product) {
  return run(async () => {
    await db.products.put({ ...product, deleted_at: null, updated_at: now() })
    await queueUpsert('products', product.id)
    await logEvent('restored', { product_id: product.id, label: product.name })
  })
}

// ───────────── Courses ─────────────

export function addShopping(input: { label: string; category: string; product_id?: string | null; qty?: number | null }) {
  return run(async () => {
    const { hid, me } = ctx()
    const row: ShoppingItem = {
      id: uuid(),
      household_id: hid,
      product_id: input.product_id ?? null,
      label: input.label.trim(),
      qty: input.qty ?? null,
      unit: null,
      category: input.category,
      status: 'to_buy',
      source: 'manual',
      added_by: me,
      checked_by: null,
      checked_at: null,
      created_at: now(),
      updated_at: now(),
      deleted_at: null,
    }
    await db.shopping_items.put(row)
    await queueUpsert('shopping_items', row.id)
    await logEvent('shop_added', { product_id: row.product_id, label: row.label })
    return row
  })
}

async function putShopping(row: ShoppingItem) {
  row.updated_at = now()
  await db.shopping_items.put(row)
  await queueUpsert('shopping_items', row.id)
}

export function acceptSuggestion(row: ShoppingItem) {
  return run(async () => {
    await putShopping({ ...row, status: 'to_buy' })
    await logEvent('shop_added', { product_id: row.product_id, label: row.label })
  })
}

export function dismissSuggestion(row: ShoppingItem) {
  return run(() => putShopping({ ...row, status: 'dismissed' }))
}

export function toggleCart(row: ShoppingItem) {
  const { me } = ctx()
  const inCart = row.status !== 'in_cart'
  return run(async () => {
    await putShopping({ ...row, status: inCart ? 'in_cart' : 'to_buy', checked_by: inCart ? me : null, checked_at: inCart ? now() : null })
    if (inCart) await logEvent('bought', { product_id: row.product_id, label: row.label })
  })
}

export function updateShopping(row: ShoppingItem, patch: Partial<ShoppingItem>) {
  return run(() => putShopping({ ...row, ...patch }))
}

export async function removeShopping(row: ShoppingItem) {
  await run(() => putShopping({ ...row, deleted_at: now() }))
  return () => run(() => putShopping({ ...row, deleted_at: null }))
}

export interface StoreLine {
  row: ShoppingItem
  store: boolean
  location_id: string
  qty: number | null
  unit: string
  expires_on: string | null
  category: string
}

/** Range les courses cochées dans le stock. */
export function storeShopping(lines: StoreLine[]) {
  return run(async () => {
    const { hid, me } = ctx()
    let stored = 0
    for (const l of lines) {
      if (l.store) {
        const existing = l.row.product_id ? await db.products.get(l.row.product_id) : undefined
        const product = existing && !existing.deleted_at
          ? existing
          : await ensureProductInTx({ name: l.row.label, category: l.category, default_unit: l.unit })
        const gauge = l.unit === GAUGE_UNIT
        const item: Item = {
          id: uuid(),
          household_id: hid,
          product_id: product.id,
          location_id: l.location_id,
          qty: gauge ? null : l.qty ?? 1,
          unit: l.unit,
          fill_level: gauge ? 3 : null,
          expires_on: l.expires_on || null,
          opened_on: null,
          finished_at: null,
          added_by: me,
          created_at: now(),
          updated_at: now(),
          deleted_at: null,
        }
        await db.items.put(item)
        await queueUpsert('items', item.id)
        await logEvent('added', { item_id: item.id, product_id: product.id, label: product.name, delta: item.qty, payload: { from_shopping: true } })
        stored++
      }
      await putShopping({ ...l.row, status: 'done' })
    }
    await logEvent('stored', { label: `${stored} produit${stored > 1 ? 's' : ''}`, delta: stored })
    return stored
  })
}

// ───────────── Foyer, lieux, profil ─────────────

export function updateHousehold(h: Household, patch: Partial<Household>) {
  return run(async () => {
    await db.households.put({ ...h, ...patch, updated_at: now() })
    await queueUpsert('households', h.id)
  })
}

export function updateMember(m: Member, patch: Partial<Member>) {
  return run(async () => {
    await db.members.put({ ...m, ...patch, updated_at: now() })
    await queueUpsert('members', m.user_id)
  })
}

export function saveLocation(loc: Partial<Location> & { name: string }) {
  return run(async () => {
    const { hid } = ctx()
    const count = await db.locations.where('household_id').equals(hid).count()
    const row: Location = {
      id: loc.id ?? uuid(),
      household_id: hid,
      name: loc.name.trim(),
      kind: loc.kind ?? 'autre',
      sort: loc.sort ?? count,
      created_at: loc.created_at ?? now(),
      updated_at: now(),
      deleted_at: loc.deleted_at ?? null,
    }
    await db.locations.put(row)
    await queueUpsert('locations', row.id)
  })
}

/** Assistant de démarrage : range d'un coup les produits courants cochés. */
export function addStarterProducts(picks: StarterProduct[], locations: Location[]) {
  return run(async () => {
    const { hid, me } = ctx()
    const byKind = (k: string) => locations.find((l) => l.kind === k) ?? locations[0]
    for (const s of picks) {
      const product = await ensureProductInTx({
        name: s.name,
        category: s.category,
        default_unit: s.unit,
        always_in_stock: Boolean(s.alwaysInStock),
        min_qty: 1,
      })
      const gauge = s.unit === GAUGE_UNIT
      const item: Item = {
        id: uuid(),
        household_id: hid,
        product_id: product.id,
        location_id: byKind(defaultLocationKind(s.category))?.id ?? null,
        qty: gauge ? null : 1,
        unit: s.unit,
        fill_level: gauge ? 3 : null,
        expires_on: null,
        opened_on: null,
        finished_at: null,
        added_by: me,
        created_at: now(),
        updated_at: now(),
        deleted_at: null,
      }
      await db.items.put(item)
      await queueUpsert('items', item.id)
    }
    await logEvent('added', { label: `${picks.length} produits courants`, delta: picks.length, payload: { starter: true } })
  })
}
