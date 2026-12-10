import { useState } from 'react'
import { useHouse } from '../lib/hooks'
import { dayLabel, describeEvent, isPassive, memberName, timeLabel } from '../lib/format'
import { Avatar, Button, Card, Empty, Segmented } from '../components/ui'
import type { HHEvent } from '../lib/types'

export default function Activity() {
  const house = useHouse()
  const [who, setWho] = useState('all')
  const [limit, setLimit] = useState(80)
  if (!house) return null

  const events = house.events.filter((e) => who === 'all' || e.actor_id === who)
  const shown = events.slice(0, limit)
  const days: { day: string; rows: HHEvent[] }[] = []
  for (const e of shown) {
    const d = dayLabel(e.created_at)
    const last = days[days.length - 1]
    if (last?.day === d) last.rows.push(e)
    else days.push({ day: d, rows: [e] })
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="m-0 text-[28px] font-bold tracking-[-0.02em]">Activité</h1>
      {house.members.length > 1 && (
        <Segmented id="who" value={who} onChange={setWho} options={[{ value: 'all', label: 'Tout le foyer' }, ...house.members.map((m) => ({ value: m.user_id, label: m.display_name || 'Coloc' }))]} />
      )}
      {days.length === 0 ? (
        <Card>
          <Empty title="Rien pour l’instant">Chaque ajout, produit fini ou course cochée s’affichera ici.</Empty>
        </Card>
      ) : (
        days.map((d) => (
          <section key={d.day} className="flex flex-col gap-2">
            <h2 className="m-0 px-1 text-[13px] font-semibold text-muted">{d.day}</h2>
            <Card className="px-4 py-2">
              <ul className="m-0 list-none p-0">
                {d.rows.map((e) => {
                  const m = house.members.find((x) => x.user_id === e.actor_id)
                  return (
                    <li key={e.id} className="flex min-h-[48px] items-center gap-3 border-b border-line py-2 text-[14px] last:border-0">
                      <Avatar name={m?.display_name ?? '?'} color={m?.avatar_color ?? 'var(--surface-2)'} size={28} />
                      <span className="min-w-0 flex-1">
                        {isPassive(e) ? describeEvent(e) : <><span className="font-semibold">{memberName(house.members, e.actor_id)}</span> {describeEvent(e)}</>}
                      </span>
                      <span className="shrink-0 text-[12px] text-muted">{timeLabel(e.created_at)}</span>
                    </li>
                  )
                })}
              </ul>
            </Card>
          </section>
        ))
      )}
      {events.length > limit && (
        <Button variant="soft" onClick={() => setLimit((l) => l + 120)}>
          Voir plus
        </Button>
      )}
    </div>
  )
}
