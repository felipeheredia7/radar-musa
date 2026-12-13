import { createClient, type Session } from '@supabase/supabase-js'
import { create } from 'zustand'

// Conexão com o Supabase: login por e-mail e os dados de cada revendedora (protegidos por RLS).
// A chave publicável é pública por desenho; a chave secreta nunca entra no app.

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase = url && key ? createClient(url, key, { auth: { persistSession: true, detectSessionInUrl: true } }) : null

interface AuthState {
  ready: boolean
  session: Session | null
}

export const useAuth = create<AuthState>(() => ({ ready: !supabase, session: null }))

if (supabase) {
  void supabase.auth.getSession().then(({ data }) => useAuth.setState({ ready: true, session: data.session }))
  supabase.auth.onAuthStateChange((_event, session) => useAuth.setState({ ready: true, session }))
}

/** Envia o link de acesso para o e-mail; o link volta para este endereço já logado. */
export async function sendLoginLink(email: string): Promise<string | null> {
  if (!supabase) return 'Login indisponível neste ambiente.'
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${location.origin}/` } })
  if (!error) return null
  if (/rate limit/i.test(error.message)) return 'Muitos pedidos de acesso em pouco tempo. Espere alguns minutos e tente de novo.'
  return 'Não foi possível enviar o link agora. Confira o e-mail e tente de novo.'
}

export async function signOut() {
  await supabase?.auth.signOut()
}
