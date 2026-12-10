import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { CATEGORIES, FILL_LABELS, GAUGE_UNIT, STARTER_PRODUCTS, UNITS, defaultLocationKind } from '../lib/catalog'
import { addItem } from '../lib/actions'
import { useHouse } from '../lib/hooks'
import { localDay, shiftDay } from '../lib/rules'
import { setUi, useUi } from '../lib/ui-store'
import { Button, LocationIcon, Sheet, Stepper, cx } from './ui'
import type { FillLevel } from '../lib/types'

export function AddSheet() {
  const { add } = useUi()
  const house = useHouse()
  const open = add !== null

  const [name, setName] = useState('')
  const [category, setCategory] = useState<string>('Épicerie')
  const [locationId, setLocationId] = useState<string>('')
  const [unit, setUnit] = useState<string>('pièce')
  const [qty, setQty] = useState(1)
  const [fill, setFill] = useState<FillLevel>(3)
  const [expires, setExpires] = useState('')
  const [always, setAlways] = useState(false)
  const [touchedLoc, setTouchedLoc] = useState(false)
  const [busy, setBusy] = useState(false)

  const existing = useMemo(() => {
    if (!house || !add) return undefined
    if (add.productId) return house.products.get(add.productId)
    if (add.barcode) return house.productList.find((p) => p.barcode === add.barcode && !p.deleted_at)
    return undefined
  }, [house, add])

  // Pré-remplissage à l'ouverture.
  useEffect(() => {
    if (!add || !house) return
    const p = existing
    setName(p?.name ?? add.name ?? '')
    const cat = p?.category ?? add.category ?? 'Épicerie'
    setCategory(cat)
    setUnit(p?.default_unit ?? 'pièce')
    setQty(1)
    setFill(3)
    setExpires('')
    setAlways(p?.always_in_stock ?? false)
    setTouchedLoc(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [add])

  // Lieu proposé d'office selon la catégorie, tant que l'utilisateur n'a pas choisi.
  useEffect(() => {
    if (!house || touchedLoc) return
    const kind = defaultLocationKind(category)
    const loc = house.locations.find((l) => l.kind === kind) ?? house.locations[0]
    if (loc) setLocationId(loc.id)
  }, [category, house, touchedLoc])

  const suggestions = useMemo(() => {
    const names = new Set<string>()
    house?.productList.filter((p) => !p.deleted_at).forEach((p) => names.add(p.name))
    STARTER_PRODUCTS.forEach((s) => names.add(s.name))
    return [...names].sort((a, b) => a.localeCompare(b, 'fr'))
  }, [house])

  const adoptName = (n: string) => {
    setName(n)
    const known = house?.productList.find((p) => !p.deleted_at && p.name.toLowerCase() === n.trim().toLowerCase())
    const starter = STARTER_PRODUCTS.find((s) => s.name.toLowerCase() === n.trim().toLowerCase())
    if (known) {
      setCategory(known.category)
      setUnit(known.default_unit)
      setAlways(known.always_in_stock)
    } else if (starter) {
      setCategory(starter.category)
      setUnit(starter.unit)
      setAlways(Boolean(starter.alwaysInStock))
    }
  }

  const close = (backToScan = false) => setUi({ add: null, ...(backToScan ? { scanOpen: true } : {}) })

  const submit = async () => {
    if (!name.trim() || !locationId || busy) return
    setBusy(true)
    try {
      await addItem({
        product: {
          name: name.trim(),
          barcode: add?.barcode ?? null,
          brand: add?.brand ?? null,
          image_url: add?.image_url ?? null,
          category,
          default_unit: unit,
          always_in_stock: always,
        },
        location_id: locationId,
        qty: unit === GAUGE_UNIT ? null : qty,
        unit,
        fill_level: unit === GAUGE_UNIT ? fill : null,
        expires_on: expires || null,
        scanned: add?.scanned,
      })
      const where = house?.locations.find((l) => l.id === locationId)?.name
      toast(`${name.trim()} rangé${where ? ` · ${where}` : ''}`)
      close(Boolean(add?.backToScan))
    } finally {
      setBusy(false)
    }
  }

  if (!house) return null
  const today = localDay()

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && close()}
      title={existing ? existing.name : add?.scanned ? (add.name ? 'Produit trouvé' : 'Nouveau produit') : 'Ajouter au stock'}
      description={
        add?.pendingLookup
          ? 'Hors ligne : le nom sera complété au retour du réseau, ou tape-le maintenant.'
          : existing
            ? `${existing.category}${existing.brand ? ` · ${existing.brand}` : ''}`
            : add?.brand ?? undefined
      }
    >
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        {add?.image_url && !existing ? (
          <img src={add.image_url} alt="" className="h-20 w-20 self-start rounded-[16px] border border-line object-contain" style={{ background: 'white' }} />
        ) : null}

        {!existing && (
          <label className="flex flex-col gap-2">
            <span className="text-[13px] text-muted">Nom</span>
            <input className="field" list="hh-names" value={name} onChange={(e) => adoptName(e.target.value)} placeholder="Ex. lait, pâtes, éponges" autoComplete="off" required />
            <datalist id="hh-names">
              {suggestions.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </label>
        )}

        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 text-[13px] text-muted">Où le ranger</legend>
          <div className="grid grid-cols-2 gap-2">
            {house.locations.map((l) => (
              <button
                type="button"
                key={l.id}
                onClick={() => {
                  setLocationId(l.id)
                  setTouchedLoc(true)
                }}
                aria-pressed={locationId === l.id}
                className={cx(
                  'press flex min-h-[48px] items-center gap-2.5 rounded-[14px] border px-3 text-[15px] font-semibold',
                  locationId === l.id ? 'border-accent bg-accent-soft text-ink' : 'border-line bg-surface text-muted',
                )}
              >
                <LocationIcon kind={l.kind} size={20} />
                {l.name}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-muted">Quantité</span>
          <div className="flex flex-wrap items-center gap-3">
            {unit === GAUGE_UNIT ? (
              <div className="flex gap-2" role="group" aria-label="Niveau">
                {([3, 2, 1] as FillLevel[]).map((f) => (
                  <button
                    type="button"
                    key={f}
                    aria-pressed={fill === f}
                    onClick={() => setFill(f)}
                    className={cx('press min-h-[44px] rounded-[14px] border px-3 text-[14px] font-semibold', fill === f ? 'border-accent bg-accent-soft' : 'border-line bg-surface text-muted')}
                  >
                    {FILL_LABELS[f]}
                  </button>
                ))}
              </div>
            ) : (
              <Stepper value={qty} onChange={setQty} min={0} step={unit === 'g' || unit === 'ml' ? 50 : unit === 'kg' || unit === 'L' ? 0.5 : 1} label="Quantité" />
            )}
            <label>
              <span className="sr-only">Unité</span>
              <select className="field w-auto pr-8" value={unit} onChange={(e) => setUnit(e.target.value)}>
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
                <option value={GAUGE_UNIT}>vrac (jauge)</option>
              </select>
            </label>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="hh-exp" className="text-[13px] text-muted">
            À consommer avant <span className="opacity-70">(facultatif)</span>
          </label>
          <input id="hh-exp" type="date" className="field" value={expires} min={shiftDay(today, -30)} onChange={(e) => setExpires(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            {[
              ['3 jours', 3],
              ['1 semaine', 7],
              ['1 mois', 30],
              ['6 mois', 182],
            ].map(([l, d]) => (
              <button type="button" key={l} className="chip press" onClick={() => setExpires(shiftDay(today, d as number))}>
                {l}
              </button>
            ))}
            {expires && (
              <button type="button" className="chip press text-muted" onClick={() => setExpires('')}>
                Sans date
              </button>
            )}
          </div>
        </div>

        {!existing && (
          <>
            <label className="flex flex-col gap-2">
              <span className="text-[13px] text-muted">Rayon</span>
              <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="flex min-h-[48px] items-center justify-between gap-3">
              <span className="flex flex-col">
                <span className="text-[15px] font-semibold">Toujours en stock</span>
                <span className="text-[13px] text-muted">Revient tout seul dans les courses quand il manque.</span>
              </span>
              <input type="checkbox" role="switch" checked={always} onChange={(e) => setAlways(e.target.checked)} className="h-6 w-6 shrink-0" style={{ accentColor: 'var(--accent)' }} />
            </label>
          </>
        )}

        <Button variant="accent" size="lg" type="submit" disabled={!name.trim() || !locationId || busy}>
          Ranger
        </Button>
      </form>
    </Sheet>
  )
}
