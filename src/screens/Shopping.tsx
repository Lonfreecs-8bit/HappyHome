import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { toast } from 'sonner'
import { Check, Plus, Storefront, X } from '@phosphor-icons/react'
import { useHouse } from '../lib/hooks'
import { acceptSuggestion, addShopping, dismissSuggestion, removeShopping, storeShopping, toggleCart, type StoreLine } from '../lib/actions'
import { CATEGORIES, GAUGE_UNIT, STARTER_PRODUCTS, UNITS, defaultLocationKind } from '../lib/catalog'
import { sortByAisle } from '../lib/rules'
import { Button, Card, Empty, Sheet, Stepper, cx } from '../components/ui'
import type { ShoppingItem } from '../lib/types'

export default function Shopping() {
  const house = useHouse()
  const [params, setParams] = useSearchParams()
  const store = params.get('magasin') === '1'
  const [label, setLabel] = useState('')
  const [category, setCategory] = useState<string>('Autre')
  const [touchedCat, setTouchedCat] = useState(false)
  const [storing, setStoring] = useState(false)

  // Écran allumé pendant les courses.
  useEffect(() => {
    if (!store || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    const take = async () => {
      try {
        lock = await navigator.wakeLock.request('screen')
      } catch {
        /* refusé : pas grave */
      }
    }
    void take()
    const onVis = () => document.visibilityState === 'visible' && void take()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      void lock?.release()
    }
  }, [store])

  const guess = (text: string) => {
    const n = text.trim().toLowerCase()
    const known = house?.productList.find((p) => !p.deleted_at && p.name.toLowerCase() === n)
    if (known) return known.category
    const starter = STARTER_PRODUCTS.find((s) => s.name.toLowerCase() === n)
    return starter?.category ?? 'Autre'
  }

  const lists = useMemo(() => {
    if (!house) return null
    const live = house.shopping.filter((s) => !s.deleted_at)
    return {
      suggested: live.filter((s) => s.status === 'suggested'),
      toBuy: sortByAisle(live.filter((s) => s.status === 'to_buy'), house.aisleOrder),
      inCart: live.filter((s) => s.status === 'in_cart').sort((a, b) => (b.checked_at ?? '').localeCompare(a.checked_at ?? '')),
    }
  }, [house])

  if (!house || !lists) return null

  const submit = async () => {
    const text = label.trim()
    if (!text) return
    const known = house.productList.find((p) => !p.deleted_at && p.name.toLowerCase() === text.toLowerCase())
    await addShopping({ label: text, category, product_id: known?.id ?? null })
    setLabel('')
    setTouchedCat(false)
    setCategory('Autre')
  }

  // Regroupe par rayon.
  const groups: { category: string; rows: ShoppingItem[] }[] = []
  for (const r of lists.toBuy) {
    const last = groups[groups.length - 1]
    if (last && last.category === r.category) last.rows.push(r)
    else groups.push({ category: r.category, rows: [r] })
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center justify-between gap-3">
        <h1 className="m-0 text-[28px] font-bold tracking-[-0.02em]">
          {store ? 'Au magasin' : 'Courses'} <span className="text-[20px] font-semibold text-muted">{lists.toBuy.length}</span>
        </h1>
        <Button variant={store ? 'soft' : 'accent'} onClick={() => setParams(store ? {} : { magasin: '1' })}>
          {store ? 'Terminer' : (<><Storefront size={18} /> Mode magasin</>)}
        </Button>
      </header>

      {!store && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <div className="flex gap-2">
            <label className="flex-1">
              <span className="sr-only">Ajouter un article</span>
              <input
                className="field"
                placeholder="Ajouter un article"
                value={label}
                list="hh-shop-names"
                onChange={(e) => {
                  setLabel(e.target.value)
                  if (!touchedCat) setCategory(guess(e.target.value))
                }}
              />
              <datalist id="hh-shop-names">
                {house.productList.filter((p) => !p.deleted_at).map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </label>
            <button type="submit" aria-label="Ajouter" disabled={!label.trim()} className="press flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-accent text-accent-ink disabled:opacity-40">
              <Plus size={20} />
            </button>
          </div>
          {label.trim() && (
            <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5" role="radiogroup" aria-label="Rayon">
              {CATEGORIES.map((c) => (
                <button
                  type="button"
                  key={c}
                  role="radio"
                  aria-checked={category === c}
                  onClick={() => {
                    setCategory(c)
                    setTouchedCat(true)
                  }}
                  className={cx('press min-h-[36px] shrink-0 rounded-full border px-3 text-[13px] font-semibold', category === c ? 'border-accent bg-accent-soft' : 'border-line text-muted')}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </form>
      )}

      {!store && lists.suggested.length > 0 && (
        <Card className="flex flex-col gap-3 p-4">
          <span className="text-[15px] font-semibold">À racheter ?</span>
          <div className="flex flex-wrap gap-2">
            {lists.suggested.map((s) => (
              <span key={s.id} className="chip gap-1 pr-1">
                {s.label}
                <button aria-label={`Ajouter ${s.label} aux courses`} onClick={() => void acceptSuggestion(s)} className="press ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft text-accent">
                  <Check size={16} />
                </button>
                <button aria-label={`Ignorer ${s.label}`} onClick={() => void dismissSuggestion(s)} className="press flex h-8 w-8 items-center justify-center rounded-full text-muted">
                  <X size={16} />
                </button>
              </span>
            ))}
          </div>
        </Card>
      )}

      {lists.toBuy.length === 0 && lists.inCart.length === 0 ? (
        <Card>
          <Empty title="Liste vide">Les produits « toujours en stock » reviendront ici tout seuls quand ils manquent.</Empty>
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
          <div className="flex flex-col gap-4">
            {groups.map((g) => (
              <section key={g.category} className="flex flex-col gap-2">
                <h2 className="m-0 px-1 text-[13px] font-semibold text-muted">{g.category}</h2>
                <Card className="p-1.5">
                  <ul className="m-0 list-none p-0">
                    <AnimatePresence initial={false}>
                      {g.rows.map((s) => (
                        <ShopRow key={s.id} row={s} big={store} />
                      ))}
                    </AnimatePresence>
                  </ul>
                </Card>
              </section>
            ))}
          </div>

          {lists.inCart.length > 0 && (
            <section className="flex flex-col gap-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="m-0 text-[13px] font-semibold text-muted">Dans le panier · {lists.inCart.length}</h2>
              </div>
              <Card className="p-1.5">
                <ul className="m-0 list-none p-0">
                  <AnimatePresence initial={false}>
                    {lists.inCart.map((s) => (
                      <ShopRow key={s.id} row={s} big={store} />
                    ))}
                  </AnimatePresence>
                </ul>
              </Card>
              <Button variant="accent" size="lg" onClick={() => setStoring(true)}>
                Ranger les courses
              </Button>
            </section>
          )}
        </div>
      )}

      <StoreSheet open={storing} onOpenChange={setStoring} rows={lists.inCart} onDone={() => setParams({})} />
    </div>
  )
}

function ShopRow({ row, big }: { row: ShoppingItem; big: boolean }) {
  const checked = row.status === 'in_cart'
  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
      className="overflow-hidden"
    >
      <div className={cx('flex items-center gap-1', big ? 'min-h-[64px]' : 'min-h-[52px]')}>
        <button
          role="checkbox"
          aria-checked={checked}
          onClick={() => void toggleCart(row)}
          className={cx('press flex min-w-0 flex-1 items-center gap-3 rounded-[14px] px-3 text-left', big ? 'min-h-[60px]' : 'min-h-[48px]')}
        >
          <span
            className={cx('flex shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-200', big ? 'h-8 w-8' : 'h-6 w-6', checked ? 'border-accent bg-accent text-accent-ink' : 'border-line')}
            aria-hidden="true"
          >
            {checked && (
              <motion.svg width={big ? 18 : 14} height={big ? 18 : 14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }} />
              </motion.svg>
            )}
          </span>
          <span className={cx('min-w-0 flex-1 truncate transition-colors duration-200', big ? 'text-[18px] font-semibold' : 'text-[15px]', checked && 'text-muted line-through')}>
            {row.label}
            {row.qty ? <span className="text-muted"> ×{row.qty}</span> : null}
          </span>
          {row.source === 'auto' && !checked && <span className="shrink-0 text-[11px] text-muted">auto</span>}
        </button>
        {!big && (
          <button
            aria-label={`Retirer ${row.label}`}
            onClick={async () => {
              const undo = await removeShopping(row)
              toast(`${row.label} retiré`, { action: { label: 'Annuler', onClick: () => void undo() } })
            }}
            className="press flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] text-muted"
          >
            <X size={16} />
          </button>
        )}
      </div>
    </motion.li>
  )
}

function StoreSheet({ open, onOpenChange, rows, onDone }: { open: boolean; onOpenChange: (o: boolean) => void; rows: ShoppingItem[]; onDone: () => void }) {
  const house = useHouse()
  const [lines, setLines] = useState<StoreLine[]>([])

  useEffect(() => {
    if (!open || !house) return
    setLines(
      rows.map((row) => {
        const product = row.product_id ? house.products.get(row.product_id) : house.productList.find((p) => !p.deleted_at && p.name.toLowerCase() === row.label.toLowerCase())
        const category = product?.category ?? row.category
        const loc = house.locations.find((l) => l.kind === defaultLocationKind(category)) ?? house.locations[0]
        return {
          row: product && !row.product_id ? { ...row, product_id: product.id } : row,
          store: Boolean(product) || category !== 'Autre',
          location_id: loc?.id ?? '',
          qty: row.qty ?? 1,
          unit: product?.default_unit ?? 'pièce',
          expires_on: null,
          category,
        }
      }),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!house) return null
  const set = (i: number, p: Partial<StoreLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)))
  const count = lines.filter((l) => l.store).length

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title="Ranger les courses" description="Ce qui est coché part dans le stock. Le reste sort juste de la liste.">
      <div className="flex flex-col gap-3">
        {lines.map((l, i) => (
          <Card key={l.row.id} className={cx('flex flex-col gap-3 rounded-[20px] p-3.5 transition-opacity', !l.store && 'opacity-60')}>
            <label className="flex min-h-[40px] items-center justify-between gap-3">
              <span className="text-[16px] font-semibold">{l.row.label}</span>
              <input type="checkbox" checked={l.store} onChange={(e) => set(i, { store: e.target.checked })} className="h-6 w-6" style={{ accentColor: 'var(--accent)' }} aria-label={`Ranger ${l.row.label} dans le stock`} />
            </label>
            {l.store && (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label="Lieu" className="field w-auto min-h-[40px] pr-8 text-[14px]" value={l.location_id} onChange={(e) => set(i, { location_id: e.target.value })}>
                    {house.locations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                  {l.unit !== GAUGE_UNIT && <Stepper value={l.qty ?? 1} min={0} onChange={(v) => set(i, { qty: v })} label="Quantité" />}
                  <select aria-label="Unité" className="field w-auto min-h-[40px] pr-8 text-[14px]" value={l.unit} onChange={(e) => set(i, { unit: e.target.value })}>
                    {UNITS.map((u) => (
                      <option key={u}>{u}</option>
                    ))}
                    <option value={GAUGE_UNIT}>vrac (jauge)</option>
                  </select>
                </div>
                <label className="flex items-center justify-between gap-3">
                  <span className="text-[13px] text-muted">À consommer avant</span>
                  <input type="date" className="field w-auto min-h-[40px]" value={l.expires_on ?? ''} onChange={(e) => set(i, { expires_on: e.target.value || null })} />
                </label>
              </>
            )}
          </Card>
        ))}
        <Button
          variant="accent"
          size="lg"
          onClick={async () => {
            const n = await storeShopping(lines)
            onOpenChange(false)
            onDone()
            toast(n ? `${n} produit${n > 1 ? 's' : ''} rangé${n > 1 ? 's' : ''}` : 'Courses terminées')
          }}
        >
          {count ? `Ranger ${count} produit${count > 1 ? 's' : ''}` : 'Terminer les courses'}
        </Button>
      </div>
    </Sheet>
  )
}
