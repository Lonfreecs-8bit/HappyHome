import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from './db'
import { useSession } from './session'
import { CATEGORIES } from './catalog'
import type { HHEvent, Household, Item, Location, Member, Product, ShoppingItem } from './types'

export interface HouseData {
  household: Household | undefined
  members: Member[]
  me: Member | undefined
  locations: Location[]
  products: Map<string, Product>
  productList: Product[]
  items: Item[]
  shopping: ShoppingItem[]
  events: HHEvent[]
  aisleOrder: string[]
}

/** Toutes les données du foyer, lues en local (mise à jour en direct). */
export function useHouse(): HouseData | undefined {
  const { householdId, userId } = useSession()
  return useLiveQuery(async () => {
    if (!householdId) return undefined
    const [household, members, locations, productList, items, shopping, events] = await Promise.all([
      db.households.get(householdId),
      db.members.where('household_id').equals(householdId).toArray(),
      db.locations.where('household_id').equals(householdId).toArray(),
      db.products.where('household_id').equals(householdId).toArray(),
      db.items.where('household_id').equals(householdId).toArray(),
      db.shopping_items.where('household_id').equals(householdId).toArray(),
      db.events.where('household_id').equals(householdId).toArray(),
    ])
    events.sort((a, b) => b.created_at.localeCompare(a.created_at))
    const order = household?.aisle_order?.length ? household.aisle_order : [...CATEGORIES]
    return {
      household,
      members,
      me: members.find((m) => m.user_id === userId),
      locations: locations.filter((l) => !l.deleted_at).sort((a, b) => a.sort - b.sort),
      products: new Map(productList.map((p) => [p.id, p])),
      productList,
      items,
      shopping,
      events,
      aisleOrder: [...order, ...CATEGORIES.filter((c) => !order.includes(c))],
    }
  }, [householdId, userId])
}

export function useMediaQuery(q: string) {
  const [match, setMatch] = useState(() => (typeof window === 'undefined' ? false : window.matchMedia(q).matches))
  useEffect(() => {
    const m = window.matchMedia(q)
    const on = () => setMatch(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [q])
  return match
}

export function useReducedMotion() {
  return useMediaQuery('(prefers-reduced-motion: reduce)')
}
