import { lazy, Suspense, useEffect } from 'react'
import { Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Toaster } from 'sonner'
import { resolveSession, themeFor, useSession } from './lib/session'
import { supa } from './lib/supabase'
import { startSync } from './lib/sync'
import { useHouse } from './lib/hooks'
import { Backdrop } from './components/ui'
import { TabBar } from './components/TabBar'
import { AddSheet } from './components/AddSheet'
import { ProductSheet } from './components/ProductSheet'
import { UpdatePrompt } from './components/UpdatePrompt'
import { BadgeWatcher } from './components/BadgeWatcher'
import Home from './screens/Home'
import Stock from './screens/Stock'
import Shopping from './screens/Shopping'
import Activity from './screens/Activity'
import Settings from './screens/Settings'
import Setup from './screens/Setup'
import Login from './screens/Login'
import Onboarding from './screens/Onboarding'
import Starter from './screens/Starter'
import { useUi } from './lib/ui-store'

const ScanView = lazy(() => import('./components/ScanView'))

const THEME_BG: Record<string, string> = { nuit: '#0C0A12', braise: '#110C09', brume: '#090E0D' }

function applyTheme(theme: string) {
  document.documentElement.dataset.theme = theme
  localStorage.setItem('hh-theme', theme)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_BG[theme] ?? '#0C0A12')
}

export default function App() {
  const session = useSession()

  useEffect(() => {
    void resolveSession().then(() => {
      // Nettoie l'adresse après le retour de Google.
      if (window.location.search.includes('code=')) {
        window.history.replaceState(null, '', window.location.pathname + window.location.hash)
      }
    })
    const client = supa()
    const sub = client?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') void resolveSession()
    })
    return () => sub?.data.subscription.unsubscribe()
  }, [])

  return (
    <>
      <Backdrop />
      <div className="relative z-[2]">
        {session.phase === 'loading' && <div className="min-h-dvh" />}
        {session.phase === 'setup' && <Setup />}
        {session.phase === 'signedOut' && <Login />}
        {session.phase === 'onboarding' && <Onboarding />}
        {session.phase === 'ready' && (session.needsStarter ? <Starter /> : <Shell />)}
      </div>
      <Toaster position="top-center" offset={16} gap={8} duration={4000} />
      <UpdatePrompt />
    </>
  )
}

function Shell() {
  const session = useSession()
  const house = useHouse()
  const ui = useUi()
  const location = useLocation()

  useEffect(() => startSync(), [session.householdId, session.demo])

  const theme = themeFor(house?.me?.theme)
  useEffect(() => applyTheme(theme), [theme])

  return (
    <div className="min-h-dvh lg:pl-[104px]">
      <AnimatePresence mode="wait" initial={false}>
        <motion.main
          key={location.pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          className="mx-auto w-full max-w-[1100px] px-5 pb-[calc(120px+env(safe-area-inset-bottom))] pt-[calc(20px+env(safe-area-inset-top))] lg:px-10 lg:pb-12 lg:pt-10"
        >
          <Routes location={location}>
            <Route path="/" element={<Home />} />
            <Route path="/stock" element={<Stock />} />
            <Route path="/courses" element={<Shopping />} />
            <Route path="/activite" element={<Activity />} />
            <Route path="/reglages" element={<Settings />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </motion.main>
      </AnimatePresence>
      <TabBar />
      <AddSheet />
      <ProductSheet />
      <BadgeWatcher />
      {ui.scanOpen && (
        <Suspense fallback={null}>
          <ScanView />
        </Suspense>
      )}
    </div>
  )
}
