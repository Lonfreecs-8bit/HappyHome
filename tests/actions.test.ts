import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/lib/db'
import { patchSession } from '../src/lib/session'
import { addItem, adjustItem, finishItem, storeShopping, toggleCart } from '../src/lib/actions'
import { buildBackup, importBackup, toCsv } from '../src/lib/backup'

const HID = '11111111-1111-4111-8111-111111111111'
const ME = '22222222-2222-4222-8222-222222222222'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  patchSession({ householdId: HID, userId: ME, demo: true, phase: 'ready' })
  await db.locations.put({ id: 'frigo', household_id: HID, name: 'Frigo', kind: 'frigo', sort: 0, created_at: '', updated_at: '', deleted_at: null })
})

describe('actions locales', () => {
  it('ajoute, consomme, finit et remplit les courses', async () => {
    const it1 = await addItem({ product: { name: 'Lait', category: 'Frais', default_unit: 'pièce', always_in_stock: true }, location_id: 'frigo', qty: 2, unit: 'pièce' })
    expect((await db.items.get(it1.id))?.qty).toBe(2)
    await adjustItem(it1, -1)
    expect((await db.items.get(it1.id))?.qty).toBe(1)
    // seuil 1 : pas encore en courses
    expect(await db.shopping_items.count()).toBe(0)
    await finishItem((await db.items.get(it1.id))!)
    const shop = await db.shopping_items.toArray()
    expect(shop).toHaveLength(1)
    expect(shop[0].status).toBe('to_buy')
    expect(shop[0].source).toBe('auto')
    // le −1 d'une ligne déjà en attente d'envoi complet n'ajoute pas de delta
    expect((await db.outbox.toArray()).filter((o) => o.kind === 'adjust')).toHaveLength(0)
    const types = (await db.events.toArray()).map((e) => e.type).sort()
    expect(types).toEqual(['added', 'consumed', 'finished', 'shop_added'])
  })

  it('annuler remet la quantité', async () => {
    const it1 = await addItem({ product: { name: 'Yaourts', category: 'Frais', default_unit: 'pièce' }, location_id: 'frigo', qty: 4, unit: 'pièce' })
    const undo = await adjustItem(it1, -1)
    await undo!()
    expect((await db.items.get(it1.id))?.qty).toBe(4)
  })

  it('range les courses cochées', async () => {
    await db.shopping_items.put({ id: 's1', household_id: HID, product_id: null, label: 'Bananes', qty: 6, unit: null, category: 'Fruits et légumes', status: 'to_buy', source: 'manual', added_by: ME, checked_by: null, checked_at: null, created_at: '', updated_at: '', deleted_at: null })
    await toggleCart((await db.shopping_items.get('s1'))!)
    const row = (await db.shopping_items.get('s1'))!
    expect(row.status).toBe('in_cart')
    const n = await storeShopping([{ row, store: true, location_id: 'frigo', qty: 6, unit: 'pièce', expires_on: null, category: 'Fruits et légumes' }])
    expect(n).toBe(1)
    expect((await db.shopping_items.get('s1'))?.status).toBe('done')
    const prod = await db.products.toArray()
    expect(prod[0].name).toBe('Bananes')
    expect((await db.items.toArray())[0].qty).toBe(6)
  })

  it('export puis import sans doublon', async () => {
    await addItem({ product: { name: 'Riz', category: 'Épicerie', default_unit: 'paquet' }, location_id: 'frigo', qty: 1, unit: 'paquet' })
    const backup = await buildBackup()
    expect(toCsv(backup)).toContain('Riz')
    await importBackup(JSON.parse(JSON.stringify(backup)))
    expect(await db.products.count()).toBe(1)
    expect(await db.items.count()).toBe(1)
  })
})
