import { describe, expect, it } from 'vitest'
import { daysUntil, householdHealth, itemUrgency, needsRestock, restockAction, shiftDay, sortByAisle, streak, bestStreak, urgencyText } from '../src/lib/rules'
import { categoryFromOff } from '../src/lib/catalog'
import type { Item, Product, ShoppingItem } from '../src/lib/types'

const T = '2026-12-10'
const item = (p: Partial<Item> = {}): Item => ({
  id: crypto.randomUUID(), household_id: 'h', product_id: 'p', location_id: 'l', qty: 1, unit: 'pièce', fill_level: null,
  expires_on: null, opened_on: null, finished_at: null, added_by: 'u', created_at: T, updated_at: T, deleted_at: null, ...p,
})
const product = (p: Partial<Product> = {}): Product => ({
  id: 'p', household_id: 'h', barcode: null, name: 'Lait', brand: null, category: 'Frais', default_unit: 'pièce', always_in_stock: false,
  min_qty: 1, image_url: null, created_by: 'u', created_at: T, updated_at: T, deleted_at: null, ...p,
})
const shop = (p: Partial<ShoppingItem> = {}): ShoppingItem => ({
  id: 's', household_id: 'h', product_id: 'p', label: 'Lait', qty: null, unit: null, category: 'Frais', status: 'to_buy', source: 'auto',
  added_by: 'u', checked_by: null, checked_at: null, created_at: T, updated_at: T, deleted_at: null, ...p,
})

describe('dates', () => {
  it('compte les jours', () => {
    expect(daysUntil('2026-12-11', T)).toBe(1)
    expect(daysUntil('2026-12-09', T)).toBe(-1)
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
  })
  it('classe l’urgence', () => {
    expect(itemUrgency(item({ expires_on: '2026-12-09' }), T)).toBe('expired')
    expect(itemUrgency(item({ expires_on: '2026-12-13' }), T)).toBe('soon')
    expect(itemUrgency(item({ expires_on: '2026-12-20' }), T)).toBe('ok')
    expect(itemUrgency(item({ opened_on: '2026-12-04' }), T)).toBe('opened')
    expect(urgencyText(item({ expires_on: '2026-12-09' }), T)).toBe('périmé hier')
    expect(urgencyText(item({ expires_on: '2026-12-11' }), T)).toBe('demain')
  })
})

describe('courses automatiques', () => {
  it('produit « toujours en stock » sous le seuil : ajout auto', () => {
    const p = product({ always_in_stock: true, min_qty: 2 })
    expect(needsRestock(p, [item({ qty: 1 })])).toBe(true)
    expect(restockAction(p, [item({ qty: 1 })], [])).toBe('auto')
    expect(restockAction(p, [item({ qty: 3 })], [])).toBe(null)
  })
  it('autre produit fini : suggestion', () => {
    const p = product()
    expect(restockAction(p, [item({ finished_at: T })], [])).toBe('suggest')
    expect(restockAction(p, [item({ qty: 1 })], [])).toBe(null)
  })
  it('pas de doublon si déjà dans la liste', () => {
    const p = product({ always_in_stock: true })
    expect(restockAction(p, [], [shop()])).toBe(null)
    expect(restockAction(p, [], [shop({ status: 'done' })])).toBe('auto')
  })
  it('jauge presque vide = à racheter', () => {
    const p = product({ always_in_stock: true, default_unit: 'jauge' })
    expect(needsRestock(p, [item({ unit: 'jauge', qty: null, fill_level: 1 })])).toBe(true)
    expect(needsRestock(p, [item({ unit: 'jauge', qty: null, fill_level: 2 })])).toBe(false)
  })
  it('trie par rayon', () => {
    const rows = [shop({ category: 'Entretien', label: 'B' }), shop({ category: 'Frais', label: 'A' })]
    expect(sortByAisle(rows, ['Frais', 'Entretien']).map((r) => r.label)).toEqual(['A', 'B'])
  })
})

describe('récompenses', () => {
  const at = (d: string) => ({ created_at: `${d}T12:00:00` })
  it('série', () => {
    expect(streak([at('2026-12-10'), at('2026-12-09'), at('2026-12-08')], T)).toBe(3)
    expect(streak([at('2026-12-09'), at('2026-12-08')], T)).toBe(2)
    expect(streak([at('2026-12-07')], T)).toBe(0)
    expect(bestStreak([at('2026-12-01'), at('2026-12-02'), at('2026-12-05')])).toBe(2)
  })
  it('jauge foyer', () => {
    expect(householdHealth([item()], [], [at(T)], T).level).toBe(3)
    expect(householdHealth([item({ expires_on: '2026-12-01' })], [], [at(T)], T).level).toBe(2)
  })
})

describe('Open Food Facts', () => {
  it('déduit la catégorie', () => {
    expect(categoryFromOff(['en:frozen-foods'])).toBe('Surgelés')
    expect(categoryFromOff(['en:dairies', 'en:milks'])).toBe('Frais')
    expect(categoryFromOff(['en:beverages'])).toBe('Boissons')
    expect(categoryFromOff(['en:pastas'])).toBe('Épicerie')
  })
})
