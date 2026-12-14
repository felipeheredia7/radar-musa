import { afterEach, describe, expect, it, vi } from 'vitest'
import { useOps } from '../state/ops'
import { flushChanges, startSync, stopSync } from './sync'

const api = vi.hoisted(() => ({ getUser: vi.fn(), read: vi.fn(), save: vi.fn() }))
vi.mock('./supabase', () => ({
  supabase: {
    auth: { getUser: api.getUser },
    from(table: string) {
      const query = {
        select: () => query,
        eq(column: string, id: string) {
          const response = api.read(table, column, id)
          return Object.assign(Promise.resolve(response), {
            maybeSingle: () => response,
            order: () => response,
          })
        },
        upsert: (row: unknown) => api.save(table, row),
      }
      return query
    },
  },
}))

afterEach(() => {
  stopSync()
  vi.resetAllMocks()
})

function enter(id: string) {
  api.getUser.mockResolvedValueOnce({ data: { user: { id } }, error: null })
  return startSync(id)
}

describe('troca de conta', () => {
  it('ignora a resposta atrasada de uma conta depois de entrar com outra', async () => {
    let release!: () => void
    const waiting = new Promise<void>((resolve) => { release = resolve })
    api.read.mockImplementation(async (table, _, id) => {
      if (id === 'anterior') await waiting
      return { data: table === 'profiles' ? { seller_name: id } : [] }
    })
    const previous = enter('anterior')
    await vi.waitFor(() => expect(api.read).toHaveBeenCalledTimes(6))
    await enter('atual')
    release()
    await previous
    expect(useOps.getState()).toMatchObject({ accountId: 'atual', sellerName: 'atual' })
    for (const [table, column] of api.read.mock.calls) expect(column).toBe(table === 'profiles' ? 'id' : 'owner')
    stopSync()
    expect(useOps.getState().sellerName).toBe('')
  })

  it('rejeita uma sessão com outra identidade e não lê tabelas', async () => {
    api.getUser.mockResolvedValue({ data: { user: { id: 'outra' } } })
    await expect(startSync('atual')).rejects.toThrow('sessão')
    expect(api.read).not.toHaveBeenCalled()
  })

  it('não substitui dados por uma carga parcial e impede gravações após falha', async () => {
    api.read.mockImplementation((table) => table === 'partners' ? { error: true } : { data: [] })
    await expect(enter('atual')).rejects.toThrow('carregar')
    useOps.getState().setSellerName('Teste')
    await flushChanges()
    expect(api.save).not.toHaveBeenCalled()
  })

  it('envia a alteração pendente antes de sair e preserva a alteração em caso de falha', async () => {
    api.read.mockReturnValue({ data: [] })
    api.save.mockResolvedValueOnce({ error: new Error('sem rede') }).mockResolvedValueOnce({ error: null })
    await enter('atual')
    useOps.getState().setSellerName('Teste')
    await expect(flushChanges()).rejects.toThrow('sem rede')
    await flushChanges()
    expect(api.save).toHaveBeenCalledTimes(2)
    expect(api.save).toHaveBeenLastCalledWith('profiles', { id: 'atual', seller_name: 'Teste', seller_phone: '' })
    await flushChanges()
    expect(api.save).toHaveBeenCalledTimes(2)
  })
})
