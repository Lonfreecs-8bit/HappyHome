import type { HHEvent, Item, Product, ShoppingItem } from './types'
import { GAUGE_UNIT } from './catalog'

const DAY = 86_400_000

/** Date locale au format AAAA-MM-JJ. */
export function localDay(d: Date | string | number = new Date()): string {
  const x = new Date(d)
  const y = x.getFullYear()
  const m = String(x.getMonth() + 1).padStart(2, '0')
  const day = String(x.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Nombre de jours entre aujourd'hui et une date AAAA-MM-JJ (négatif = passé). */
export function daysUntil(isoDay: string, today = localDay()): number {
  const [y1, m1, d1] = today.split('-').map(Number)
  const [y2, m2, d2] = isoDay.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / DAY)
}

export type Urgency = 'expired' | 'soon' | 'opened' | 'ok'

export const SOON_DAYS = 3
export const OPENED_DAYS = 5

export function itemUrgency(item: Pick<Item, 'expires_on' | 'opened_on'>, today = localDay()): Urgency {
  if (item.expires_on) {
    const d = daysUntil(item.expires_on, today)
    if (d < 0) return 'expired'
    if (d <= SOON_DAYS) return 'soon'
  }
  if (item.opened_on && -daysUntil(item.opened_on, today) >= OPENED_DAYS) return 'opened'
  return 'ok'
}

const URGENCY_RANK: Record<Urgency, number> = { expired: 0, soon: 1, opened: 2, ok: 3 }

export function urgencyRank(u: Urgency) {
  return URGENCY_RANK[u]
}

/** Phrase courte pour une date de péremption ou d'ouverture. */
export function urgencyText(item: Pick<Item, 'expires_on' | 'opened_on'>, today = localDay()): string {
  if (item.expires_on) {
    const d = daysUntil(item.expires_on, today)
    if (d < -1) return `périmé depuis ${-d} jours`
    if (d === -1) return 'périmé hier'
    if (d === 0) return "périme aujourd'hui"
    if (d === 1) return 'demain'
    if (d <= 30) return `dans ${d} jours`
  }
  if (item.opened_on) {
    const o = -daysUntil(item.opened_on, today)
    if (o === 0) return "entamé aujourd'hui"
    if (o === 1) return 'entamé hier'
    return `entamé il y a ${o} jours`
  }
  if (item.expires_on) return `jusqu'au ${formatDay(item.expires_on)}`
  return ''
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

export function formatDay(isoDay: string): string {
  const [, m, d] = isoDay.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]}`
}

export function isGauge(item: Pick<Item, 'unit'>) {
  return item.unit === GAUGE_UNIT
}

/** Un article compte comme « présent » s'il lui reste quelque chose. */
export function isPresent(item: Item): boolean {
  if (item.deleted_at || item.finished_at) return false
  if (isGauge(item)) return (item.fill_level ?? 0) > 0
  return (item.qty ?? 0) > 0
}

export interface StockSummary {
  count: number
  qty: number
  lowestFill: number | null
  hasGauge: boolean
}

export function summarize(items: Item[]): StockSummary {
  const present = items.filter(isPresent)
  let qty = 0
  let lowestFill: number | null = null
  let hasGauge = false
  for (const it of present) {
    if (isGauge(it)) {
      hasGauge = true
      lowestFill = lowestFill == null ? it.fill_level : Math.min(lowestFill, it.fill_level ?? 0)
    } else qty += it.qty ?? 0
  }
  return { count: present.length, qty, lowestFill, hasGauge }
}

/** Le produit doit-il être racheté ? */
export function needsRestock(product: Product, items: Item[]): boolean {
  const s = summarize(items.filter((i) => i.product_id === product.id))
  if (s.count === 0) return true
  if (!product.always_in_stock) return false
  if (s.hasGauge && s.qty === 0) return (s.lowestFill ?? 0) <= 1
  return s.qty < (product.min_qty || 1)
}

/** Ce qu'il faut faire côté courses après un changement de stock. */
export function restockAction(
  product: Product,
  items: Item[],
  shopping: ShoppingItem[],
): 'auto' | 'suggest' | null {
  const open = shopping.some(
    (s) => s.product_id === product.id && !s.deleted_at && ['suggested', 'to_buy', 'in_cart'].includes(s.status),
  )
  if (open || product.deleted_at) return null
  if (!needsRestock(product, items)) return null
  if (product.always_in_stock) return 'auto'
  return 'suggest'
}

/** Jours d'affilée avec au moins une action du foyer (aujourd'hui ou hier compris). */
export function streak(events: Pick<HHEvent, 'created_at'>[], today = localDay()): number {
  const days = new Set(events.map((e) => localDay(e.created_at)))
  let cursor = today
  if (!days.has(cursor)) {
    cursor = shiftDay(today, -1)
    if (!days.has(cursor)) return 0
  }
  let n = 0
  while (days.has(cursor)) {
    n++
    cursor = shiftDay(cursor, -1)
  }
  return n
}

/** Plus longue série jamais atteinte. */
export function bestStreak(events: Pick<HHEvent, 'created_at'>[]): number {
  const days = [...new Set(events.map((e) => localDay(e.created_at)))].sort()
  let best = 0
  let run = 0
  let prev: string | null = null
  for (const d of days) {
    run = prev && shiftDay(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

export function shiftDay(isoDay: string, delta: number): string {
  const [y, m, d] = isoDay.split('-').map(Number)
  const x = new Date(Date.UTC(y, m - 1, d) + delta * DAY)
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}-${String(x.getUTCDate()).padStart(2, '0')}`
}

export interface Health {
  level: 0 | 1 | 2 | 3
  label: string
  detail: string
}

/** Jauge « foyer en forme » : trois crans, pas de chiffre. */
export function householdHealth(
  items: Item[],
  shopping: ShoppingItem[],
  events: Pick<HHEvent, 'created_at'>[],
  today = localDay(),
): Health {
  const present = items.filter(isPresent)
  const expired = present.filter((i) => itemUrgency(i, today) === 'expired').length
  const staleShopping = shopping.filter(
    (s) => !s.deleted_at && s.status === 'to_buy' && -daysUntil(localDay(s.created_at), today) > 7,
  ).length
  const active = streak(events, today) > 0
  const checks = [expired === 0, staleShopping === 0, active]
  const level = checks.filter(Boolean).length as Health['level']
  const label = level === 3 ? 'Au top' : level === 2 ? 'Ça va' : level === 1 ? 'À reprendre' : 'En pause'
  let detail = 'Rien de périmé, courses à jour.'
  if (expired) detail = expired === 1 ? '1 produit périmé à sortir.' : `${expired} produits périmés à sortir.`
  else if (staleShopping) detail = 'Des courses attendent depuis plus d’une semaine.'
  else if (!active) detail = 'Pas de mise à jour depuis 2 jours.'
  return { level, label, detail }
}

export interface Badge {
  id: string
  name: string
  hint: string
  earned: boolean
}

export function badges(events: HHEvent[], memberCount: number): Badge[] {
  const added = events.filter((e) => e.type === 'added')
  const scanned = added.some((e) => e.payload && (e.payload as { scanned?: boolean }).scanned)
  const stored = events.some((e) => e.type === 'stored')
  return [
    { id: 'duo', name: 'Foyer au complet', hint: 'Vous êtes deux dans le foyer.', earned: memberCount >= 2 },
    { id: 'scan', name: 'Premier scan', hint: 'Ranger un produit en scannant son code-barres.', earned: scanned },
    { id: 'tournee', name: 'Première tournée', hint: 'Ranger les courses depuis le mode magasin.', earned: stored },
    { id: 'serie7', name: 'Une semaine', hint: '7 jours d’affilée à tenir le stock à jour.', earned: bestStreak(events) >= 7 },
    { id: 'cinquante', name: 'Cinquante', hint: '50 produits rangés.', earned: added.length >= 50 },
    { id: 'serie30', name: 'Un mois', hint: '30 jours d’affilée.', earned: bestStreak(events) >= 30 },
  ]
}

/** Trie des articles de courses selon l'ordre des rayons. */
export function sortByAisle<T extends { category: string; label: string }>(rows: T[], order: string[]): T[] {
  const rank = (c: string) => {
    const i = order.indexOf(c)
    return i === -1 ? order.length : i
  }
  return [...rows].sort((a, b) => rank(a.category) - rank(b.category) || a.label.localeCompare(b.label, 'fr'))
}
