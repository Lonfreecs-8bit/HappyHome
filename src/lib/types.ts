export type ThemeId = 'nuit' | 'braise' | 'brume'

export interface Household {
  id: string
  name: string
  invite_code: string
  aisle_order: string[] | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface Member {
  household_id: string
  user_id: string
  display_name: string
  avatar_color: string
  theme: ThemeId
  joined_at: string
  updated_at: string
}

export interface Location {
  id: string
  household_id: string
  name: string
  kind: string
  sort: number
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export interface Product {
  id: string
  household_id: string
  barcode: string | null
  name: string
  brand: string | null
  category: string
  default_unit: string
  always_in_stock: boolean
  min_qty: number
  image_url: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

/** 3 = plein, 2 = moitié, 1 = presque vide */
export type FillLevel = 1 | 2 | 3

export interface Item {
  id: string
  household_id: string
  product_id: string
  location_id: string | null
  qty: number | null
  unit: string
  fill_level: FillLevel | null
  expires_on: string | null
  opened_on: string | null
  finished_at: string | null
  added_by: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export type ShoppingStatus = 'suggested' | 'to_buy' | 'in_cart' | 'done' | 'dismissed'
export type ShoppingSource = 'auto' | 'suggested' | 'manual'

export interface ShoppingItem {
  id: string
  household_id: string
  product_id: string | null
  label: string
  qty: number | null
  unit: string | null
  category: string
  status: ShoppingStatus
  source: ShoppingSource
  added_by: string | null
  checked_by: string | null
  checked_at: string | null
  created_at: string
  updated_at: string
  deleted_at: string | null
}

export type EventType =
  | 'added'
  | 'consumed'
  | 'finished'
  | 'opened'
  | 'moved'
  | 'edited'
  | 'deleted'
  | 'restored'
  | 'shop_added'
  | 'bought'
  | 'stored'

export interface HHEvent {
  id: string
  household_id: string
  actor_id: string
  type: EventType
  item_id: string | null
  product_id: string | null
  label: string | null
  delta: number | null
  payload: Record<string, unknown> | null
  created_at: string
  synced_at?: string
}

export type SyncTable = 'households' | 'members' | 'locations' | 'products' | 'items' | 'shopping_items' | 'events'

export type OutboxOp =
  | { seq?: number; kind: 'upsert'; table: Exclude<SyncTable, 'events'>; id: string }
  | { seq?: number; kind: 'event'; id: string }
  | { seq?: number; kind: 'adjust'; id: string; delta: number; op_id: string }
