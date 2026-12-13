// Datas no fuso da operação (seção 2: "Respeitar o fuso da operação").

export const OPERATION_TZ = 'America/Sao_Paulo'

const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: OPERATION_TZ, year: 'numeric', month: '2-digit', day: '2-digit' })

/** Data local AAAA-MM-DD de um instante ISO. */
export function localDate(iso: string): string {
  return fmt.format(new Date(iso))
}

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Janela de N dias completos que termina ontem: [hoje − N, hoje − 1]. */
export function completeDaysWindow(today: string, days: number): { from: string; to: string } {
  return { from: addDays(today, -days), to: addDays(today, -1) }
}

export const inWindow = (day: string, w: { from: string; to: string }) => day >= w.from && day <= w.to
