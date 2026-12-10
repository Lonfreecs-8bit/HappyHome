import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Plus, ShoppingCartSimple, Trash } from '@phosphor-icons/react'
import { useHouse } from '../lib/hooks'
import { setUi, useUi, openAdd } from '../lib/ui-store'
import { addShopping, adjustItem, deleteItem, deleteProduct, openItem, setFill, updateItem, updateProduct } from '../lib/actions'
import { CATEGORIES, FILL_LABELS } from '../lib/catalog'
import { isGauge, isPresent, itemUrgency, urgencyText } from '../lib/rules'
import { describeEvent, dayLabel, memberName } from '../lib/format'
import { Button, Card, Sheet, Stepper, cx } from './ui'
import { finishOne } from './quick'
import type { FillLevel, Item } from '../lib/types'

export function ProductSheet() {
  const { productId } = useUi()
  const house = useHouse()
  const product = productId ? house?.products.get(productId) : undefined
  const [name, setName] = useState('')

  useEffect(() => {
    if (product) setName(product.name)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id])

  const close = () => setUi({ productId: null })
  if (!house) return null

  const lots = product ? house.items.filter((i) => i.product_id === product.id && isPresent(i)).sort((a, b) => (a.expires_on ?? '9').localeCompare(b.expires_on ?? '9')) : []
  const history = product ? house.events.filter((e) => e.product_id === product.id).slice(0, 8) : []
  const onList = product ? house.shopping.some((s) => s.product_id === product.id && !s.deleted_at && ['to_buy', 'in_cart'].includes(s.status)) : false

  return (
    <Sheet open={Boolean(product)} onOpenChange={(o) => !o && close()} title={product?.name ?? ''} description={product ? `${product.category}${product.brand ? ` · ${product.brand}` : ''}` : undefined}>
      {product && (
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="m-0 text-[15px] font-semibold">{lots.length ? `En stock${lots.length > 1 ? ` · ${lots.length} lots` : ''}` : 'Plus en stock'}</h3>
              <Button size="sm" variant="ghost" onClick={() => openAdd({ productId: product.id })}>
                <Plus size={16} /> Ajouter
              </Button>
            </div>
            {lots.map((it) => (
              <Lot key={it.id} item={it} />
            ))}
            {!lots.length && (
              <Button variant="soft" onClick={() => openAdd({ productId: product.id })}>
                Remettre en stock
              </Button>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <label className="flex flex-col gap-2">
              <span className="text-[13px] text-muted">Nom</span>
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== product.name && void updateProduct(product, { name: name.trim() })} />
            </label>
            <label className="flex flex-col gap-2">
              <span className="text-[13px] text-muted">Rayon</span>
              <select className="field" value={product.category} onChange={(e) => void updateProduct(product, { category: e.target.value })}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="flex min-h-[48px] items-center justify-between gap-3">
              <span className="flex flex-col">
                <span className="text-[15px] font-semibold">Toujours en stock</span>
                <span className="text-[13px] text-muted">Ajouté aux courses tout seul sous le seuil.</span>
              </span>
              <input type="checkbox" role="switch" checked={product.always_in_stock} onChange={(e) => void updateProduct(product, { always_in_stock: e.target.checked })} className="h-6 w-6 shrink-0" style={{ accentColor: 'var(--accent)' }} />
            </label>
            {product.always_in_stock && product.default_unit !== 'jauge' && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[14px] text-muted">Seuil minimum</span>
                <Stepper value={product.min_qty} min={1} onChange={(v) => void updateProduct(product, { min_qty: Math.max(1, v) })} label="Seuil minimum" />
              </div>
            )}
            <Button
              variant="soft"
              disabled={onList}
              onClick={async () => {
                await addShopping({ label: product.name, category: product.category, product_id: product.id })
                toast(`${product.name} ajouté aux courses`)
              }}
            >
              <ShoppingCartSimple size={18} /> {onList ? 'Déjà dans les courses' : 'Ajouter aux courses'}
            </Button>
          </section>

          {history.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="m-0 text-[15px] font-semibold">Historique</h3>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[14px]">
                {history.map((e) => (
                  <li key={e.id} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">
                      <span className="font-semibold">{memberName(house.members, e.actor_id)}</span> {describeEvent(e)}
                    </span>
                    <span className="shrink-0 text-[12px] text-muted">{dayLabel(e.created_at)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <Button
            variant="danger"
            onClick={async () => {
              await deleteProduct(product)
              close()
              toast(`${product.name} mis à la corbeille`, { description: 'Restaurable pendant 30 jours dans Réglages.' })
            }}
          >
            <Trash size={18} /> Supprimer ce produit
          </Button>
        </div>
      )}
    </Sheet>
  )
}

function Lot({ item }: { item: Item }) {
  const house = useHouse()
  const product = house?.products.get(item.product_id)
  if (!house) return null
  const urgency = itemUrgency(item)
  return (
    <Card className="flex flex-col gap-3 rounded-[20px] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <select
          aria-label="Lieu"
          className="field w-auto min-h-[40px] pr-8 text-[14px]"
          value={item.location_id ?? ''}
          onChange={(e) => void updateItem(item, { location_id: e.target.value })}
        >
          {house.locations.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
        <span className={cx('text-[13px]', urgency === 'expired' ? 'text-danger' : urgency === 'soon' ? 'text-warn' : 'text-muted')}>{urgencyText(item)}</span>
      </div>

      {isGauge(item) ? (
        <div className="flex gap-2" role="group" aria-label="Niveau">
          {([3, 2, 1] as FillLevel[]).map((f) => (
            <button
              key={f}
              aria-pressed={item.fill_level === f}
              onClick={() => void setFill(item, f)}
              className={cx('press min-h-[40px] flex-1 rounded-[12px] border text-[13px] font-semibold', item.fill_level === f ? 'border-accent bg-accent-soft' : 'border-line bg-surface text-muted')}
            >
              {FILL_LABELS[f]}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <Stepper value={item.qty ?? 0} onChange={(v) => void adjustItem(item, v - (item.qty ?? 0))} label="Quantité" step={item.unit === 'g' || item.unit === 'ml' ? 50 : item.unit === 'kg' || item.unit === 'L' ? 0.5 : 1} />
          <span className="text-[14px] text-muted">{item.unit}</span>
        </div>
      )}

      <label className="flex items-center justify-between gap-3">
        <span className="text-[13px] text-muted">À consommer avant</span>
        <input type="date" className="field w-auto min-h-[40px]" value={item.expires_on ?? ''} onChange={(e) => void updateItem(item, { expires_on: e.target.value || null })} />
      </label>

      <div className="flex gap-2">
        {!item.opened_on && (
          <Button size="sm" variant="soft" className="flex-1" onClick={() => void openItem(item)}>
            Entamé
          </Button>
        )}
        <Button size="sm" variant="soft" className="flex-1" onClick={() => void finishOne(item, product)}>
          Fini
        </Button>
        <Button
          size="sm"
          variant="soft"
          aria-label="Supprimer ce lot"
          onClick={async () => {
            const undo = await deleteItem(item)
            toast('Lot supprimé', { action: { label: 'Annuler', onClick: () => void undo() } })
          }}
        >
          <Trash size={16} />
        </Button>
      </div>
    </Card>
  )
}
