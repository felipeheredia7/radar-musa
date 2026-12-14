import { createClient } from '@supabase/supabase-js'

export type AuthEnv = Record<string, string | undefined>

// A API confere a sessão com o projeto configurado no servidor, sem usar uma chave administrativa.
export async function checkAccess(authorization: string | undefined, env: AuthEnv): Promise<200 | 401 | 503> {
  const token = /^Bearer ([^\s]+)$/i.exec(authorization ?? '')?.[1]
  if (!token) return 401
  const url = env.VITE_SUPABASE_URL?.trim()
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (!url || !key) return 503
  try {
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(6000) }) },
    })
    const { data, error } = await client.auth.getUser(token)
    if (error && (!error.status || error.status >= 500 || error.status === 429)) return 503
    return !error && data.user?.id && !data.user.is_anonymous ? 200 : 401
  } catch {
    return 503
  }
}
