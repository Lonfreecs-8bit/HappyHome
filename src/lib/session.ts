import { useSyncExternalStore } from 'react'
import { db, getMeta, setMeta, wipeLocal } from './db'
import { readConfig, supa } from './supabase'
import type { ThemeId } from './types'

export type Phase = 'loading' | 'setup' | 'signedOut' | 'onboarding' | 'ready'

export interface SessionState {
  phase: Phase
  userId: string | null
  email: string | null
  userName: string
  householdId: string | null
  demo: boolean
  /** Assistant de démarrage pas encore fait sur cet appareil. */
  needsStarter: boolean
  online: boolean
  pending: number
  syncing: boolean
  lastSync: string | null
  syncError: string | null
}

let state: SessionState = {
  phase: 'loading',
  userId: null,
  email: null,
  userName: '',
  householdId: null,
  demo: false,
  needsStarter: false,
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  pending: 0,
  syncing: false,
  lastSync: null,
  syncError: null,
}

const listeners = new Set<() => void>()

export function getSession() {
  return state
}

export function patchSession(p: Partial<SessionState>) {
  state = { ...state, ...p }
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useSession() {
  return useSyncExternalStore(subscribe, getSession, getSession)
}

export const DEMO_USER = '00000000-0000-4000-8000-00000000d3e0'
const DEMO_KEY = 'hh-demo'

export function isDemo() {
  return localStorage.getItem(DEMO_KEY) === '1'
}

/** Retrouve le foyer de l'utilisateur, en local puis côté serveur. */
async function findHousehold(userId: string): Promise<string | null> {
  const local = await db.members.where('user_id').equals(userId).first()
  if (local) return local.household_id
  const client = supa()
  if (!client || !navigator.onLine) return null
  const { data, error } = await client.from('members').select('*').eq('user_id', userId).maybeSingle()
  if (error || !data) return null
  await db.members.put(data)
  return data.household_id as string
}

export async function resolveSession() {
  if (isDemo()) {
    const hid = await getMeta<string>('demo-household')
    if (!hid) {
      const { seedDemo } = await import('./demo')
      const id = await seedDemo()
      patchSession({ phase: 'ready', demo: true, userId: DEMO_USER, userName: 'Toi', householdId: id, needsStarter: false })
      return
    }
    patchSession({ phase: 'ready', demo: true, userId: DEMO_USER, userName: 'Toi', householdId: hid })
    return
  }
  if (!readConfig()) {
    patchSession({ phase: 'setup' })
    return
  }
  const client = supa()!
  const { data } = await client.auth.getSession()
  const user = data.session?.user
  if (!user) {
    patchSession({ phase: 'signedOut', userId: null, householdId: null })
    return
  }
  const userName =
    (user.user_metadata?.full_name as string | undefined)?.split(' ')[0] ??
    (user.user_metadata?.name as string | undefined) ??
    user.email?.split('@')[0] ??
    ''
  const hid = await findHousehold(user.id)
  patchSession({
    userId: user.id,
    email: user.email ?? null,
    userName,
    householdId: hid,
    demo: false,
    phase: hid ? 'ready' : 'onboarding',
  })
}

export async function startDemo() {
  localStorage.setItem(DEMO_KEY, '1')
  await wipeLocal()
  await resolveSession()
}

export async function leaveDemo() {
  localStorage.removeItem(DEMO_KEY)
  await wipeLocal()
  patchSession({ demo: false, householdId: null, userId: null })
  await resolveSession()
}

export async function signInWithGoogle() {
  const client = supa()
  if (!client) return
  const { redirectUrl } = await import('./supabase')
  await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: redirectUrl() } })
}

export async function signOut() {
  const client = supa()
  await client?.auth.signOut()
  await wipeLocal()
  patchSession({ phase: 'signedOut', userId: null, householdId: null })
}

export async function markStarterDone() {
  await setMeta('starter-done', true)
  patchSession({ needsStarter: false })
}

export function themeFor(theme: string | undefined): ThemeId {
  return theme === 'braise' || theme === 'brume' ? theme : 'nuit'
}
