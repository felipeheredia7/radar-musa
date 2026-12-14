import { afterEach, describe, expect, it, vi } from 'vitest'
import { createClient, type Session } from '@supabase/supabase-js'
import { checkAccess } from '../../server/auth'
import { authenticate, authError, passwordIssue, recoveryState } from './auth'

const url = 'https://radar-test.supabase.invalid'
const env = { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: 'public-example' }
const origin = 'https://radar.example.invalid'
const email = 'aluna@example.invalid'
const password = 'apenas-para-testes'
const user = { id: 'conta-a', email, is_anonymous: false }
const session = { user } as Session

afterEach(() => vi.unstubAllGlobals())

function mockClient() {
  const calls: { path: string; body: Record<string, unknown>; redirect: string | null }[] = []
  const client = createClient(url, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, options) => {
        const target = new URL(String(input))
        const path = target.pathname
        const body = JSON.parse(String(options?.body ?? '{}'))
        calls.push({ path, body, redirect: target.searchParams.get('redirect_to') })
        if (path.endsWith('/token')) return Response.json({
          access_token: 'token-de-teste', token_type: 'bearer', expires_in: 3600, refresh_token: 'refresh-de-teste', user,
        })
        if (path.endsWith('/logout')) return new Response(null, { status: 204 })
        if (path.endsWith('/signup') || path.endsWith('/user')) return Response.json(user)
        return Response.json({})
      },
    },
  })
  return { auth: client.auth, calls }
}

describe('Radar Musa · acesso', () => {
  it('recusa senhas curtas ou divergentes sem invalidar senhas de contas antigas', () => {
    expect(passwordIssue('signup', 'curta', 'curta')).toContain('8 caracteres')
    expect(passwordIssue('reset', password, 'outra')).toContain('não coincidem')
    expect(passwordIssue('login', 'antiga', '')).toBeNull()
    expect(passwordIssue('signup', password, password)).toBeNull()
  })

  it('cadastra, mantém a conta bloqueada até a confirmação e permite reenviar o e-mail', async () => {
    const { auth, calls } = mockClient()
    const result = await authenticate(auth, 'signup', ' ' + email + ' ', password, origin)
    expect(result.error).toBeNull()
    expect((await auth.getSession()).data.session).toBeNull()
    expect(calls[0]).toMatchObject({ path: '/auth/v1/signup', body: { email, password }, redirect: origin + '/' })
    await authenticate(auth, 'resend', email, '', origin)
    expect(calls[1]).toMatchObject({ path: '/auth/v1/resend', body: { type: 'signup', email }, redirect: origin + '/' })
  })

  it('entra com senha, troca a senha na sessão ativa e encerra a sessão', async () => {
    const { auth, calls } = mockClient()
    expect((await authenticate(auth, 'login', email, password, origin)).error).toBeNull()
    expect((await auth.getSession()).data.session?.user.id).toBe(user.id)
    expect(calls[0]).toMatchObject({ path: '/auth/v1/token', body: { email, password } })
    expect((await authenticate(auth, 'reset', '', 'nova-' + password, origin)).error).toBeNull()
    expect(calls[1]).toMatchObject({ path: '/auth/v1/user', body: { password: 'nova-' + password } })
    await auth.signOut({ scope: 'local' })
    expect((await auth.getSession()).data.session).toBeNull()
  })

  it('usa links distintos de recuperação e de acesso e não cria contas via link', async () => {
    const { auth, calls } = mockClient()
    await authenticate(auth, 'forgot', email, '', origin)
    await authenticate(auth, 'link', email, '', origin)
    expect(calls[0]).toMatchObject({ path: '/auth/v1/recover', redirect: origin + '/', body: { email } })
    expect(calls[1]).toMatchObject({ path: '/auth/v1/otp', redirect: origin + '/', body: { email, create_user: false } })
  })

  it('mantém a recuperação durante a renovação da sessão e a encerra na troca de conta', () => {
    expect(recoveryState(null, 'PASSWORD_RECOVERY', session)).toBe(user.id)
    expect(recoveryState(user.id, 'INITIAL_SESSION', session)).toBe(user.id)
    expect(recoveryState(user.id, 'TOKEN_REFRESHED', session)).toBe(user.id)
    expect(recoveryState('conta-b', 'SIGNED_IN', session)).toBeNull()
    expect(recoveryState(user.id, 'SIGNED_OUT', null)).toBeNull()
  })

  it('explica erros de envio e senha em português', () => {
    expect(authError({ code: 'invalid_credentials' }, 'login')).toContain('E-mail ou senha')
    expect(authError({ status: 429 }, 'resend')).toContain('Aguarde')
    expect(authError({ code: 'email_address_not_authorized' }, 'signup')).toContain('envio')
    expect(authError({ code: 'email_not_confirmed' }, 'login')).toContain('Confirme')
  })
})

describe('API de buscas', () => {
  it('bloqueia sem autenticação ou configuração, antes de chamar o serviço', async () => {
    const request = vi.fn()
    vi.stubGlobal('fetch', request)
    expect(await checkAccess(undefined, env)).toBe(401)
    expect(await checkAccess('Bearer exemplo', {})).toBe(503)
    expect(request).not.toHaveBeenCalled()
  })

  it('só aceita a identidade confirmada pelo Supabase do servidor', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json(user))
      .mockResolvedValueOnce(Response.json({ ...user, is_anonymous: true }))
      .mockResolvedValueOnce(Response.json({ message: 'invalid' }, { status: 401 }))
    vi.stubGlobal('fetch', request)
    expect(await checkAccess('Bearer exemplo', env)).toBe(200)
    expect(request.mock.calls[0][0]).toBe(url + '/auth/v1/user')
    expect(new Headers(request.mock.calls[0][1].headers).get('authorization')).toBe('Bearer exemplo')
    expect(await checkAccess('Bearer anonimo', env)).toBe(401)
    expect(await checkAccess('Bearer expirado', env)).toBe(401)
  })
})
