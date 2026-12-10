import { db, setMeta } from './db'
import { DEMO_USER } from './session'
import { localDay, shiftDay } from './rules'
import type { HHEvent, Item, Location, Product, ShoppingItem } from './types'

const COLOC = '00000000-0000-4000-8000-0000000c010c'

/** Remplit un foyer d'exemple, local uniquement. */
export async function seedDemo(): Promise<string> {
  const hid = crypto.randomUUID()
  const now = new Date().toISOString()
  const today = localDay()
  await db.households.put({
    id: hid,
    name: 'Notre coloc',
    invite_code: 'DEMO42',
    aisle_order: null,
    created_by: DEMO_USER,
    created_at: now,
    updated_at: now,
  })
  await db.members.bulkPut([
    { household_id: hid, user_id: DEMO_USER, display_name: 'Toi', avatar_color: '#B69CFF', theme: 'nuit', joined_at: now, updated_at: now },
    { household_id: hid, user_id: COLOC, display_name: 'Coloc', avatar_color: '#7FE0BE', theme: 'brume', joined_at: now, updated_at: now },
  ])
  const locs: Location[] = [
    ['Frigo', 'frigo'],
    ['Congélateur', 'congelateur'],
    ['Placards', 'placards'],
    ['Ménage', 'menage'],
  ].map(([name, kind], sort) => ({
    id: crypto.randomUUID(),
    household_id: hid,
    name,
    kind,
    sort,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  }))
  await db.locations.bulkPut(locs)
  const loc = (k: string) => locs.find((l) => l.kind === k)!.id

  const rows: [string, string, string, string, number | null, number | null, number | null, number | null, boolean][] = [
    // nom, catégorie, unité, lieu, qté, jauge, péremption (jours), entamé (jours), toujours en stock
    ['Poulet émincé', 'Viandes et poissons', 'paquet', 'frigo', 1, null, -1, null, false],
    ['Lait demi-écrémé', 'Frais', 'pièce', 'frigo', 2, null, 1, null, true],
    ['Yaourts nature', 'Frais', 'pièce', 'frigo', 4, null, 2, null, false],
    ['Beurre doux', 'Frais', 'pièce', 'frigo', 1, null, 24, null, true],
    ['Œufs', 'Frais', 'pièce', 'frigo', 6, null, 12, null, true],
    ['Comté', 'Frais', 'pièce', 'frigo', 1, null, 15, 3, false],
    ['Tomates', 'Fruits et légumes', 'pièce', 'frigo', 4, null, 4, null, false],
    ['Petits pois', 'Surgelés', 'paquet', 'congelateur', 1, null, 160, null, false],
    ['Pizza margherita', 'Surgelés', 'pièce', 'congelateur', 2, null, 90, null, false],
    ['Pâtes', 'Épicerie', 'paquet', 'placards', 3, null, 300, null, true],
    ['Riz basmati', 'Épicerie', 'paquet', 'placards', 1, null, 280, null, true],
    ['Pain de mie', 'Épicerie', 'paquet', 'placards', 1, null, 5, 6, false],
    ["Huile d'olive", 'Épicerie', 'jauge', 'placards', null, 2, null, null, true],
    ['Café moulu', 'Boissons', 'paquet', 'placards', 1, null, 120, 10, true],
    ['Liquide vaisselle', 'Entretien', 'jauge', 'menage', null, 1, null, null, true],
    ['Lessive', 'Entretien', 'jauge', 'menage', null, 3, null, null, true],
    ['Éponges', 'Entretien', 'pièce', 'menage', 3, null, null, null, false],
  ]
  const products: Product[] = []
  const items: Item[] = []
  rows.forEach(([name, category, unit, k, qty, fill, exp, opened, always], i) => {
    const p: Product = {
      id: crypto.randomUUID(),
      household_id: hid,
      barcode: null,
      name,
      brand: null,
      category,
      default_unit: unit,
      always_in_stock: always,
      min_qty: 1,
      image_url: null,
      created_by: i % 2 ? COLOC : DEMO_USER,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    }
    products.push(p)
    items.push({
      id: crypto.randomUUID(),
      household_id: hid,
      product_id: p.id,
      location_id: loc(k),
      qty,
      unit,
      fill_level: fill as Item['fill_level'],
      expires_on: exp == null ? null : shiftDay(today, exp),
      opened_on: opened == null ? null : shiftDay(today, -opened),
      finished_at: null,
      added_by: i % 2 ? COLOC : DEMO_USER,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    })
  })
  // Un produit fini, pour avoir une ligne en courses.
  const pq: Product = { ...products[0], id: crypto.randomUUID(), name: 'Papier toilette', category: 'Hygiène', default_unit: 'paquet', always_in_stock: true }
  products.push(pq)
  await db.products.bulkPut(products)
  await db.items.bulkPut(items)

  const shop = (label: string, category: string, status: ShoppingItem['status'], source: ShoppingItem['source'], product_id: string | null = null): ShoppingItem => ({
    id: crypto.randomUUID(),
    household_id: hid,
    product_id,
    label,
    qty: null,
    unit: null,
    category,
    status,
    source,
    added_by: DEMO_USER,
    checked_by: null,
    checked_at: null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  })
  await db.shopping_items.bulkPut([
    shop('Papier toilette', 'Hygiène', 'to_buy', 'auto', pq.id),
    shop('Œufs', 'Frais', 'to_buy', 'manual'),
    shop('Beurre doux', 'Frais', 'to_buy', 'manual'),
    shop('Bananes', 'Fruits et légumes', 'to_buy', 'manual'),
    shop('Ampoules E27', 'Autre', 'to_buy', 'manual'),
    shop('Sacs poubelle', 'Entretien', 'to_buy', 'manual'),
    shop('Dentifrice', 'Hygiène', 'to_buy', 'manual'),
    shop('Moutarde', 'Épicerie', 'suggested', 'suggested'),
  ])

  // Historique : 12 jours d'affilée.
  const events: HHEvent[] = []
  for (let d = 11; d >= 0; d--) {
    const at = new Date(Date.now() - d * 86_400_000 - 3_600_000 * (d % 5)).toISOString()
    const p = products[d % products.length]
    events.push({
      id: crypto.randomUUID(),
      household_id: hid,
      actor_id: d % 2 ? COLOC : DEMO_USER,
      type: d % 3 ? 'consumed' : 'added',
      item_id: null,
      product_id: p.id,
      label: p.name,
      delta: d % 3 ? -1 : 1,
      payload: d === 4 ? { scanned: true } : null,
      created_at: at,
    })
  }
  events.push({
    id: crypto.randomUUID(),
    household_id: hid,
    actor_id: COLOC,
    type: 'finished',
    item_id: null,
    product_id: pq.id,
    label: 'Papier toilette',
    delta: null,
    payload: null,
    created_at: new Date(Date.now() - 2 * 3_600_000).toISOString(),
  })
  await db.events.bulkPut(events)
  await setMeta('demo-household', hid)
  await setMeta('starter-done', true)
  return hid
}
