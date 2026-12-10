import { useSyncExternalStore } from 'react'

export interface AddPrefill {
  barcode?: string | null
  name?: string
  brand?: string | null
  category?: string
  image_url?: string | null
  productId?: string
  scanned?: boolean
  /** Le code a été scanné hors-ligne : fiche à compléter. */
  pendingLookup?: boolean
  /** Après l'ajout, revenir au scanner (mode rafale). */
  backToScan?: boolean
}

interface UiState {
  scanOpen: boolean
  burst: boolean
  add: AddPrefill | null
  productId: string | null
}

let state: UiState = { scanOpen: false, burst: false, add: null, productId: null }
const listeners = new Set<() => void>()

export function setUi(p: Partial<UiState>) {
  state = { ...state, ...p }
  listeners.forEach((l) => l())
}

export function getUi() {
  return state
}

export function useUi() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

export const openScan = () => setUi({ scanOpen: true })
export const openAdd = (p: AddPrefill = {}) => setUi({ add: p, productId: null, scanOpen: false })
export const openProduct = (id: string) => setUi({ productId: id })
