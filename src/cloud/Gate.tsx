import { useEffect, type ReactNode } from 'react'
import { supabase, useAuth } from './supabase'
import { startSync, stopSync } from './sync'
import { Login } from './Login'

/** Mostra o app só para quem entrou; liga a sincronização da conta. */
export function Gate({ children }: { children: ReactNode }) {
  const { ready, session } = useAuth()
  const userId = session?.user.id ?? null
  useEffect(() => {
    if (!userId) return
    void startSync(userId)
    return () => stopSync()
  }, [userId])
  if (!supabase) return <>{children}</>
  if (!ready) return null
  if (!session) return <Login />
  return <>{children}</>
}
