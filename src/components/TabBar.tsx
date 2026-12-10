import { NavLink } from 'react-router-dom'
import { motion } from 'motion/react'
import { Barcode, ClockCounterClockwise, GearSix, House, Package, ShoppingCartSimple } from '@phosphor-icons/react'
import { useHouse } from '../lib/hooks'
import { openScan } from '../lib/ui-store'
import { isPresent, itemUrgency } from '../lib/rules'
import { cx } from './ui'

const TABS = [
  { to: '/', label: 'Accueil', Icon: House },
  { to: '/stock', label: 'Stock', Icon: Package },
  { to: '/courses', label: 'Courses', Icon: ShoppingCartSimple },
  { to: '/activite', label: 'Activité', Icon: ClockCounterClockwise },
]

function useCounts() {
  const house = useHouse()
  const toBuy = house?.shopping.filter((s) => !s.deleted_at && s.status === 'to_buy').length ?? 0
  const urgent = house?.items.filter((i) => isPresent(i) && ['expired', 'soon'].includes(itemUrgency(i))).length ?? 0
  return { toBuy, urgent }
}

function TabLink({ to, label, Icon, badge, rail }: { to: string; label: string; Icon: typeof House; badge?: number; rail?: boolean }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      aria-label={badge ? `${label}, ${badge}` : label}
      className={({ isActive }) =>
        cx(
          'press relative flex items-center justify-center',
          rail ? 'h-14 w-14 rounded-[18px]' : 'h-12 w-12 rounded-full',
          isActive ? 'text-ink' : 'text-muted',
        )
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId={rail ? 'tab-rail' : 'tab-pill'}
              className={cx('absolute inset-0 bg-accent-soft', rail ? 'rounded-[18px]' : 'rounded-full')}
              style={{ boxShadow: '0 0 22px var(--accent-soft)' }}
              transition={{ type: 'spring', stiffness: 520, damping: 38 }}
            />
          )}
          <Icon size={23} weight={isActive ? 'regular' : 'light'} className="relative" />
          {badge ? <span className="absolute right-2 top-2 h-[7px] w-[7px] rounded-full bg-accent" aria-hidden="true" /> : null}
        </>
      )}
    </NavLink>
  )
}

function ScanButton({ rail }: { rail?: boolean }) {
  return (
    <button
      onClick={openScan}
      aria-label="Scanner un produit"
      className={cx('press flex items-center justify-center bg-accent text-accent-ink', rail ? 'h-14 w-14 rounded-[18px]' : 'h-14 w-14 rounded-full')}
      style={{ boxShadow: '0 0 0 4px var(--accent-soft), 0 8px 28px var(--accent-soft)' }}
    >
      <Barcode size={25} weight="regular" />
    </button>
  )
}

export function TabBar() {
  const { toBuy } = useCounts()
  return (
    <>
      <nav
        aria-label="Navigation principale"
        className="glass-bar fixed inset-x-5 z-30 mx-auto flex h-[68px] max-w-[440px] items-center justify-around rounded-[34px] px-2 lg:hidden"
        style={{ bottom: 'calc(16px + env(safe-area-inset-bottom))' }}
      >
        <TabLink {...TABS[0]} />
        <TabLink {...TABS[1]} />
        <ScanButton />
        <TabLink {...TABS[2]} badge={toBuy} />
        <TabLink {...TABS[3]} />
      </nav>
      <nav
        aria-label="Navigation principale"
        className="glass-bar fixed bottom-5 left-5 top-5 z-30 hidden w-[76px] flex-col items-center gap-3 rounded-[38px] py-5 lg:flex"
      >
        <ScanButton rail />
        <span className="my-1 h-px w-8 bg-line" aria-hidden="true" />
        {TABS.map((t) => (
          <TabLink key={t.to} {...t} rail badge={t.to === '/courses' ? toBuy : undefined} />
        ))}
        <span className="flex-1" />
        <TabLink to="/reglages" label="Réglages" Icon={GearSix} rail />
      </nav>
    </>
  )
}
