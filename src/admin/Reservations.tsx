import { useMemo, useState, type FormEvent } from 'react'
import { supabase, errorMessage } from '../lib/supabase'
import { rpc, useAsync } from '../lib/data'
import { useAuth } from '../lib/auth'
import { addDays, downloadCsv, eur2, fmtDate, fmtDateTime, PAYMENT_METHODS, STATUS, todayIso } from '../lib/format'
import { Confirm, ErrorBox, Field, Modal, Spinner, StatusChip, useToast } from '../components/ui'
import { Page, Tabs } from './ui'

const SELECT = '*, guests(id,full_name,email,phone,nif), rate_plans(name), reservation_rooms(id,room_id,category_id,check_in,check_out,total,rooms(number),room_categories(name)), reservation_services(quantity,total,additional_services(name)), payments(id,amount,method,status,paid_at,notes), refunds(amount,reason,created_at), reservation_notes(id,note,created_at), cancellation_requests(id,status,reason,created_at)'
type R = any

export default function Reservations() {
  const { can } = useAuth()
  const front = can('super_admin', 'admin', 'receptionist')
  const [tab, setTab] = useState('todas')
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sel, setSel] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const { data, loading, error, reload } = useAsync(async () => { const { data, error } = await supabase.from('reservations').select(SELECT).order('created_at', { ascending: false }).limit(500); if (error) throw error; return data as R[] }, [])
  const { data: reqs, reload: reloadReqs } = useAsync(async () => { const { data } = await supabase.from('cancellation_requests').select('*, reservations(code,check_in,check_out,total,paid_total,guests(full_name))').eq('status', 'pending').order('created_at'); return data ?? [] }, [])
  const rows = useMemo(() => (data ?? []).filter((r) => {
    const t = q.trim().toLowerCase()
    if (t && !(`${r.code} ${r.guests?.full_name} ${r.guests?.email} ${r.guests?.phone ?? ''}`.toLowerCase().includes(t))) return false
    if (status && r.status !== status) return false
    if (from && r.check_in < from) return false
    if (to && r.check_in > to) return false
    return true
  }), [data, q, status, from, to])
  const current = (data ?? []).find((r) => r.id === sel) ?? null
  const refresh = () => { reload(); reloadReqs() }
  return (
    <Page title="Reservas" actions={<>
      <button className="btn btn-ghost btn-sm" onClick={() => downloadCsv('reservas.csv', rows.map((r) => ({ codigo: r.code, estado: STATUS[r.status as keyof typeof STATUS]?.label, cliente: r.guests?.full_name, email: r.guests?.email, entrada: r.check_in, saida: r.check_out, noites: r.nights, total: r.total, pago: r.paid_total, em_divida: r.balance_due, criada_em: r.created_at })))}>Exportar CSV</button>
      {front && <button className="btn btn-primary btn-sm" onClick={() => setCreating(true)}>Nova reserva</button>}</>}>
      <Tabs value={tab} onChange={setTab} tabs={[['todas', 'Todas'], ['cancel', `Pedidos de cancelamento${reqs?.length ? ` (${reqs.length})` : ''}`]]} />
      {tab === 'todas' && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input className="field lg:col-span-2" placeholder="Pesquisar por código, nome, email ou telefone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar" />
            <select className="field" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Estado"><option value="">Todos os estados</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
            <input type="date" className="field" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Entrada desde" /><input type="date" className="field" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Entrada até" />
          </div>
          {loading && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
          {data && <div className="card overflow-x-auto"><table className="adm-table"><thead><tr><th>Código</th><th>Cliente</th><th>Estadia</th><th>Estado</th><th className="text-right">Total</th><th className="text-right">Em dívida</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.id} className="cursor-pointer hover:bg-ink/[.03]" onClick={() => setSel(r.id)}><td><button className="font-semibold underline-offset-2 hover:underline" onClick={() => setSel(r.id)}>{r.code}</button></td><td>{r.guests?.full_name}<span className="note block">{r.guests?.email}</span></td><td>{fmtDate(r.check_in)} → {fmtDate(r.check_out)}<span className="note block">{r.nights} noites · {r.rooms_count} quarto(s)</span></td><td><StatusChip status={r.status} /></td><td className="text-right">{eur2(r.total)}</td><td className="text-right">{['cancelled', 'refunded', 'rejected'].includes(r.status) ? '—' : eur2(r.balance_due)}</td></tr>)}
              {rows.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-granito">Nenhuma reserva encontrada.</td></tr>}</tbody></table></div>}
          <p className="note mt-2">{rows.length} reserva(s) {data && data.length >= 500 ? '(mostradas as 500 mais recentes)' : ''}</p>
        </>
      )}
      {tab === 'cancel' && <CancelRequests items={reqs ?? []} onDone={refresh} />}
      {current && <Detail r={current} onClose={() => setSel(null)} onChanged={refresh} />}
      {creating && <NewReservation onClose={() => setCreating(false)} onDone={() => { setCreating(false); refresh() }} />}
    </Page>
  )
}

function CancelRequests({ items, onDone }: { items: R[]; onDone: () => void }) {
  const toast = useToast()
  const [sel, setSel] = useState<R | null>(null)
  const [resp, setResp] = useState('')
  async function resolve(approve: boolean) {
    try { await rpc('resolve_cancellation', { p_request: sel.id, p_approve: approve, p_response: resp || null }); toast(approve ? 'Cancelamento aprovado.' : 'Pedido recusado.'); setSel(null); setResp(''); onDone() } catch (e) { toast(errorMessage(e), 'erro') }
  }
  if (items.length === 0) return <p className="note">Não há pedidos pendentes.</p>
  return (
    <div className="card overflow-x-auto"><table className="adm-table"><thead><tr><th>Reserva</th><th>Cliente</th><th>Motivo</th><th>Pedido em</th><th /></tr></thead><tbody>{items.map((c) => <tr key={c.id}><td>{c.reservations?.code}<span className="note block">{fmtDate(c.reservations?.check_in)} → {fmtDate(c.reservations?.check_out)}</span></td><td>{c.reservations?.guests?.full_name}</td><td className="max-w-xs">{c.reason || '—'}</td><td>{fmtDateTime(c.created_at)}</td><td className="text-right"><button className="btn btn-ink btn-sm" onClick={() => setSel(c)}>Analisar</button></td></tr>)}</tbody></table>
      <Modal open={!!sel} onClose={() => setSel(null)} title="Pedido de cancelamento">{sel && <div className="space-y-4"><p className="text-sm">Reserva <strong>{sel.reservations?.code}</strong> · pago {eur2(sel.reservations?.paid_total)} de {eur2(sel.reservations?.total)}.</p><p className="text-sm">Motivo: {sel.reason || '—'}</p><Field label="Resposta ao cliente (opcional)"><textarea className="field" rows={3} value={resp} onChange={(e) => setResp(e.target.value)} /></Field><div className="flex justify-end gap-3"><button className="btn btn-ghost btn-sm" onClick={() => resolve(false)}>Recusar</button><button className="btn btn-danger btn-sm" onClick={() => resolve(true)}>Aprovar e cancelar</button></div><p className="note">Depois de aprovar, registe o reembolso (se aplicável) no detalhe da reserva.</p></div>}</Modal></div>
  )
}

function Detail({ r, onClose, onChanged }: { r: R; onClose: () => void; onChanged: () => void }) {
  const toast = useToast()
  const { can } = useAuth()
  const front = can('super_admin', 'admin', 'receptionist')
  const fin = can('super_admin', 'admin', 'finance')
  const [note, setNote] = useState('')
  const [pay, setPay] = useState({ amount: '', method: 'cash', notes: '' })
  const [refund, setRefund] = useState({ amount: '', reason: '' })
  const [dates, setDates] = useState<{ ci: string; co: string } | null>(null)
  const [conf, setConf] = useState<{ status: string; label: string } | null>(null)
  const [reason, setReason] = useState('')
  const run = async (fn: () => Promise<unknown>, ok: string) => { try { await fn(); toast(ok); onChanged() } catch (e) { toast(errorMessage(e), 'erro') } }
  const closed = ['cancelled', 'refunded', 'rejected', 'checked_out'].includes(r.status)
  const actions: [string, string][] = ([['confirmed', 'Confirmar'], ['checked_in', 'Check-in'], ['checked_out', 'Check-out'], ['rejected', 'Rejeitar'], ['cancelled', 'Cancelar reserva']] as [string, string][]).filter(([s]) => s !== r.status)
  return (
    <Modal open onClose={onClose} title={`Reserva ${r.code}`} wide>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3"><StatusChip status={r.status} /><span className="note">Criada em {fmtDateTime(r.created_at)} · origem {r.source ?? 'site'}</span></div>
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div><dt className="text-granito">Cliente</dt><dd className="font-semibold">{r.guests?.full_name}</dd><dd>{r.guests?.email}</dd><dd>{r.guests?.phone}</dd>{r.guests?.nif && <dd>NIF {r.guests.nif}</dd>}</div>
          <div><dt className="text-granito">Estadia</dt><dd className="font-semibold">{fmtDate(r.check_in)} → {fmtDate(r.check_out)}</dd><dd>{r.nights} noites · {r.adults} adultos{r.children ? `, ${r.children} cr.` : ''}</dd><dd>Tarifa: {r.rate_plans?.name}</dd></div>
          <div><dt className="text-granito">Quartos</dt>{r.reservation_rooms.map((x: R) => <dd key={x.id}>{x.room_categories?.name} · nº {x.rooms?.number} <span className="note">({eur2(x.total)})</span></dd>)}</div>
          {r.special_requests && <div className="sm:col-span-3"><dt className="text-granito">Pedidos especiais</dt><dd>{r.special_requests}</dd></div>}
          {r.payment_deadline && r.status === 'awaiting_payment' && <div className="sm:col-span-3 border-l-4 border-alerta bg-alerta/10 p-2">Pagamento até {fmtDateTime(r.payment_deadline)}</div>}
        </dl>
        <table className="adm-table"><tbody>
          <tr><td>Alojamento</td><td className="text-right">{eur2(r.subtotal)}</td></tr>
          {r.discount_total > 0 && <tr><td>Desconto</td><td className="text-right">−{eur2(r.discount_total)}</td></tr>}
          {r.reservation_services.map((s: R, i: number) => <tr key={i}><td>{s.additional_services?.name} × {s.quantity}</td><td className="text-right">{eur2(s.total)}</td></tr>)}
          <tr><td>Taxa turística</td><td className="text-right">{eur2(r.tourist_tax_total)}</td></tr>
          <tr className="font-semibold"><td>Total (IVA {eur2(r.vat_total)})</td><td className="text-right">{eur2(r.total)}</td></tr>
          <tr><td>Pago</td><td className="text-right">{eur2(r.paid_total)}</td></tr><tr><td>Reembolsado</td><td className="text-right">{eur2(r.refunded_total)}</td></tr>
          <tr className="font-semibold"><td>Em dívida</td><td className="text-right">{closed ? '—' : eur2(r.balance_due)}</td></tr>
        </tbody></table>
        {front && <div><h3 className="mb-2 text-xl">Alterar estado</h3><div className="flex flex-wrap gap-2">{actions.map(([s, l]) => <button key={s} className={`btn btn-sm ${s === 'cancelled' || s === 'rejected' ? 'btn-ghost text-erro' : 'btn-ink'}`} onClick={() => setConf({ status: s, label: l })}>{l}</button>)}</div></div>}
        {front && !closed && <div><h3 className="mb-2 text-xl">Datas</h3>{dates ? <div className="flex flex-wrap items-end gap-3"><Field label="Entrada"><input type="date" className="field" value={dates.ci} onChange={(e) => setDates({ ...dates, ci: e.target.value })} /></Field><Field label="Saída"><input type="date" className="field" value={dates.co} onChange={(e) => setDates({ ...dates, co: e.target.value })} /></Field><button className="btn btn-primary btn-sm" onClick={() => run(async () => { await rpc('modify_reservation', { p_id: r.id, p_check_in: dates.ci, p_check_out: dates.co }); setDates(null) }, 'Datas alteradas e total recalculado.')}>Guardar</button><button className="btn btn-ghost btn-sm" onClick={() => setDates(null)}>Cancelar</button></div> : <button className="btn btn-ghost btn-sm" onClick={() => setDates({ ci: r.check_in, co: r.check_out })}>Alterar datas</button>}<p className="note mt-1">A disponibilidade é verificada na base de dados; se o quarto estiver ocupado, a alteração é recusada.</p></div>}
        <div><h3 className="mb-2 text-xl">Pagamentos</h3>
          <ul className="divide-y divide-ink/10 text-sm">{r.payments.map((p: R) => <li key={p.id} className="flex justify-between py-2"><span>{PAYMENT_METHODS[p.method] ?? p.method} · {p.status} · {fmtDateTime(p.paid_at)}{p.notes ? ` · ${p.notes}` : ''}</span><span>{eur2(p.amount)}</span></li>)}{r.refunds.map((x: R, i: number) => <li key={i} className="flex justify-between py-2 text-erro"><span>Reembolso · {fmtDateTime(x.created_at)}{x.reason ? ` · ${x.reason}` : ''}</span><span>−{eur2(x.amount)}</span></li>)}{r.payments.length === 0 && <li className="py-2 text-granito">Sem pagamentos.</li>}</ul>
          {fin && !closed && <form className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end" onSubmit={(e: FormEvent) => { e.preventDefault(); run(async () => { await rpc('record_payment', { p_reservation: r.id, p_amount: Number(pay.amount), p_method: pay.method, p_notes: pay.notes || null }); setPay({ amount: '', method: 'cash', notes: '' }) }, 'Pagamento registado.') }}><Field label="Valor (€)"><input className="field" type="number" step="0.01" min="0.01" required value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field><Field label="Método"><select className="field" value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })}>{['cash', 'transfer', 'card', 'mbway'].map((m) => <option key={m} value={m}>{PAYMENT_METHODS[m]}</option>)}</select></Field><Field label="Notas"><input className="field" value={pay.notes} onChange={(e) => setPay({ ...pay, notes: e.target.value })} /></Field><button className="btn btn-primary btn-sm">Registar pagamento</button></form>}
          {fin && r.paid_total - r.refunded_total > 0 && <form className="mt-3 grid gap-3 sm:grid-cols-[1fr_3fr_auto] sm:items-end" onSubmit={(e: FormEvent) => { e.preventDefault(); run(async () => { await rpc('record_refund', { p_reservation: r.id, p_amount: Number(refund.amount), p_reason: refund.reason || null }); setRefund({ amount: '', reason: '' }) }, 'Reembolso registado.') }}><Field label="Reembolso (€)"><input className="field" type="number" step="0.01" min="0.01" max={r.paid_total - r.refunded_total} required value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} /></Field><Field label="Motivo"><input className="field" value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} /></Field><button className="btn btn-ghost btn-sm">Registar reembolso</button></form>}
          <p className="note mt-1">Reembolsos por cartão têm de ser feitos também no painel do Stripe; aqui fica o registo.</p>
        </div>
        {front && <div><h3 className="mb-2 text-xl">Notas internas</h3><ul className="space-y-2 text-sm">{r.reservation_notes.map((n: R) => <li key={n.id} className="border-l-2 border-azulejo pl-3">{n.note}<span className="note block">{fmtDateTime(n.created_at)}</span></li>)}</ul>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!note.trim()) return; run(async () => { const { error } = await supabase.from('reservation_notes').insert({ reservation_id: r.id, note: note.trim() }); if (error) throw error; setNote('') }, 'Nota adicionada.') }}><input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Adicionar nota" /><button className="btn btn-ink btn-sm">Adicionar</button></form></div>}
        <div className="flex gap-3"><button className="btn btn-ghost btn-sm no-print" onClick={() => window.print()}>Imprimir</button></div>
      </div>
      <Confirm open={!!conf} danger={conf?.status === 'cancelled' || conf?.status === 'rejected'} title={conf?.label ?? ''} text={`Alterar o estado da reserva ${r.code} para "${conf ? STATUS[conf.status as keyof typeof STATUS]?.label : ''}"? O cliente pode receber uma notificação.`} confirmLabel="Confirmar" onClose={() => setConf(null)} onConfirm={async () => { const s = conf!.status; setConf(null); await run(() => rpc('set_reservation_status', { p_id: r.id, p_status: s, p_reason: reason || null }), 'Estado atualizado.') }} />
      <span hidden>{reason}</span>
    </Modal>
  )
}

function NewReservation({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const toast = useToast()
  const { data: cats } = useAsync(async () => (await supabase.from('room_categories').select('id,name,capacity_adults').eq('active', true).order('sort')).data ?? [], [])
  const { data: plans } = useAsync(async () => (await supabase.from('rate_plans').select('id,name').eq('active', true).order('sort')).data ?? [], [])
  const [f, setF] = useState({ ci: todayIso(), co: addDays(todayIso(), 1), cat: '', plan: '', adults: 2, children: 0, name: '', email: '', phone: '', nif: '', status: 'confirmed', notes: '' })
  const [busy, setBusy] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault()
    if (!f.cat) return toast('Escolha a categoria de quarto.', 'erro')
    setBusy(true)
    try {
      const res = await rpc<{ code: string }>('create_reservation', { p: { staff: true, status: f.status, check_in: f.ci, check_out: f.co, adults: f.adults, children: f.children, rooms: [f.cat], rate_plan_id: f.plan || plans?.[0]?.id, special_requests: f.notes, payment_method: 'pay_at_hotel', guest: { full_name: f.name, email: f.email, phone: f.phone, nif: f.nif } } })
      toast(`Reserva ${res.code} criada.`); onDone()
    } catch (x) { toast(errorMessage(x), 'erro') } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title="Nova reserva (balcão ou telefone)" wide>
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <Field label="Entrada"><input type="date" className="field" min={todayIso()} value={f.ci} onChange={(e) => setF({ ...f, ci: e.target.value })} required /></Field>
        <Field label="Saída"><input type="date" className="field" min={addDays(f.ci, 1)} value={f.co} onChange={(e) => setF({ ...f, co: e.target.value })} required /></Field>
        <Field label="Categoria"><select className="field" value={f.cat} onChange={(e) => setF({ ...f, cat: e.target.value })} required><option value="">Escolher…</option>{cats?.map((c: R) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Tarifa"><select className="field" value={f.plan} onChange={(e) => setF({ ...f, plan: e.target.value })}>{plans?.map((c: R) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Adultos"><input type="number" min={1} max={8} className="field" value={f.adults} onChange={(e) => setF({ ...f, adults: Number(e.target.value) })} /></Field>
        <Field label="Crianças"><input type="number" min={0} max={6} className="field" value={f.children} onChange={(e) => setF({ ...f, children: Number(e.target.value) })} /></Field>
        <Field label="Nome do cliente"><input className="field" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Email"><input type="email" className="field" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Telefone"><input className="field" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <Field label="NIF"><input className="field" value={f.nif} onChange={(e) => setF({ ...f, nif: e.target.value })} /></Field>
        <Field label="Estado inicial"><select className="field" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="confirmed">Confirmada</option><option value="pending">Pendente</option><option value="awaiting_payment">A aguardar pagamento</option></select></Field>
        <Field label="Notas"><input className="field" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Cancelar</button><button className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'A criar…' : 'Criar reserva'}</button></div>
      </form>
    </Modal>
  )
}
