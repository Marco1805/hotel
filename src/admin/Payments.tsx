import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { downloadCsv, eur2, fmtDateTime, PAYMENT_METHODS } from '../lib/format'
import { ErrorBox, Spinner } from '../components/ui'
import { Kpi, Page, Tabs } from './ui'

export default function Payments() {
  const [tab, setTab] = useState('pagamentos')
  const [status, setStatus] = useState('')
  const { data, loading, error, reload } = useAsync(async () => {
    const [p, r] = await Promise.all([
      supabase.from('payments').select('*, reservations(code, guests(full_name))').order('created_at', { ascending: false }).limit(500),
      supabase.from('refunds').select('*, reservations(code, guests(full_name))').order('created_at', { ascending: false }).limit(200)
    ])
    if (p.error) throw p.error
    return { pay: p.data as any[], ref: (r.data ?? []) as any[] }
  }, [])
  const pay = (data?.pay ?? []).filter((p) => !status || p.status === status)
  const ok = (data?.pay ?? []).filter((p) => p.status === 'succeeded').reduce((s, p) => s + Number(p.amount), 0)
  const pend = (data?.pay ?? []).filter((p) => p.status === 'pending').reduce((s, p) => s + Number(p.amount), 0)
  const ref = (data?.ref ?? []).reduce((s, p) => s + Number(p.amount), 0)
  const label: Record<string, string> = { succeeded: 'Concluído', pending: 'Pendente', failed: 'Falhado', refunded: 'Reembolsado' }
  return (
    <Page title="Pagamentos" sub="Pagamentos por cartão só ficam concluídos quando o Stripe confirma através do webhook." actions={<button className="btn btn-ghost btn-sm" onClick={() => downloadCsv('pagamentos.csv', pay.map((p) => ({ reserva: p.reservations?.code, cliente: p.reservations?.guests?.full_name, valor: p.amount, metodo: PAYMENT_METHODS[p.method] ?? p.method, estado: label[p.status] ?? p.status, data: p.paid_at ?? p.created_at, referencia: p.provider_ref })))}>Exportar CSV</button>}>
      {loading && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      {data && <>
        <div className="mb-6 grid gap-4 sm:grid-cols-3"><Kpi label="Recebido" value={eur2(ok)} /><Kpi label="Pendente" value={eur2(pend)} /><Kpi label="Reembolsado" value={eur2(ref)} /></div>
        <Tabs value={tab} onChange={setTab} tabs={[['pagamentos', 'Pagamentos'], ['reembolsos', 'Reembolsos']]} />
        {tab === 'pagamentos' && <><select className="field mb-4 max-w-xs" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Estado"><option value="">Todos os estados</option>{Object.entries(label).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <div className="card overflow-x-auto"><table className="adm-table"><thead><tr><th>Data</th><th>Reserva</th><th>Cliente</th><th>Método</th><th>Estado</th><th className="text-right">Valor</th></tr></thead><tbody>{pay.map((p) => <tr key={p.id}><td>{fmtDateTime(p.paid_at ?? p.created_at)}</td><td>{p.reservations?.code}</td><td>{p.reservations?.guests?.full_name}</td><td>{PAYMENT_METHODS[p.method] ?? p.method}{p.provider ? ` (${p.provider})` : ''}</td><td>{label[p.status] ?? p.status}</td><td className="text-right">{eur2(p.amount)}</td></tr>)}{pay.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-granito">Sem pagamentos.</td></tr>}</tbody></table></div></>}
        {tab === 'reembolsos' && <div className="card overflow-x-auto"><table className="adm-table"><thead><tr><th>Data</th><th>Reserva</th><th>Cliente</th><th>Motivo</th><th className="text-right">Valor</th></tr></thead><tbody>{data.ref.map((p) => <tr key={p.id}><td>{fmtDateTime(p.created_at)}</td><td>{p.reservations?.code}</td><td>{p.reservations?.guests?.full_name}</td><td>{p.reason ?? '—'}</td><td className="text-right">{eur2(p.amount)}</td></tr>)}{data.ref.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-granito">Sem reembolsos.</td></tr>}</tbody></table></div>}
      </>}
      <p className="note mt-4">Para registar um pagamento ou reembolso, abra a reserva em Reservas.</p>
    </Page>
  )
}
