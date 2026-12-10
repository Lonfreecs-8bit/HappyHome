export function BrandMark({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect x="1" y="1" width="62" height="62" rx="18" fill="var(--surface-2)" stroke="var(--border)" />
      <path d="M18 30 32 19l14 11v14a2 2 0 0 1-2 2h-7v-9h-10v9h-7a2 2 0 0 1-2-2z" fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinejoin="round" />
    </svg>
  )
}

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[460px] flex-col justify-center gap-8 px-6 py-[calc(32px+env(safe-area-inset-top))]">
      {children}
    </div>
  )
}
