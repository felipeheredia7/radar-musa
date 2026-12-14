import { useState, type FormEvent } from 'react'
import { Brand } from '../components/Brand'
import { authenticate, authError, expired, minimumLength, passwordIssue, unavailable, unconfirmed, type Mode } from './auth'
import { badLink, signOut, supabase, useAuth } from './supabase'
import '../styles/login.css'

const copy = {
  login: ['Entrar na sua conta', 'Acesse seus parceiros, campanhas e clientes.', 'Entrar'],
  signup: ['Criar sua conta', 'Cadastre seu e-mail e escolha uma senha para acessar o Radar Musa.', 'Criar conta'],
  forgot: ['Recuperar senha', 'Informe o e-mail da sua conta para criar uma nova senha.', 'Enviar link de recuperação'],
  reset: ['Definir nova senha', 'Escolha uma nova senha para sua conta.', 'Salvar nova senha'],
  link: ['Entrar sem senha', 'Use o e-mail da sua conta para receber um link de acesso.', 'Receber link de acesso'],
  resend: ['Confirmar e-mail', 'Informe o endereço usado no cadastro.', 'Reenviar confirmação'],
}

function Eye({ open }: { open: boolean }) {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {open && <path d="M3 3l18 18" />}
    </svg>
  )
}

export function Login({ recovery = false }: { recovery?: boolean }) {
  const [mode, setMode] = useState<Mode>(recovery ? 'reset' : 'login')
  const [email, setEmail] = useState('')
  const [visible, setVisible] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(badLink && !recovery ? expired : null)
  const [busy, setBusy] = useState(false)
  const [title, intro, action] = copy[mode]
  const creating = mode === 'signup' || mode === 'reset'
  const confirmation = mode === 'signup' || mode === 'resend'
  const go = (next: Mode) => {
    setMode(next)
    setError(null)
    setVisible(false)
    setSent(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !supabase) return
    const form = new FormData(event.currentTarget)
    const address = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    const issue = passwordIssue(mode, password, String(form.get('confirm') ?? ''))
    if (issue) return setError(issue)
    setEmail(address)
    setBusy(true)
    setError(null)
    try {
      const result = await authenticate(supabase.auth, mode, address, password, location.origin)
      if (result.error) {
        setError(authError(result.error, mode))
      } else if (mode === 'reset') {
        useAuth.setState({ recoveryFor: null })
      } else if (mode !== 'login' && !(result.data && 'session' in result.data && result.data.session)) {
        setSent(true)
      }
    } catch {
      setError(unavailable)
    } finally {
      setBusy(false)
    }
  }

  async function back() {
    if (!recovery) return go('login')
    setBusy(true)
    try {
      await signOut()
    } catch {
      setError('Não foi possível sair. Verifique sua conexão e tente de novo.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login grain">
      <div className="login__art" aria-hidden="true">
        <div className="login__sweep" />
        <div className="login__points" />
        <div className="login__dial" />
        <i /><i /><i /><i /><i />
      </div>
      <section className="login__panel" aria-labelledby="login-title">
        <Brand />
        <div aria-live="polite">
          <h1 id="login-title">{sent ? 'Confira seu e-mail' : title}</h1>
          {sent ? (
            <p className="login__text" role="status">
              {confirmation ? 'Para ativar a conta, abra o link de confirmação enviado para ' :
                'Se houver uma conta para '}
              <strong>{email.trim()}</strong>{confirmation ? '.' : mode === 'forgot' ? ', você receberá um link para redefinir sua senha.' : ', você receberá um link para entrar.'}
              {' '}Confira também a pasta de spam.
            </p>
          ) : <p className="login__text">{intro}</p>}
        </div>
        {sent ? (
          <div className="login__actions">
            <button type="button" className="btn-gold login__cta" onClick={() => go('login')}>Voltar ao login</button>
            <button type="button" className="login__link" onClick={() => go(confirmation ? 'resend' : mode)}>
              {confirmation ? 'Reenviar confirmação' : 'Solicitar outro link'}
            </button>
          </div>
        ) : (
          <form key={mode} className="login__form" onSubmit={submit} aria-busy={busy}>
            {!recovery && <div>
              <label htmlFor="login-email">E-mail</label>
              <input id="login-email" name="email" type="email" required autoComplete="username" autoCapitalize="none"
                spellCheck={false} maxLength={254} value={email} placeholder="seu@email.com" readOnly={busy}
                onChange={(event) => setEmail(event.target.value)} />
            </div>}
            {(mode === 'login' || creating) && (
              <div>
                <div className="login__row">
                  <label htmlFor="login-password">{recovery ? 'Nova senha' : 'Senha'}</label>
                  {mode === 'login' && <button type="button" className="login__link" disabled={busy} onClick={() => go('forgot')}>Esqueci a senha</button>}
                </div>
                <div className="login__password">
                  <input id="login-password" name="password" type={visible ? 'text' : 'password'} required readOnly={busy}
                    autoComplete={creating ? 'new-password' : 'current-password'} minLength={creating ? minimumLength : undefined}
                    placeholder={creating ? 'Pelo menos 8 caracteres' : 'Digite sua senha'} />
                  <button type="button" aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'} onClick={() => setVisible(!visible)}><Eye open={visible} /></button>
                </div>
              </div>
            )}
            {creating && <div>
              <label htmlFor="login-confirm">Confirmar senha</label>
              <input id="login-confirm" name="confirm" type={visible ? 'text' : 'password'} autoComplete="new-password" required
                readOnly={busy} placeholder="Digite a senha novamente" />
            </div>}
            {error && <div className="login__error" role="alert">{error}
              {error === unconfirmed && <button type="button" className="login__link" onClick={() => go('resend')}>Reenviar confirmação</button>}
            </div>}
            <button type="submit" className="btn-gold login__cta" disabled={busy}>
              {busy ? 'Aguarde…' : action}
              {!busy && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 12h16m-6-6 6 6-6 6" />
              </svg>}
            </button>
            {mode === 'login' ?
              <button type="button" className="login__alternative" disabled={busy} onClick={() => go('link')}>
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <rect x="2" y="4.5" width="20" height="15" rx="3" /><path d="m3 7 9 6 9-6" />
                </svg>
                Entrar com link por e-mail
              </button> :
              <button type="button" className="login__link" disabled={busy} onClick={back}>{recovery ? 'Cancelar e sair' : 'Voltar ao login'}</button>}
          </form>
        )}
        {mode === 'login' && !sent && (
          <div className="login__footer">Ainda não tem conta? <button className="login__link" type="button" disabled={busy} onClick={() => go('signup')}>Criar conta</button></div>
        )}
      </section>
    </main>
  )
}
