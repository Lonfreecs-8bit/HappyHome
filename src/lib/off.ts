import { db, type OffCacheRow } from './db'
import { categoryFromOff } from './catalog'

export interface OffResult {
  found: boolean
  name: string
  brand: string | null
  image_url: string | null
  category: string
}

function toResult(row: OffCacheRow): OffResult {
  return {
    found: row.found,
    name: row.name ?? '',
    brand: row.brand ?? null,
    image_url: row.image_url ?? null,
    category: categoryFromOff(row.tags, row.name),
  }
}

/** Cherche un code-barres sur Open Food Facts (avec cache local). null = hors-ligne. */
export async function lookupBarcode(code: string): Promise<OffResult | null> {
  const cached = await db.off_cache.get(code)
  if (cached) return toResult(cached)
  if (!navigator.onLine) return null
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 6000)
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name_fr,product_name,generic_name_fr,brands,categories_tags,image_front_small_url`,
      { signal: ctrl.signal },
    )
    clearTimeout(timer)
    if (!res.ok && res.status !== 404) return null
    const json = (await res.json()) as {
      status?: number
      product?: { product_name_fr?: string; product_name?: string; generic_name_fr?: string; brands?: string; categories_tags?: string[]; image_front_small_url?: string }
    }
    const p = json.product
    const row: OffCacheRow = {
      barcode: code,
      found: json.status === 1 && Boolean(p),
      name: (p?.product_name_fr || p?.product_name || p?.generic_name_fr || '').trim(),
      brand: p?.brands?.split(',')[0]?.trim() || undefined,
      image_url: p?.image_front_small_url,
      tags: p?.categories_tags ?? [],
      fetched_at: new Date().toISOString(),
    }
    await db.off_cache.put(row)
    return toResult(row)
  } catch {
    return null
  }
}
