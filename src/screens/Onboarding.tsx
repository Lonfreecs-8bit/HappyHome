import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { supa } from '../lib/supabase'
import { markStarterDone, patchSession, resolveSession, signOut, useSession } from '../lib/session'
import { AVATAR_COLORS } from '../lib/catalog'
import { AuthLayout, BrandMark } from '../components/Brand'
import { Button, Card, cx } from '../components/ui'
import type { ThemeId } from '../lib/types'

const THEMES: { id: ThemeId; name: string; bg: string; glow: string; accent: string }[] = [
  { id: 'nuit', name: 'Nuit violette', bg: '#0C0A12', glow: 'rgba(124,77,255,0.8)', accent: '#B69CFF' },
  { id: 'braise', name: 'Braise', bg: '#110C09', glow: 'rgba(244,140,70,0.75)', accent: '#F4A462' },
  { id: 'brume', name: 'Brume verte', bg: '#090E0D', glow: 'rgba(70,200,160,0.6)', accent: '#7FE0BE' },
]

export default function Onboarding() {
  const session = useSession()
  const [step, setStep] = useState<'profil' | 'foyer'>('profil')
  const [name, setName] = useState(session.userName)
  const [theme, setTheme] = useState<ThemeId>('nuit')
  const [mode, setMode] = useState<'create' | 'join'>('create')
  const [hhName, setHhName] = useState('Notre coloc')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const pickTheme = (t: ThemeId) => {
    setTheme(t)
    document.documentElement.dataset.theme = t
    localStorage.setItem('hh-theme', t)
  }

  const go = async () => {
    const client = supa()
    if (!client) return
    setBusy(true)
    setError('')
    const color = mode === 'create' ? AVATAR_COLORS[0] : AVATAR_COLORS[2]
    const { data, error: err } =
      mode === 'create'
        ? await client.rpc('create_household', { p_name: hhName, p_display_name: name.trim(), p_color: color })
        : await client.rpc('join_household', { p_code: code, p_display_name: name.trim(), p_color: color })
    if (err || !data) {
      setBusy(false)
      setError(err?.message ?? 'Une erreur est survenue.')
      return
    }
    await client.from('members').update({ theme }).eq('household_id', (data as { id: string }).id).eq('user_id', session.userId!)
    // Rejoindre un foyer déjà rempli : pas besoin de l'assistant.
    if (mode === 'join') await markStarterDone()
    else patchSession({ needsStarter: true })
    await resolveSession()
    setBusy(false)
  }

  return (
    <AuthLayout>
      <BrandMark />
      <AnimatePresence mode="wait" initial={false}>
        {step === 'profil' ? (
          <motion.div key="profil" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }} className="flex flex-col gap-6">
            <h1 className="m-0 text-[30px] font-bold tracking-[-0.02em]">Bienvenue</h1>
            <label className="flex flex-col gap-2">
              <span className="text-[13px] text-muted">Ton prénom</span>
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />
            </label>
            <div className="flex flex-col gap-2">
              <span className="text-[13px] text-muted">Ton thème (modifiable plus tard)</span>
              <div className="grid grid-cols-3 gap-2">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    aria-pressed={theme === t.id}
                    onClick={() => pickTheme(t.id)}
                    className={cx('press flex h-[104px] flex-col justify-end rounded-[18px] border p-2.5 text-left', theme === t.id ? 'border-ink' : 'border-line')}
                    style={{ background: `radial-gradient(circle at 20% 15%, ${t.glow} 0%, transparent 65%), ${t.bg}` }}
                  >
                    <span className="mb-auto h-3 w-3 rounded-full" style={{ background: t.accent }} aria-hidden="true" />
                    <span className="text-[13px] font-semibold text-white">{t.name}</span>
                  </button>
                ))}
              </div>
            </div>
            <Button variant="accent" size="lg" disabled={!name.trim()} onClick={() => setStep('foyer')}>
              Continuer
            </Button>
          </motion.div>
        ) : (
          <motion.div key="foyer" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2 }} className="flex flex-col gap-6">
            <h1 className="m-0 text-[30px] font-bold tracking-[-0.02em]">Ton foyer</h1>
            <div className="grid grid-cols-2 gap-2" role="tablist">
              {(['create', 'join'] as const).map((m) => (
                <button
                  key={m}
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  className={cx('press min-h-[48px] rounded-[14px] border text-[15px] font-semibold', mode === m ? 'border-accent bg-accent-soft' : 'border-line bg-surface text-muted')}
                >
                  {m === 'create' ? 'Créer' : 'Rejoindre'}
                </button>
              ))}
            </div>
            <Card className="flex flex-col gap-4 p-5">
              {mode === 'create' ? (
                <label className="flex flex-col gap-2">
                  <span className="text-[13px] text-muted">Nom du foyer</span>
                  <input className="field" value={hhName} onChange={(e) => setHhName(e.target.value)} />
                  <span className="text-[13px] text-muted">Tu recevras un code à 6 caractères à donner à ton coloc.</span>
                </label>
              ) : (
                <label className="flex flex-col gap-2">
                  <span className="text-[13px] text-muted">Code reçu</span>
                  <input
                    className="field text-center font-mono text-[24px] font-bold uppercase tracking-[0.3em]"
                    value={code}
                    maxLength={6}
                    onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    autoCapitalize="characters"
                    autoCorrect="off"
                    inputMode="text"
                    placeholder="ABC234"
                  />
                </label>
              )}
              {error && <p className="m-0 text-[14px] text-danger" role="alert">{error}</p>}
              <Button variant="accent" size="lg" disabled={busy || (mode === 'join' ? code.length !== 6 : !hhName.trim())} onClick={() => void go()}>
                {mode === 'create' ? 'Créer le foyer' : 'Rejoindre'}
              </Button>
            </Card>
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => setStep('profil')}>
                Retour
              </Button>
              <Button variant="ghost" className="text-muted" onClick={() => void signOut()}>
                Changer de compte
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </AuthLayout>
  )
}
