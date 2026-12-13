import { useState, type FormEvent } from 'react'
import { Brand } from '../components/Brand'
import { sendLoginLink } from './supabase'

/** Entrada da revendedora: link de acesso por e-mail, sem senha. */
export function Login() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const err = await sendLoginLink(email.trim())
    setBusy(false)
    if (err) setError(err)
    else setSent(true)
  }

  return (
    <main className="login grain">
      <Brand />
      <h1 className="login__title">
        Entre no <span className="metal-text">Radar Musa</span>
      </h1>
      {sent ? (
        <p className="login__text" role="status">
          Enviamos um link de acesso para <strong>{email.trim()}</strong>. Abra o e-mail neste aparelho e toque no link.
        </p>
      ) : (
        <form className="login__form" onSubmit={submit}>
          <p className="login__text">Seus parceiros, campanhas e clientes ficam guardados na sua conta, em qualquer aparelho.</p>
          <label className="login__label" htmlFor="login-email">
            Seu e-mail
          </label>
          <input
            id="login-email"
            className="login__input"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-describedby={error ? 'login-error' : undefined}
          />
          {error && (
            <p id="login-error" className="login__error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn-gold login__cta" disabled={busy}>
            {busy ? 'Enviando…' : 'Receber link de acesso'}
          </button>
        </form>
      )}
    </main>
  )
}
