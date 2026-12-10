import { useEffect, useState } from 'react'
import { STARTER_PRODUCTS, type StarterProduct } from '../lib/catalog'
import { addStarterProducts } from '../lib/actions'
import { useHouse } from '../lib/hooks'
import { markStarterDone } from '../lib/session'
import { syncNow } from '../lib/sync'
import { AuthLayout } from '../components/Brand'
import { Button, cx } from '../components/ui'

/** Assistant : cocher ce qu'on a déjà, pour ne jamais partir d'un stock vide. */
export default function Starter() {
  const house = useHouse()
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)

  // Les lieux créés par le serveur arrivent avec la première synchro.
  useEffect(() => {
    void syncNow()
  }, [])

  const toggle = (p: StarterProduct) =>
    setPicked((s) => {
      const n = new Set(s)
      if (n.has(p.name)) n.delete(p.name)
      else n.add(p.name)
      return n
    })

  const done = async () => {
    setBusy(true)
    const list = STARTER_PRODUCTS.filter((p) => picked.has(p.name))
    if (list.length && house?.locations.length) await addStarterProducts(list, house.locations)
    await markStarterDone()
  }

  const groups = [...new Set(STARTER_PRODUCTS.map((p) => p.category))]

  return (
    <AuthLayout>
      <div className="flex flex-col gap-2 pt-6">
        <h1 className="m-0 text-[30px] font-bold tracking-[-0.02em]">Qu'avez-vous déjà ?</h1>
        <p className="m-0 text-[15px] text-muted">Coche les produits courants qui sont à la maison. Ils sont rangés au bon endroit tout seuls.</p>
      </div>
      <div className="flex flex-col gap-5">
        {groups.map((g) => (
          <section key={g} className="flex flex-col gap-2">
            <h2 className="m-0 text-[13px] font-semibold text-muted">{g}</h2>
            <div className="flex flex-wrap gap-2">
              {STARTER_PRODUCTS.filter((p) => p.category === g).map((p) => {
                const on = picked.has(p.name)
                return (
                  <button
                    key={p.name}
                    aria-pressed={on}
                    onClick={() => toggle(p)}
                    className={cx('press min-h-[40px] rounded-full border px-4 text-[14px] font-semibold', on ? 'border-accent bg-accent-soft text-ink' : 'border-line bg-surface text-muted')}
                  >
                    {p.name}
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>
      <div className="sticky bottom-0 flex flex-col gap-2 pb-[calc(16px+env(safe-area-inset-bottom))] pt-2">
        <Button variant="accent" size="lg" disabled={busy || (picked.size > 0 && !house?.locations.length)} onClick={() => void done()}>
          {picked.size ? `Ranger ${picked.size} produit${picked.size > 1 ? 's' : ''}` : 'Passer'}
        </Button>
      </div>
    </AuthLayout>
  )
}
