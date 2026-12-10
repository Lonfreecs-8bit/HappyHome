import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { toast } from 'sonner'
import { ArrowDown, ArrowsClockwise, ArrowUp, Medal, ShareNetwork, SignOut } from '@phosphor-icons/react'
import { useHouse } from '../lib/hooks'
import { leaveDemo, signOut, useSession } from '../lib/session'
import { restoreItem, restoreProduct, saveLocation, updateHousehold, updateMember } from '../lib/actions'
import { exportCsv, exportJson, importBackup, parseBackup, type Backup } from '../lib/backup'
import { getMeta } from '../lib/db'
import { supa } from '../lib/supabase'
import { syncNow } from '../lib/sync'
import { AVATAR_COLORS } from '../lib/catalog'
import { badges, daysUntil, localDay } from '../lib/rules'
import { Avatar, Button, Card, LocationIcon, Sheet, cx } from '../components/ui'
import type { ThemeId } from '../lib/types'

const THEMES: { id: ThemeId; name: string; bg: string; glow: string; accent: string }[] = [
  { id: 'nuit', name: 'Nuit violette', bg: '#0C0A12', glow: 'rgba(124,77,255,0.8)', accent: '#B69CFF' },
  { id: 'braise', name: 'Braise', bg: '#110C09', glow: 'rgba(244,140,70,0.75)', accent: '#F4A462' },
  { id: 'brume', name: 'Brume verte', bg: '#090E0D', glow: 'rgba(70,200,160,0.6)', accent: '#7FE0BE' },
]

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="m-0 px-1 text-[13px] font-semibold text-muted">{title}</h2>
      <Card className="flex flex-col gap-4 p-4">{children}</Card>
    </section>
  )
}

export default function Settings() {
  const house = useHouse()
  const session = useSession()
  const [name, setName] = useState('')
  const [hhName, setHhName] = useState('')
  const [newLoc, setNewLoc] = useState('')
  const [preview, setPreview] = useState<Backup | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const lastExport = useLiveQuery(() => getMeta<string>('last-export'), [])

  useEffect(() => {
    if (house?.me) setName(house.me.display_name)
    if (house?.household) setHhName(house.household.name)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [house?.me?.user_id, house?.household?.id])

  if (!house || !house.household) return null
  const { me, household, members, locations } = house

  const trashItems = house.items.filter((i) => i.deleted_at && -daysUntil(localDay(i.deleted_at)) <= 30)
  const trashProducts = house.productList.filter((p) => p.deleted_at && -daysUntil(localDay(p.deleted_at)) <= 30)
  const earned = badges(house.events, members.length)

  const shareCode = async () => {
    const text = `Rejoins notre foyer sur HappyHome avec le code ${household.invite_code} : ${location.origin}${location.pathname}`
    try {
      if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(household.invite_code)
        toast('Code copié')
      }
    } catch {
      /* partage annulé */
    }
  }

  const newCode = async () => {
    const client = supa()
    if (!client || session.demo) return
    const { error } = await client.rpc('regenerate_invite_code', { p_household: household.id })
    if (error) toast('Impossible de changer le code', { description: error.message })
    else {
      await syncNow()
      toast('Nouveau code créé')
    }
  }

  const moveAisle = (i: number, d: -1 | 1) => {
    const order = [...house.aisleOrder]
    const j = i + d
    if (j < 0 || j >= order.length) return
    ;[order[i], order[j]] = [order[j], order[i]]
    void updateHousehold(household, { aisle_order: order })
  }

  const daysSinceExport = lastExport ? -daysUntil(localDay(lastExport)) : null

  return (
    <div className="flex flex-col gap-6">
      <h1 className="m-0 text-[28px] font-bold tracking-[-0.02em]">Réglages</h1>

      {me && (
        <Section title="Profil">
          <label className="flex flex-col gap-2">
            <span className="text-[13px] text-muted">Prénom affiché</span>
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} onBlur={() => name.trim() && name !== me.display_name && void updateMember(me, { display_name: name.trim() })} />
          </label>
          <div className="flex flex-col gap-2">
            <span className="text-[13px] text-muted">Couleur (marque tes ajouts)</span>
            <div className="flex flex-wrap gap-2.5">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  aria-label={`Couleur ${c}`}
                  aria-pressed={me.avatar_color === c}
                  onClick={() => void updateMember(me, { avatar_color: c })}
                  className={cx('press h-10 w-10 rounded-full border-2', me.avatar_color === c ? 'border-ink' : 'border-transparent')}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-[13px] text-muted">Thème</span>
            <div className="grid grid-cols-3 gap-2">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  aria-pressed={me.theme === t.id}
                  onClick={() => void updateMember(me, { theme: t.id })}
                  className={cx('press relative flex h-[92px] flex-col justify-end overflow-hidden rounded-[18px] border p-2.5 text-left', me.theme === t.id ? 'border-ink' : 'border-line')}
                  style={{ background: `radial-gradient(circle at 20% 15%, ${t.glow} 0%, transparent 65%), ${t.bg}` }}
                >
                  <span className="mb-auto h-3 w-3 rounded-full" style={{ background: t.accent }} aria-hidden="true" />
                  <span className="text-[13px] font-semibold text-white">{t.name}</span>
                </button>
              ))}
            </div>
          </div>
        </Section>
      )}

      <Section title="Foyer">
        <label className="flex flex-col gap-2">
          <span className="text-[13px] text-muted">Nom du foyer</span>
          <input className="field" value={hhName} onChange={(e) => setHhName(e.target.value)} onBlur={() => hhName.trim() && hhName !== household.name && void updateHousehold(household, { name: hhName.trim() })} />
        </label>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 text-[15px]">
              <Avatar name={m.display_name} color={m.avatar_color} size={32} />
              {m.display_name || 'Sans nom'}
              {m.user_id === session.userId && <span className="text-[13px] text-muted">toi</span>}
            </li>
          ))}
        </ul>
        {members.length < 2 ? (
          <div className="flex flex-col gap-3 rounded-[18px] bg-accent-soft p-4">
            <span className="text-[14px]">Code d'invitation pour ton coloc</span>
            <span className="font-mono text-[32px] font-bold tracking-[0.18em]">{household.invite_code}</span>
            <div className="flex gap-2">
              <Button variant="accent" onClick={shareCode}>
                <ShareNetwork size={18} /> Partager
              </Button>
              {!session.demo && (
                <Button variant="soft" onClick={newCode}>
                  Nouveau code
                </Button>
              )}
            </div>
          </div>
        ) : (
          <span className="text-[13px] text-muted">Le foyer est complet (2 personnes).</span>
        )}
      </Section>

      <Section title="Badges">
        <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0 sm:grid-cols-3">
          {earned.map((b) => (
            <li key={b.id} className={cx('flex flex-col gap-1 rounded-[16px] border border-line p-3', !b.earned && 'opacity-45')}>
              <Medal size={22} weight={b.earned ? 'fill' : 'light'} className={b.earned ? 'text-accent' : 'text-muted'} aria-hidden="true" />
              <span className="text-[14px] font-semibold">{b.name}</span>
              <span className="text-[12px] leading-snug text-muted">{b.hint}</span>
              <span className="sr-only">{b.earned ? 'obtenu' : 'pas encore obtenu'}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Lieux">
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {locations.map((l) => (
            <li key={l.id} className="flex items-center gap-3">
              <span className="text-muted">
                <LocationIcon kind={l.kind} />
              </span>
              <input
                className="field"
                defaultValue={l.name}
                aria-label={`Nom du lieu ${l.name}`}
                onBlur={(e) => e.target.value.trim() && e.target.value !== l.name && void saveLocation({ ...l, name: e.target.value })}
              />
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!newLoc.trim()) return
            void saveLocation({ name: newLoc })
            setNewLoc('')
          }}
        >
          <input className="field" placeholder="Nouveau lieu (cave, salle de bain…)" value={newLoc} onChange={(e) => setNewLoc(e.target.value)} aria-label="Nouveau lieu" />
          <Button type="submit" variant="soft" disabled={!newLoc.trim()}>
            Ajouter
          </Button>
        </form>
      </Section>

      <Section title="Ordre des rayons dans ton magasin">
        <ol className="m-0 flex list-none flex-col gap-1 p-0">
          {house.aisleOrder.map((c, i) => (
            <li key={c} className="flex min-h-[44px] items-center gap-2">
              <span className="w-6 text-[13px] text-muted">{i + 1}</span>
              <span className="flex-1 text-[15px]">{c}</span>
              <button aria-label={`Monter ${c}`} disabled={i === 0} onClick={() => moveAisle(i, -1)} className="press flex h-10 w-10 items-center justify-center rounded-[12px] text-muted disabled:opacity-30">
                <ArrowUp size={18} />
              </button>
              <button aria-label={`Descendre ${c}`} disabled={i === house.aisleOrder.length - 1} onClick={() => moveAisle(i, 1)} className="press flex h-10 w-10 items-center justify-center rounded-[12px] text-muted disabled:opacity-30">
                <ArrowDown size={18} />
              </button>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Sauvegarde">
        <span className="text-[14px] text-muted">
          {daysSinceExport === null ? 'Aucun export pour l’instant.' : daysSinceExport === 0 ? "Dernier export aujourd'hui." : `Dernier export il y a ${daysSinceExport} jour${daysSinceExport > 1 ? 's' : ''}.`}
        </span>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="soft" onClick={() => void exportJson()}>
            Tout exporter
          </Button>
          <Button variant="soft" onClick={() => void exportCsv()}>
            Stock en CSV
          </Button>
        </div>
        <Button variant="ghost" onClick={() => fileRef.current?.click()}>
          Restaurer depuis un fichier
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              setPreview(parseBackup(await f.text()))
            } catch (err) {
              toast('Fichier illisible', { description: (err as Error).message })
            }
          }}
        />
        {!session.demo && (
          <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
            <span className="text-[13px] text-muted">
              {session.pending ? `${session.pending} changement${session.pending > 1 ? 's' : ''} en attente` : 'Tout est synchronisé'}
              {session.syncError ? ` · ${session.syncError}` : ''}
            </span>
            <Button size="sm" variant="soft" onClick={() => void syncNow()} disabled={session.syncing}>
              <ArrowsClockwise size={16} className={session.syncing ? 'animate-spin' : ''} /> Synchro
            </Button>
          </div>
        )}
      </Section>

      <Section title="Corbeille (30 jours)">
        {trashItems.length + trashProducts.length === 0 ? (
          <span className="text-[14px] text-muted">Vide.</span>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {trashProducts.map((p) => (
              <li key={p.id} className="flex min-h-[44px] items-center justify-between gap-3 text-[15px]">
                {p.name} <span className="flex-1 text-[12px] text-muted">produit</span>
                <Button size="sm" variant="ghost" onClick={() => void restoreProduct(p)}>
                  Restaurer
                </Button>
              </li>
            ))}
            {trashItems
              .filter((i) => !trashProducts.some((p) => p.id === i.product_id))
              .map((i) => (
                <li key={i.id} className="flex min-h-[44px] items-center justify-between gap-3 text-[15px]">
                  {house.products.get(i.product_id)?.name ?? 'Produit'}
                  <Button size="sm" variant="ghost" onClick={() => void restoreItem(i)}>
                    Restaurer
                  </Button>
                </li>
              ))}
          </ul>
        )}
      </Section>

      <Section title="Compte">
        {session.email && <span className="text-[14px] text-muted">Connecté avec {session.email}</span>}
        {session.demo ? (
          <Button variant="soft" onClick={() => void leaveDemo()}>
            Quitter la démo
          </Button>
        ) : (
          <Button variant="soft" onClick={() => void signOut()}>
            <SignOut size={18} /> Se déconnecter
          </Button>
        )}
      </Section>

      <p className="m-0 text-center text-[12px] text-muted">HappyHome v{__APP_VERSION__}</p>

      <Sheet open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)} title="Restaurer cette sauvegarde ?" description={preview ? `Exportée le ${new Date(preview.exported_at).toLocaleDateString('fr-FR')}` : undefined}>
        {preview && (
          <div className="flex flex-col gap-4">
            <p className="m-0 text-[15px]">
              {preview.products.length} produits, {preview.items.length} lots en stock, {preview.shopping_items.length} articles de courses et {preview.events.length} lignes d'historique.
              Rien n'est effacé : tout est fusionné avec le foyer actuel, sans doublons.
            </p>
            <Button
              variant="accent"
              size="lg"
              onClick={async () => {
                const r = await importBackup(preview)
                setPreview(null)
                toast(`${r.products} produits restaurés`)
              }}
            >
              Restaurer
            </Button>
          </div>
        )}
      </Sheet>
    </div>
  )
}
