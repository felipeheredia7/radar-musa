import { createClient, type Session } from '@supabase/supabase-js'
import { create } from 'zustand'
import { recoveryState } from './auth'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const callback = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.hash.slice(1))
export const badLink = callback.has('error') || callback.has('error_code')

export const supabase = url && key ? createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
}) : null

interface AuthState {
  ready: boolean
  session: Session | null
  recoveryFor: string | null
}

export const useAuth = create<AuthState>(() => ({ ready: !supabase, session: null, recoveryFor: null }))

if (supabase && typeof window !== 'undefined') {
  // O evento de recuperação pode chegar logo depois de INITIAL_SESSION.
  const fromRecovery = callback.get('type') === 'recovery' && callback.has('access_token')
  supabase.auth.onAuthStateChange((event, session) => {
    useAuth.setState((s) => ({
      ready: true,
      session,
      recoveryFor: fromRecovery && !s.ready && session
        ? session.user.id
        : recoveryState(s.recoveryFor, event, session),
    }))
    if (badLink && event === 'INITIAL_SESSION') {
      history.replaceState(history.state, '', location.pathname + location.search)
    }
  })
}

export async function signOut() {
  if (!supabase) return
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) throw error
}
