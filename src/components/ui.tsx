import { motion } from 'motion/react'
import { Drawer } from 'vaul'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Package, Snowflake, SprayBottle, Tag } from '@phosphor-icons/react'

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

/** Lueurs d'ambiance + grain, derrière tout. */
export function Backdrop() {
  return (
    <>
      <div className="glows" aria-hidden="true">
        <span className="g1" />
        <span className="g2" />
        <span className="g3" />
      </div>
      <svg className="grain" aria-hidden="true" width="100%" height="100%">
        <filter id="hh-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#hh-grain)" />
      </svg>
    </>
  )
}

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx('glass rounded-[24px]', className)} {...rest}>
      {children}
    </div>
  )
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'accent' | 'soft' | 'ghost' | 'danger'; size?: 'md' | 'lg' | 'sm' }

export function Button({ variant = 'soft', size = 'md', className, children, ...rest }: BtnProps) {
  return (
    <button
      className={cx(
        'press inline-flex items-center justify-center gap-2 font-semibold disabled:opacity-40 disabled:pointer-events-none select-none',
        size === 'lg' && 'min-h-[54px] rounded-[18px] px-5 text-[16px]',
        size === 'md' && 'min-h-[44px] rounded-[14px] px-4 text-[15px]',
        size === 'sm' && 'min-h-[36px] rounded-[12px] px-3 text-[14px]',
        variant === 'accent' && 'bg-accent text-accent-ink',
        variant === 'soft' && 'bg-surface-2 border border-line',
        variant === 'ghost' && 'text-accent',
        variant === 'danger' && 'bg-[rgba(255,138,122,0.14)] text-danger',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={cx('press inline-flex h-11 w-11 items-center justify-center rounded-[14px] border border-line bg-surface', className)}
      {...rest}
    >
      {children}
    </button>
  )
}

export function Avatar({ name, color, size = 36, ring }: { name: string; color: string; size?: number; ring?: boolean }) {
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full font-bold', ring && 'border-2 border-bg')}
      style={{ width: size, height: size, background: color, color: '#140f1c', fontSize: size * 0.4 }}
      aria-hidden="true"
    >
      {(name || '?').trim().charAt(0).toUpperCase()}
    </span>
  )
}

/** Anneau à 3 crans pour la jauge « foyer en forme ». */
export function Ring({ level, label }: { level: number; label: string }) {
  const c = 2 * Math.PI * 36
  const filled = (level / 3) * c
  return (
    <div className="relative h-[88px] w-[88px] shrink-0">
      <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={`Foyer en forme : ${label}, ${level} crans sur 3`}>
        <circle cx="44" cy="44" r="36" fill="none" stroke="var(--surface-2)" strokeWidth="8" />
        <motion.circle
          cx="44"
          cy="44"
          r="36"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="8"
          strokeLinecap="round"
          transform="rotate(-90 44 44)"
          initial={false}
          animate={{ strokeDasharray: `${Math.max(filled - 4, 0.01)} ${c}` }}
          transition={{ type: 'spring', stiffness: 120, damping: 20 }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center px-2 text-center text-[13px] font-bold leading-tight">{label}</span>
    </div>
  )
}

/** Onglets segmentés avec la pastille qui glisse. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  id,
}: {
  options: { value: T; label: string; badge?: number }[]
  value: T
  onChange: (v: T) => void
  id: string
}) {
  return (
    <div role="tablist" className="no-scrollbar -mx-5 flex gap-1 overflow-x-auto px-5">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cx('press relative min-h-[40px] shrink-0 rounded-full px-4 text-[14px] font-semibold', active ? 'text-accent-ink' : 'text-muted')}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-full bg-accent"
                transition={{ type: 'spring', stiffness: 500, damping: 40 }}
              />
            )}
            <span className="relative inline-flex items-center gap-1.5">
              {o.label}
              {o.badge ? (
                <span className={cx('rounded-full px-1.5 text-[11px]', active ? 'bg-accent-ink/15' : 'bg-surface-2')}>{o.badge}</span>
              ) : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Feuille du bas, glissable au doigt. */
export function Sheet({
  open,
  onOpenChange,
  title,
  children,
  description,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-black/50" />
        <Drawer.Content
          className="sheet fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[92dvh] max-w-[560px] flex-col rounded-t-[28px] outline-none"
          aria-describedby={description ? undefined : undefined}
        >
          <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-surface-2" aria-hidden="true" />
          <Drawer.Title className="px-5 pt-3 text-[19px] font-bold">{title}</Drawer.Title>
          {description ? <Drawer.Description className="px-5 pt-1 text-[14px] text-muted">{description}</Drawer.Description> : <Drawer.Description className="sr-only">{title}</Drawer.Description>}
          <div className="overflow-y-auto px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-4" data-vaul-no-drag={false}>
            {children}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

export function Stepper({ value, onChange, min = 0, step = 1, label }: { value: number; onChange: (v: number) => void; min?: number; step?: number; label: string }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" aria-label="Moins" className="press h-11 w-11 rounded-[14px] border border-line bg-surface text-[20px]" onClick={() => onChange(Math.max(min, +(value - step).toFixed(2)))}>
        −
      </button>
      <input
        aria-label={label}
        inputMode="decimal"
        className="field w-[72px] text-center font-semibold"
        value={String(value)}
        onChange={(e) => {
          const n = Number(e.target.value.replace(',', '.'))
          if (!Number.isNaN(n)) onChange(n)
        }}
      />
      <button type="button" aria-label="Plus" className="press h-11 w-11 rounded-[14px] border border-line bg-surface text-[20px]" onClick={() => onChange(+(value + step).toFixed(2))}>
        +
      </button>
    </div>
  )
}

export function FridgeIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <rect x="6" y="3" width="12" height="18" rx="2.5" />
      <path d="M6 10h12M9 6.5v1.5M9 13v2.5" />
    </svg>
  )
}

export function LocationIcon({ kind, size = 22 }: { kind: string; size?: number }) {
  if (kind === 'frigo') return <FridgeIcon size={size} />
  if (kind === 'congelateur') return <Snowflake size={size} weight="light" />
  if (kind === 'menage') return <SprayBottle size={size} weight="light" />
  if (kind === 'placards') return <Package size={size} weight="light" />
  return <Tag size={size} weight="light" />
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between">
      <h2 className="m-0 text-[17px] font-semibold">{children}</h2>
      {action}
    </div>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
      <p className="m-0 text-[16px] font-semibold">{title}</p>
      {children ? <div className="text-[14px] text-muted">{children}</div> : null}
    </div>
  )
}

export function UrgencyDot({ urgency }: { urgency: 'expired' | 'soon' | 'opened' | 'ok' }) {
  const color = urgency === 'expired' ? 'var(--color-danger)' : urgency === 'soon' ? 'var(--color-warn)' : urgency === 'opened' ? 'var(--muted)' : 'transparent'
  return <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
}
