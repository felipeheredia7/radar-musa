import { useEffect, useState, type ReactNode } from 'react'
import { AccountContext } from './account'
import { Brand } from '../components/Brand'
import { signOut, supabase, useAuth } from './supabase'
import { flushChanges, startSync, stopSync } from './sync'
import { Login } from './Login'

function Loading({ text }: { text: string }) {
  return <main role="status" className="loading"><Brand />{text}</main>
}

function Account({ id, children }: { id: string; children: ReactNode }) {
  const [phase, setPhase] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    void startSync(id).then(
      () => { if (active) setPhase('ready') },
      () => { if (active) setPhase('failed') },
    )
    return () => {
      active = false
      stopSync()
    }
  }, [id, attempt])

  async function exit(discard = false) {
    if (leaving) return
    setLeaving(true)
    setError('')
    try {
      if (!discard) {
        try {
          await flushChanges()
        } catch {
          setError('save')
          return
        }
      }
      await signOut()
    } catch {
      setError('exit')
    } finally {
      setLeaving(false)
    }
  }

  return (
    <>
      {phase === 'loading' && <Loading text="Abrindo sua conta…" />}
      {phase === 'failed' && <main className="loading">
        <Brand />
        <span role="alert">Não foi possível carregar sua conta.</span>
        <button className="btn-gold" onClick={() => { setPhase('loading'); setAttempt(attempt + 1) }}>Tentar novamente</button>
        <button className="btn-ghost" onClick={() => void exit()}>Sair da conta</button>
      </main>}
      {phase === 'ready' && <AccountContext.Provider value={() => void exit()}>{children}</AccountContext.Provider>}
      {(leaving || error) && <div className="account-notice" role="alert">
        {leaving ? 'Saindo…' : error === 'save' ? 'Há alterações que não foram salvas.' : 'Não foi possível sair. Confira sua conexão.'}
        {!leaving && <>
          <button className="btn-gold" onClick={() => void exit()}>Tentar novamente</button>
          {error === 'save' && <button className="btn-ghost" onClick={() => void exit(true)}>Sair sem salvar</button>}
          <button className="btn-ghost" onClick={() => setError('')}>Voltar</button>
        </>}
      </div>}
    </>
  )
}

export function Gate({ children }: { children: ReactNode }) {
  const { ready, session, recoveryFor } = useAuth()
  if (!supabase) return <Loading text="Acesso indisponível. Verifique a configuração do Supabase." />
  if (!ready) return <Loading text="Verificando acesso…" />
  if (!session) return <Login key="login" />
  if (recoveryFor === session.user.id) return <Login key={recoveryFor} recovery />
  return <Account key={session.user.id} id={session.user.id}>{children}</Account>
}
