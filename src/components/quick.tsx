import { toast } from 'sonner'
import { adjustItem, finishItem, setFill } from '../lib/actions'
import { isGauge } from '../lib/rules'
import type { FillLevel, Item, Product } from '../lib/types'

function undoToast(message: string, undo: (() => Promise<unknown>) | null) {
  toast(message, undo ? { action: { label: 'Annuler', onClick: () => void undo() }, duration: 5000 } : { duration: 3000 })
}

/** −1, ou un cran de jauge en moins. */
export async function consumeOne(item: Item, product?: Product) {
  const name = product?.name ?? 'Produit'
  if (isGauge(item)) {
    const next = Math.max(0, (item.fill_level ?? 3) - 1) as FillLevel | 0
    const undo = await setFill(item, next)
    undoToast(next === 0 ? `${name} fini` : `${name} : un cran de moins`, undo)
    return
  }
  const undo = await adjustItem(item, -1)
  const left = (item.qty ?? 0) - 1
  undoToast(left <= 0 ? `${name} fini` : `${name} : il en reste ${left}`, undo)
}

export async function finishOne(item: Item, product?: Product) {
  const undo = await finishItem(item)
  undoToast(`${product?.name ?? 'Produit'} fini${product?.always_in_stock ? ', ajouté aux courses' : ''}`, undo)
}

/** Libellé du bouton rapide : −1 tant qu'il en reste plus d'un, sinon Fini. */
export function quickLabel(item: Item) {
  if (isGauge(item)) return (item.fill_level ?? 3) <= 1 ? 'Fini' : '−1'
  return (item.qty ?? 0) > 1 ? '−1' : 'Fini'
}

export function quickAction(item: Item, product?: Product) {
  return quickLabel(item) === 'Fini' ? finishOne(item, product) : consumeOne(item, product)
}
