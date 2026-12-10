import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { MagnifyingGlass, Plus } from '@phosphor-icons/react'
import { useHouse } from '../lib/hooks'
import { isPresent, itemUrgency, summarize, urgencyRank, urgencyText } from '../lib/rules'
import { qtyLabel } from '../lib/format'
import { openAdd, openProduct } from '../lib/ui-store'
import { Card, Empty, IconButton, Segmented, UrgencyDot, cx } from '../components/ui'
import { quickAction, quickLabel } from '../components/quick'
import type { Item, Product } from '../lib/types'

type Sort = 'date' | 'nom' | 'categorie'

export default function Stock() {
  const house = useHouse()
  const [loc, setLoc] = useState<string>('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('date')

  const data = useMemo(() => {
    if (!house) return null
    const present = house.items.filter(isPresent)
    const inLoc = loc === 'all' ? present : present.filter((i) => i.location_id === loc)
    const groups = new Map<string, Item[]>()
    for (const it of inLoc) groups.set(it.product_id, [...(groups.get(it.product_id) ?? []), it])
    const needle = q.trim().toLowerCase()
    let rows = [...groups.entries()]
      .map(([pid, items]) => {
        const product = house.products.get(pid)
        const sorted = [...items].sort((a, b) => urgencyRank(itemUrgency(a)) - urgencyRank(itemUrgency(b)) || (a.expires_on ?? '9').localeCompare(b.expires_on ?? '9'))
        return { product, items: sorted, lead: sorted[0], urgency: itemUrgency(sorted[0]) }
      })
      .filter((r): r is { product: Product; items: Item[]; lead: Item; urgency: ReturnType<typeof itemUrgency> } => Boolean(r.product && !r.product.deleted_at))
    if (needle) rows = rows.filter((r) => `${r.product.name} ${r.product.brand ?? ''} ${r.product.category}`.toLowerCase().includes(needle))
    rows.sort((a, b) => {
      if (sort === 'nom') return a.product.name.localeCompare(b.product.name, 'fr')
      if (sort === 'categorie') return a.product.category.localeCompare(b.product.category, 'fr') || a.product.name.localeCompare(b.product.name, 'fr')
      return urgencyRank(a.urgency) - urgencyRank(b.urgency) || (a.lead.expires_on ?? '9').localeCompare(b.lead.expires_on ?? '9') || a.product.name.localeCompare(b.product.name, 'fr')
    })
    const counts = new Map<string, number>()
    for (const it of present) if (it.location_id) counts.set(it.location_id, (counts.get(it.location_id) ?? 0) + 1)
    const outOfStock = house.productList.filter(
      (p) => !p.deleted_at && p.always_in_stock && !present.some((i) => i.product_id === p.id),
    )
    return { rows, counts, total: present.length, outOfStock }
  }, [house, loc, q, sort])

  if (!house || !data) return null
  const locName = new Map(house.locations.map((l) => [l.id, l.name]))

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center justify-between">
        <h1 className="m-0 text-[28px] font-bold tracking-[-0.02em]">Stock</h1>
        <IconButton label="Ajouter un produit" onClick={() => openAdd({ })}>
          <Plus size={20} />
        </IconButton>
      </header>

      <Segmented
        id="stock-loc"
        value={loc}
        onChange={setLoc}
        options={[{ value: 'all', label: 'Tout', badge: data.total }, ...house.locations.map((l) => ({ value: l.id, label: l.name, badge: data.counts.get(l.id) }))]}
      />

      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Rechercher</span>
          <MagnifyingGlass size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
          <input className="field pl-10" type="search" placeholder="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label>
          <span className="sr-only">Trier</span>
          <select className="field w-auto pr-8" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="date">Par date</option>
            <option value="nom">A → Z</option>
            <option value="categorie">Par catégorie</option>
          </select>
        </label>
      </div>

      <Card className="p-1.5">
        {data.rows.length === 0 ? (
          <Empty title={q ? 'Aucun résultat' : 'Rien ici pour l’instant'}>{q ? 'Essaie un autre mot.' : 'Scanne un produit ou ajoute-le à la main.'}</Empty>
        ) : (
          <ul className="m-0 list-none p-0">
            <AnimatePresence initial={false}>
              {data.rows.map(({ product, items, lead, urgency }) => {
                const s = summarize(items)
                const amount = items.length === 1 ? qtyLabel(lead.qty, lead.unit, lead.fill_level) : s.hasGauge && s.qty === 0 ? `${items.length} lots` : qtyLabel(s.qty, lead.unit, null)
                const when = urgencyText(lead)
                return (
                  <motion.li
                    key={product.id}
                    layout="position"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                    className="overflow-hidden"
                  >
                    <div className="flex items-center gap-3 py-[7px] pl-3 pr-2">
                      <UrgencyDot urgency={urgency} />
                      <button className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left" onClick={() => openProduct(product.id)}>
                        <span className="flex w-full items-baseline gap-1.5">
                          <span className="truncate text-[15px] font-semibold">{product.name}</span>
                          <span className="shrink-0 text-[13px] text-muted">{amount}</span>
                        </span>
                        <span className={cx('text-[12px]', urgency === 'expired' ? 'text-danger' : 'text-muted')}>
                          {loc === 'all' && lead.location_id ? `${locName.get(lead.location_id)}${when ? ' · ' : ''}` : ''}
                          {when || product.category}
                        </span>
                      </button>
                      <button
                        className="press h-10 min-w-[52px] rounded-[14px] border border-line bg-surface px-3 text-[14px] font-semibold"
                        onClick={() => void quickAction(lead, product)}
                        aria-label={`${quickLabel(lead) === 'Fini' ? 'Marquer comme fini' : 'Retirer un'} : ${product.name}`}
                      >
                        {quickLabel(lead)}
                      </button>
                    </div>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
        )}
      </Card>

      {data.outOfStock.length > 0 && loc === 'all' && !q && (
        <section className="flex flex-col gap-2">
          <h2 className="m-0 text-[15px] font-semibold text-muted">Épuisés</h2>
          <div className="flex flex-wrap gap-2">
            {data.outOfStock.map((p) => (
              <button key={p.id} className="chip press" onClick={() => openProduct(p.id)}>
                {p.name}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
