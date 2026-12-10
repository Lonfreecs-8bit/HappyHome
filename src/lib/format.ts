import type { HHEvent, Member } from './types'
import { FILL_LABELS, GAUGE_UNIT } from './catalog'

export function memberName(members: Member[], id: string | null | undefined) {
  if (!id) return 'Quelqu’un'
  return members.find((m) => m.user_id === id)?.display_name || 'Ton coloc'
}

export function describeEvent(e: HHEvent): string {
  const what = e.label ?? 'un produit'
  switch (e.type) {
    case 'added':
      if (e.payload && (e.payload as { starter?: boolean }).starter) return `a rangé ${what}`
      return e.delta && e.delta > 1 ? `a ajouté ${what} ×${e.delta}` : `a ajouté ${what}`
    case 'consumed':
      if (e.payload && 'fill_level' in e.payload) return `a entamé ${what} (${FILL_LABELS[(e.payload.fill_level as 1 | 2 | 3) ?? 2]?.toLowerCase()})`
      return e.delta && e.delta < -1 ? `a pris ${-e.delta} ${what}` : `a pris ${what}`
    case 'finished':
      return `a fini ${what}`
    case 'opened':
      return `a ouvert ${what}`
    case 'moved':
      return `a déplacé ${what}`
    case 'edited':
      return `a modifié ${what}`
    case 'deleted':
      return `a supprimé ${what}`
    case 'restored':
      return `a remis ${what}`
    case 'shop_added':
      return e.payload && (e.payload as { auto?: boolean }).auto ? `${what} ajouté aux courses` : `a ajouté ${what} aux courses`
    case 'bought':
      return `a pris ${what} au magasin`
    case 'stored':
      return `a rangé les courses (${what})`
    default:
      return what
  }
}

/** Les ajouts automatiques n'ont pas d'auteur « actif ». */
export function isPassive(e: HHEvent) {
  return e.type === 'shop_added' && Boolean(e.payload && (e.payload as { auto?: boolean }).auto)
}

export function timeLabel(iso: string) {
  const d = new Date(iso)
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ')
}

export function dayLabel(iso: string) {
  const d = new Date(iso)
  const today = new Date()
  const y = new Date()
  y.setDate(today.getDate() - 1)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  if (same(d, today)) return "Aujourd'hui"
  if (same(d, y)) return 'Hier'
  const s = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function todayLabel() {
  const s = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function qtyLabel(qty: number | null, unit: string, fill: number | null) {
  if (unit === GAUGE_UNIT) return FILL_LABELS[(fill ?? 3) as 1 | 2 | 3]
  const n = qty ?? 0
  const v = Number.isInteger(n) ? String(n) : n.toLocaleString('fr-FR')
  if (unit === 'pièce') return `×${v}`
  if (unit === 'paquet') return `${v} paquet${n > 1 ? 's' : ''}`
  return `${v} ${unit}`
}
