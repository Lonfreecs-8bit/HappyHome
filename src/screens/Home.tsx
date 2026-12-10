import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { CaretRight, CloudSlash, Fire, Plus } from '@phosphor-icons/react'
import { useHouse } from '../lib/hooks'
import { useSession } from '../lib/session'
import { householdHealth, isPresent, itemUrgency, streak, urgencyRank, urgencyText } from '../lib/rules'
import { dayLabel, describeEvent, isPassive, memberName, timeLabel, todayLabel } from '../lib/format'
import { openAdd, openProduct } from '../lib/ui-store'
import { Avatar, Card, Empty, Ring, SectionTitle, UrgencyDot, cx } from '../components/ui'
import { quickAction, quickLabel } from '../components/quick'

export default function Home() {
  const house = useHouse()
  const session = useSession()
  if (!house) return null
  const { items, products, locations, shopping, events, members } = house

  const health = householdHealth(items, shopping, events)
  const days = streak(events)
  const locName = new Map(locations.map((l) => [l.id, l.name]))

  const urgent = items
    .filter(isPresent)
    .map((i) => ({ item: i, urgency: itemUrgency(i) }))
    .filter((x) => x.urgency !== 'ok')
    .sort((a, b) => urgencyRank(a.urgency) - urgencyRank(b.urgency) || (a.item.expires_on ?? '9').localeCompare(b.item.expires_on ?? '9'))

  const toBuy = shopping.filter((s) => !s.deleted_at && s.status === 'to_buy')
  const suggested = shopping.filter((s) => !s.deleted_at && s.status === 'suggested')
  const recent = events.slice(0, 3)
  const firstName = house.me?.display_name || session.userName || 'toi'

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[13px] text-muted">{todayLabel()}</span>
          <h1 className="m-0 truncate text-[28px] font-bold tracking-[-0.02em]">Salut {firstName}</h1>
        </div>
        <Link to="/reglages" aria-label="Réglages et foyer" className="press relative flex shrink-0 items-center rounded-full p-1">
          {members.slice(0, 2).map((m, i) => (
            <span key={m.user_id} className={cx(i > 0 && '-ml-2.5')}>
              <Avatar name={m.display_name} color={m.avatar_color} ring />
            </span>
          ))}
          {(!session.online || session.pending > 0) && !session.demo ? (
            <span className="glass-bar absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full" title={`${session.pending} changement(s) en attente`}>
              <CloudSlash size={13} />
            </span>
          ) : null}
        </Link>
      </header>

      {session.demo && (
        <p className="m-0 rounded-[16px] bg-accent-soft px-4 py-3 text-[13px]">
          Mode démo : rien n'est envoyé, les données restent sur cet appareil.{' '}
          <Link to="/reglages" className="font-semibold text-accent underline-offset-2">
            Quitter la démo
          </Link>
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_1fr] lg:items-start">
        <div className="flex flex-col gap-5">
          <Card className="flex items-center gap-[18px] p-5">
            <Ring level={health.level} label={health.label} />
            <div className="flex min-w-0 flex-col gap-2">
              <span className="text-[17px] font-semibold">Foyer en forme</span>
              <span className="text-[13px] leading-snug text-muted">{health.detail}</span>
              <motion.span
                key={days}
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 24 }}
                className="inline-flex items-center gap-1.5 self-start rounded-full bg-accent-soft py-[5px] pl-2 pr-2.5 text-[12px] font-semibold text-accent"
              >
                <Fire size={14} weight="regular" />
                {days === 0 ? 'Nouvelle série' : `${days} jour${days > 1 ? 's' : ''} d'affilée`}
              </motion.span>
            </div>
          </Card>

          <section className="flex flex-col gap-3">
            <SectionTitle
              action={
                <Link to="/stock" className="text-[13px] text-accent no-underline">
                  Tout le stock
                </Link>
              }
            >
              À consommer vite {urgent.length ? <span className="font-medium text-muted">{urgent.length}</span> : null}
            </SectionTitle>
            <Card className="p-1.5">
              {urgent.length === 0 ? (
                <Empty title="Rien ne presse">Aucun produit périmé ou proche de la date.</Empty>
              ) : (
                <ul className="m-0 list-none p-0">
                  <AnimatePresence initial={false}>
                    {urgent.slice(0, 5).map(({ item, urgency }) => {
                      const p = products.get(item.product_id)
                      return (
                        <motion.li
                          key={item.id}
                          layout
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                          className="overflow-hidden"
                        >
                          <div className="flex items-center gap-3 py-[7px] pl-3 pr-2">
                            <UrgencyDot urgency={urgency} />
                            <button className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-left" onClick={() => openProduct(item.product_id)}>
                              <span className="w-full truncate text-[15px] font-semibold">{p?.name ?? 'Produit'}</span>
                              <span className={cx('text-[12px]', urgency === 'expired' ? 'text-danger' : 'text-muted')}>
                                {item.location_id ? locName.get(item.location_id) : 'Sans lieu'} · {urgencyText(item)}
                              </span>
                            </button>
                            <button
                              className="press h-10 min-w-[52px] rounded-[14px] border border-line bg-surface px-3 text-[14px] font-semibold"
                              onClick={() => void quickAction(item, p)}
                              aria-label={`${quickLabel(item) === 'Fini' ? 'Marquer comme fini' : 'Retirer un'} : ${p?.name ?? ''}`}
                            >
                              {quickLabel(item)}
                            </button>
                          </div>
                        </motion.li>
                      )
                    })}
                  </AnimatePresence>
                </ul>
              )}
            </Card>
          </section>
        </div>

        <div className="flex flex-col gap-5">
          <Link to="/courses" className="glass press flex flex-col gap-3 rounded-[24px] px-[18px] py-4 text-ink no-underline">
            <div className="flex items-center justify-between">
              <span className="text-[17px] font-semibold">Courses</span>
              <span className="inline-flex items-center gap-1 text-[13px] text-muted">
                {toBuy.length} article{toBuy.length > 1 ? 's' : ''}
                <CaretRight size={14} />
              </span>
            </div>
            {toBuy.length ? (
              <div className="flex flex-wrap gap-2">
                {toBuy.slice(0, 4).map((s) => (
                  <span key={s.id} className="chip">
                    {s.label}
                  </span>
                ))}
                {toBuy.length > 4 && <span className="chip bg-transparent text-muted">+{toBuy.length - 4}</span>}
              </div>
            ) : (
              <span className="text-[14px] text-muted">La liste est vide.</span>
            )}
            {suggested.length > 0 && (
              <span className="text-[13px] text-accent">
                {suggested.length} produit{suggested.length > 1 ? 's' : ''} à racheter ?
              </span>
            )}
          </Link>

          <button onClick={() => openAdd({})} className="glass press flex items-center gap-3 rounded-[24px] px-[18px] py-4 text-left">
            <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-accent-soft text-accent">
              <Plus size={20} />
            </span>
            <span className="flex flex-col">
              <span className="text-[15px] font-semibold">Ajouter sans scanner</span>
              <span className="text-[13px] text-muted">Fruits, vrac, fait maison…</span>
            </span>
          </button>

          {recent.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionTitle
                action={
                  <Link to="/activite" className="text-[13px] text-accent no-underline">
                    Tout voir
                  </Link>
                }
              >
                Dernièrement
              </SectionTitle>
              <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
                {recent.map((e) => {
                  const m = members.find((x) => x.user_id === e.actor_id)
                  return (
                    <li key={e.id} className="flex items-center gap-3 text-[14px]">
                      <Avatar name={m?.display_name ?? '?'} color={m?.avatar_color ?? 'var(--surface-2)'} size={26} />
                      <span className="min-w-0 flex-1 truncate">
                        {isPassive(e) ? describeEvent(e) : <><span className="font-semibold">{memberName(members, e.actor_id)}</span> {describeEvent(e)}</>}
                      </span>
                      <span className="shrink-0 text-[12px] text-muted">{dayLabel(e.created_at) === "Aujourd'hui" ? timeLabel(e.created_at) : dayLabel(e.created_at)}</span>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
