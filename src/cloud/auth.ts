import type { AuthChangeEvent, Session, SupabaseClient } from '@supabase/supabase-js'

export type Mode = 'login' | 'signup' | 'forgot' | 'reset' | 'link' | 'resend'
export const minimumLength = 8
export const unavailable = 'Não foi possível conectar ao serviço de acesso. Tente novamente.'
export const unconfirmed = 'Confirme seu e-mail antes de entrar.'
export const expired = 'O link expirou ou já foi usado. Solicite outro para continuar.'

export function authError(error: { code?: string; status?: number }, mode: Mode) {
  if (error.status === 429 || error.code === 'over_email_send_rate_limit') {
    return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.'
  }
  switch (error.code) {
    case 'invalid_credentials': return 'E-mail ou senha incorretos. Confira os dados ou recupere sua senha.'
    case 'email_not_confirmed': return unconfirmed
    case 'email_address_invalid': return 'Confira o endereço de e-mail informado.'
    case 'email_address_not_authorized': return 'O envio para este e-mail ainda não está disponível. Fale com a equipe do Radar Musa.'
    case 'signup_disabled': return 'Os cadastros estão temporariamente fechados.'
    case 'weak_password': return 'Use uma senha mais forte, com letras, números e símbolos.'
    case 'same_password': return 'Escolha uma senha diferente da anterior.'
    case 'otp_expired':
    case 'session_not_found': return expired
    case 'user_already_exists':
    case 'email_exists': return 'Se você já tem uma conta, entre com a sua senha ou use “Esqueci a senha”.'
  }
  if (error.status === 0 || !error.status) return unavailable
  if (mode === 'login') return 'Não foi possível entrar. Confira seu e-mail e sua senha.'
  if (mode === 'reset') return 'Não foi possível atualizar a senha. Solicite um novo link.'
  return 'Não foi possível enviar o e-mail. Tente de novo em alguns minutos.'
}

export function passwordIssue(mode: Mode, password: string, confirmation: string) {
  if (mode !== 'signup' && mode !== 'reset') return null
  if (password.trim().length < minimumLength) return 'Use pelo menos 8 caracteres na senha.'
  if (password !== confirmation) return 'As senhas não coincidem. Confira e tente de novo.'
  return null
}

export function recoveryState(previous: string | null, event: AuthChangeEvent, session: Session | null) {
  if (!session) return null
  if (event === 'PASSWORD_RECOVERY') return session.user.id
  return previous === session.user.id ? previous : null
}

// Não enviar a URL do mapa, o hash de uma sessão ou parâmetros externos no e-mail.
export function redirectUrl(origin: string) {
  return new URL('/', origin).href
}

export async function authenticate(auth: SupabaseClient['auth'], mode: Mode, email: string, password: string, origin: string) {
  const emailRedirectTo = redirectUrl(origin)
  const address = email.trim()
  switch (mode) {
    case 'signup': return auth.signUp({ email: address, password, options: { emailRedirectTo } })
    case 'login': return auth.signInWithPassword({ email: address, password })
    case 'forgot': return auth.resetPasswordForEmail(address, { redirectTo: emailRedirectTo })
    case 'reset': return auth.updateUser({ password })
    case 'resend': return auth.resend({ type: 'signup', email: address, options: { emailRedirectTo } })
    case 'link': return auth.signInWithOtp({ email: address, options: { shouldCreateUser: false, emailRedirectTo } })
  }
}
