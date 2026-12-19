import type { ReservationStatus } from './types'

export const eur = (n: number | null | undefined, currency = 'EUR') =>
  new Intl.NumberFormat('pt-PT', { style: 'currency', currency, minimumFractionDigits: n != null && Number.isInteger(Number(n)) ? 0 : 2 }).format(Number(n ?? 0))
export const eur2 = (n: number | null | undefined) => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(Number(n ?? 0))

export const parseDate = (s: string) => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d) }
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const todayIso = () => iso(new Date())
export const addDays = (s: string, n: number) => { const d = parseDate(s); d.setDate(d.getDate() + n); return iso(d) }
export const nightsBetween = (a: string, b: string) => Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000)
export const fmtDate = (s: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' }) =>
  s ? new Intl.DateTimeFormat('pt-PT', opts).format(s.length > 10 ? new Date(s) : parseDate(s)) : '—'
export const fmtDateTime = (s: string | null | undefined) =>
  s ? new Intl.DateTimeFormat('pt-PT', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(s)) : '—'
export const fmtMonth = (ym: string) => new Intl.DateTimeFormat('pt-PT', { month: 'short', year: '2-digit' }).format(parseDate(ym + '-01'))

export const STATUS: Record<ReservationStatus, { label: string; tone: string }> = {
  pending: { label: 'Pendente', tone: 'bg-alerta/15 text-alerta' },
  awaiting_payment: { label: 'A aguardar pagamento', tone: 'bg-alerta/15 text-alerta' },
  confirmed: { label: 'Confirmada', tone: 'bg-ok/15 text-ok' },
  checked_in: { label: 'Check-in realizado', tone: 'bg-azulejo/15 text-azulejo' },
  checked_out: { label: 'Check-out realizado', tone: 'bg-granito/20 text-ink' },
  cancelled: { label: 'Cancelada', tone: 'bg-erro/15 text-erro' },
  refunded: { label: 'Reembolsada', tone: 'bg-erro/10 text-erro' },
  rejected: { label: 'Recusada', tone: 'bg-erro/15 text-erro' }
}
export const PAYMENT_METHODS: Record<string, string> = { card: 'Cartão', transfer: 'Transferência bancária', cash: 'Numerário', pay_at_hotel: 'Pagamento no hotel', mbway: 'MB WAY' }
export const ROLES: Record<string, string> = { super_admin: 'Superadministrador', admin: 'Administrador', receptionist: 'Rececionista', finance: 'Gestor financeiro' }
export const GALLERY_CATS: Record<string, string> = { quartos: 'Quartos', suites: 'Suites', fachada: 'Fachada', rececao: 'Receção', restaurante: 'Restaurante', piscina: 'Piscina', spa: 'Spa', exterior: 'Exterior', outros: 'Outros' }

export const pricingLabel = (t: string) => ({ per_stay: 'por estadia', per_night: 'por noite', per_person: 'por pessoa' } as Record<string, string>)[t] ?? t
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return
  const cols = Object.keys(rows[0])
  const esc = (v: unknown) => { const s = v == null ? '' : String(v); return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
  const csv = '\ufeff' + [cols.join(';'), ...rows.map((r) => cols.map((c) => esc(r[c])).join(';'))].join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

// Imagens: otimiza URLs do Wikimedia (largura) e devolve as restantes tal como estão.
export const img = (url: string | null | undefined, w = 1200) => {
  if (!url) return ''
  return url.includes('Special:FilePath') ? url.replace(/width=\d+/, `width=${w}`) : url
}
