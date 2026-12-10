import { useEffect } from 'react'
import { toast } from 'sonner'
import { Medal } from '@phosphor-icons/react'
import { useHouse } from '../lib/hooks'
import { badges } from '../lib/rules'

const SEEN = 'hh-badges-seen'

/** Montre une seule fois chaque badge obtenu, avec un reflet discret. */
export function BadgeWatcher() {
  const house = useHouse()
  useEffect(() => {
    if (!house) return
    const list = badges(house.events, house.members.length).filter((b) => b.earned)
    const raw = localStorage.getItem(SEEN)
    const seen = new Set<string>(raw ? JSON.parse(raw) : [])
    // Premier passage sur cet appareil : on note sans fêter.
    if (raw === null) {
      localStorage.setItem(SEEN, JSON.stringify(list.map((b) => b.id)))
      return
    }
    const fresh = list.filter((b) => !seen.has(b.id))
    if (!fresh.length) return
    for (const b of fresh) {
      seen.add(b.id)
      toast.custom(() => (
        <div className="glass-bar relative flex w-[340px] items-center gap-3 overflow-hidden rounded-[18px] px-4 py-3 shine">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
            <Medal size={22} weight="fill" />
          </span>
          <span className="flex flex-col">
            <span className="text-[15px] font-semibold">Badge : {b.name}</span>
            <span className="text-[13px] text-muted">{b.hint}</span>
          </span>
        </div>
      ), { duration: 5000 })
    }
    localStorage.setItem(SEEN, JSON.stringify([...seen]))
  }, [house])
  return null
}
