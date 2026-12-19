import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { supabase, errorMessage } from '../lib/supabase'
import { rpc, useAsync, useCategories } from '../lib/data'
import { eur2, fmtDate, fmtDateTime, img, PAYMENT_METHODS, plural, todayIso } from '../lib/format'
import type { ReservationStatus } from '../lib/types'
import { PageHead } from '../components/Layout'
import { Confirm, Empty, ErrorBox, Field, Modal, Spinner, StarInput, StatusChip, useToast } from '../components/ui'
import { MfaSetup } from '../components/Security'

type Res = any
const SELECT = '*, reservation_rooms(total, check_in, room_categories(name)), reservation_services(quantity,total,additional_services(name)), payments(amount,method,status,paid_at), refunds(amount), reviews(id), cancellation_requests(status,created_at), guests(full_name,email)'

export default function Account() {
  const { user, loading, signOut, isStaff } = useAuth()
  const [tab, setTab] = useState<'reservas' | 'favoritos' | 'notificacoes' | 'dados'>('reservas')
  useEffect(() => { document.title = 'A minha conta | Casa Foz Hotel & Spa' }, [])
  if (loading) return <div className="container-x pt-40"><Spinner /></div>
  if (!user) return <Navigate to="/entrar" state={{ from: '/conta' }} replace />
  const tabs = [['reservas', 'Reservas'], ['favoritos', 'Favoritos'], ['notificacoes', 'Notificações'], ['dados', 'Dados pessoais']] as const
  return (
    <>
      <PageHead title="A minha conta" text={user.email ?? ''} />
      <div className="container-x py-10">
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4 border-b border-ink/15">
          <div className="flex gap-1 overflow-x-auto" role="tablist">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-[15px] font-semibold ${tab === k ? 'border-azulejo text-ink' : 'border-transparent text-granito hover:text-ink'}`}>{l}</button>)}</div>
          <div className="flex gap-3 pb-2">{isStaff && <Link className="btn btn-ink btn-sm" to="/admin">Administração</Link>}<button className="btn btn-ghost btn-sm" onClick={signOut}>Terminar sessão</button></div>
        </div>
        {tab === 'reservas' && <Reservations />}
        {tab === 'favoritos' && <Favorites />}
        {tab === 'notificacoes' && <Notifications />}
        {tab === 'dados' && <Profile />}
      </div>
    </>
  )
}

function Reservations() {
  const { data, loading, error, reload } = useAsync(async () => { const { data, error } = await supabase.from('reservations').select(SELECT).order('check_in', { ascending: false }); if (error) throw error; return data as Res[] }, [])
  const [sel, setSel] = useState<Res | null>(null)
  const today = todayIso()
  const upcoming = (data ?? []).filter((r) => r.check_out >= today && !['cancelled', 'refunded', 'rejected', 'checked_out'].includes(r.status))
  const past = (data ?? []).filter((r) => !upcoming.includes(r))
  const Row = (r: Res) => (
    <button key={r.id} onClick={() => setSel(r)} className="grid w-full gap-3 border-t border-ink/15 py-5 text-left transition hover:bg-ink/[.03] sm:grid-cols-[1fr_auto_auto] sm:items-center sm:px-3">
      <span><span className="block font-display text-2xl">{r.reservation_rooms.map((x: Res) => x.room_categories?.name).join(', ')}</span><span className="note">{fmtDate(r.check_in)} → {fmtDate(r.check_out)} · {plural(r.nights, 'noite', 'noites')} · código {r.code}</span></span>
      <StatusChip status={r.status as ReservationStatus} /><span className="font-semibold">{eur2(r.total)}</span>
    </button>
  )
  return (
    <div>
      {loading && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      {data && data.length === 0 && <Empty title="Ainda não tem reservas" text="Quando fizer uma reserva com este email, ela aparece aqui." action={<Link to="/reservar" className="btn btn-primary">Reservar</Link>} />}
      {upcoming.length > 0 && <><h2 className="mb-3 text-3xl">Reservas ativas e futuras</h2><div className="border-b border-ink/15">{upcoming.map(Row)}</div></>}
      {past.length > 0 && <><h2 className="mb-3 mt-14 text-3xl">Histórico</h2><div className="border-b border-ink/15">{past.map(Row)}</div></>}
      {sel && <ReservationModal r={sel} onClose={() => setSel(null)} onChanged={() => { setSel(null); reload() }} />}
    </div>
  )
}

function ReservationModal({ r, onClose, onChanged }: { r: Res; onClose: () => void; onChanged: () => void }) {
  const toast = useToast()
  const [cancel, setCancel] = useState(false)
  const [reason, setReason] = useState('')
  const [review, setReview] = useState(false)
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const reviewed = Array.isArray(r.reviews) ? r.reviews.length > 0 : Boolean(r.reviews)
  const pending = (r.cancellation_requests ?? []).some((c: Res) => c.status === 'pending')
  const canCancel = ['pending', 'awaiting_payment', 'confirmed'].includes(r.status) && !pending
  async function doCancel() {
    try { const res = await rpc<string>('request_cancellation', { p_reservation: r.id, p_reason: reason }); toast(res === 'cancelled' ? 'Reserva cancelada.' : 'Pedido de cancelamento enviado. Receberá a resposta por email.'); onChanged() } catch (e) { toast(errorMessage(e), 'erro') }
  }
  async function sendReview(e: FormEvent) {
    e.preventDefault(); setBusy(true)
    try { await rpc('submit_review', { p_reservation: r.id, p_rating: rating, p_comment: comment }); toast('Obrigado. A avaliação ficará visível depois de moderada.'); onChanged() } catch (x) { toast(errorMessage(x), 'erro') } finally { setBusy(false) }
  }
  return (
    <Modal open onClose={onClose} title={`Reserva ${r.code}`} wide>
      <div id="recibo" className="space-y-6">
        <div className="flex flex-wrap items-center gap-3"><StatusChip status={r.status} />{pending && <span className="chip bg-alerta/15 text-alerta">Pedido de cancelamento em análise</span>}</div>
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div><dt className="text-granito">Entrada</dt><dd className="font-semibold">{fmtDate(r.check_in)}</dd></div><div><dt className="text-granito">Saída</dt><dd className="font-semibold">{fmtDate(r.check_out)}</dd></div>
          <div><dt className="text-granito">Hóspedes</dt><dd className="font-semibold">{plural(r.adults, 'adulto', 'adultos')}{r.children ? `, ${r.children} cr.` : ''}</dd></div>
          <div className="sm:col-span-3"><dt className="text-granito">Quartos</dt><dd className="font-semibold">{r.reservation_rooms.map((x: Res) => x.room_categories?.name).join(', ')}</dd></div>
          {r.special_requests && <div className="sm:col-span-3"><dt className="text-granito">Pedidos especiais</dt><dd>{r.special_requests}</dd></div>}
        </dl>
        <table className="adm-table"><tbody>
          <tr><td>Alojamento</td><td className="text-right">{eur2(r.subtotal)}</td></tr>
          {r.discount_total > 0 && <tr><td>Desconto</td><td className="text-right">−{eur2(r.discount_total)}</td></tr>}
          {r.reservation_services.map((s: Res, i: number) => <tr key={i}><td>{s.additional_services?.name} × {s.quantity}</td><td className="text-right">{eur2(s.total)}</td></tr>)}
          <tr><td>Taxa turística</td><td className="text-right">{eur2(r.tourist_tax_total)}</td></tr>
          <tr className="font-semibold"><td>Total (IVA incluído: {eur2(r.vat_total)})</td><td className="text-right">{eur2(r.total)}</td></tr>
          <tr><td>Pago</td><td className="text-right">{eur2(r.paid_total)}</td></tr>
          {r.refunded_total > 0 && <tr><td>Reembolsado</td><td className="text-right">{eur2(r.refunded_total)}</td></tr>}
          <tr className="font-semibold"><td>Em dívida</td><td className="text-right">{eur2(['cancelled', 'refunded', 'rejected'].includes(r.status) ? 0 : r.balance_due)}</td></tr>
        </tbody></table>
        {r.payments?.length > 0 && <div><h3 className="text-xl">Pagamentos</h3><ul className="mt-2 divide-y divide-ink/10 text-sm">{r.payments.map((p: Res, i: number) => <li key={i} className="flex justify-between py-2"><span>{PAYMENT_METHODS[p.method] ?? p.method} · {p.status === 'succeeded' ? fmtDateTime(p.paid_at) : p.status === 'pending' ? 'pendente' : p.status}</span><span>{eur2(p.amount)}</span></li>)}</ul></div>}
        {r.status === 'awaiting_payment' && r.payment_deadline && <p className="border-l-4 border-alerta bg-alerta/10 p-3 text-sm">Pagamento a receber até {fmtDateTime(r.payment_deadline)}; depois a reserva é cancelada automaticamente.</p>}
      </div>
      <div className="mt-8 flex flex-wrap gap-3 no-print">
        <button className="btn btn-ink btn-sm" onClick={() => window.print()}>Imprimir comprovativo</button>
        {canCancel && <button className="btn btn-ghost btn-sm" onClick={() => setCancel(true)}>Pedir cancelamento</button>}
        {r.status === 'checked_out' && !reviewed && <button className="btn btn-primary btn-sm" onClick={() => setReview(true)}>Avaliar estadia</button>}
      </div>
      <Modal open={cancel} onClose={() => setCancel(false)} title="Pedir cancelamento">
        <p className="mb-4 text-sm text-ink/80">Reservas por pagar são canceladas de imediato. Nas restantes, a receção analisa o pedido de acordo com a tarifa.</p>
        <Field label="Motivo (opcional)"><textarea className="field" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} /></Field>
        <div className="mt-6 flex justify-end gap-3"><button className="btn btn-ghost btn-sm" onClick={() => setCancel(false)}>Voltar</button><button className="btn btn-danger btn-sm" onClick={doCancel}>Confirmar pedido</button></div>
      </Modal>
      <Modal open={review} onClose={() => setReview(false)} title="Avaliar a estadia">
        <form onSubmit={sendReview} className="space-y-5"><StarInput value={rating} onChange={setRating} /><Field label="Comentário"><textarea className="field" rows={4} minLength={5} maxLength={1500} value={comment} onChange={(e) => setComment(e.target.value)} required /></Field><button className="btn btn-primary" disabled={busy}>Enviar avaliação</button></form>
      </Modal>
    </Modal>
  )
}

function Favorites() {
  const { user } = useAuth()
  const { data: cats } = useCategories()
  const { data, reload, loading } = useAsync(async () => { const { data } = await supabase.from('favorites').select('category_id'); return (data ?? []).map((x) => x.category_id as string) }, [])
  const list = (cats ?? []).filter((c) => data?.includes(c.id))
  return (
    <div>
      {loading && <Spinner />}
      {data && list.length === 0 && <Empty title="Sem favoritos" text="Guarde categorias de quarto com o coração na página de quartos." action={<Link to="/quartos" className="btn btn-ink">Ver quartos</Link>} />}
      <div className="grid gap-6 md:grid-cols-2">{list.map((c) => (
        <div key={c.id} className="border border-ink/15"><img src={img(c.cover_url, 700)} alt="" className="aspect-[16/9] w-full object-cover" /><div className="p-5"><h3 className="text-3xl">{c.name}</h3><p className="note mt-1">{c.summary}</p><div className="mt-4 flex gap-3"><Link className="btn btn-primary btn-sm" to={`/reservar?cat=${c.slug}`}>Reservar</Link><button className="btn btn-ghost btn-sm" onClick={async () => { await supabase.from('favorites').delete().eq('category_id', c.id).eq('user_id', user!.id); reload() }}>Remover</button></div></div></div>
      ))}</div>
    </div>
  )
}

function Notifications() {
  const { data, loading, reload } = useAsync(async () => { const { data } = await supabase.from('notifications').select('*').eq('audience', 'user').order('created_at', { ascending: false }).limit(50); return data ?? [] }, [])
  return (
    <div className="max-w-3xl">
      {loading && <Spinner />}
      {data && data.length === 0 && <Empty title="Sem notificações" />}
      <ul className="divide-y divide-ink/10 border-y border-ink/10">{(data ?? []).map((n: Res) => (
        <li key={n.id} className="flex items-start justify-between gap-4 py-4"><div><p className={n.read_at ? '' : 'font-semibold'}>{n.title}</p>{n.body && <p className="note">{n.body}</p>}<p className="note">{fmtDateTime(n.created_at)}</p></div>{!n.read_at && <button className="btn btn-ghost btn-sm" onClick={async () => { await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', n.id); reload() }}>Marcar como lida</button>}</li>
      ))}</ul>
    </div>
  )
}

function Profile() {
  const { user, signOut } = useAuth()
  const toast = useToast()
  const nav = useNavigate()
  const { data, loading } = useAsync(async () => { const { data } = await supabase.from('profiles').select('*').eq('id', user!.id).single(); return data }, [user?.id])
  const [f, setF] = useState({ full_name: '', phone: '', nif: '', country: '', marketing_consent: false })
  const [pw, setPw] = useState('')
  const [del, setDel] = useState(false)
  useEffect(() => { if (data) setF({ full_name: data.full_name ?? '', phone: data.phone ?? '', nif: data.nif ?? '', country: data.country ?? '', marketing_consent: data.marketing_consent }) }, [data])
  async function save(e: FormEvent) {
    e.preventDefault()
    if (f.nif && !/^\d{9}$/.test(f.nif)) return toast('O NIF tem 9 dígitos.', 'erro')
    const { error } = await supabase.from('profiles').update({ ...f, nif: f.nif || null }).eq('id', user!.id)
    if (error) return toast(errorMessage(error), 'erro')
    await supabase.from('guests').update({ full_name: f.full_name || 'Cliente', phone: f.phone || null, nif: f.nif || null, country: f.country || null, marketing_consent: f.marketing_consent }).eq('user_id', user!.id)
    toast('Dados guardados.')
  }
  async function changePw(e: FormEvent) {
    e.preventDefault()
    if (pw.length < 8) return toast('A palavra-passe tem de ter pelo menos 8 caracteres.', 'erro')
    const { error } = await supabase.auth.updateUser({ password: pw })
    if (error) return toast(errorMessage(error), 'erro')
    setPw(''); toast('Palavra-passe atualizada.')
  }
  async function exportData() {
    try { const d = await rpc<unknown>('export_my_data'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' })); a.download = 'os-meus-dados-casa-foz.json'; a.click() } catch (e) { toast(errorMessage(e), 'erro') }
  }
  async function remove() {
    try { await rpc('delete_my_account'); await signOut(); toast('Conta eliminada.'); nav('/') } catch (e) { toast(errorMessage(e), 'erro'); setDel(false) }
  }
  if (loading) return <Spinner />
  return (
    <div className="grid gap-12 lg:grid-cols-2">
      <form onSubmit={save} className="space-y-5">
        <h2 className="text-3xl">Dados pessoais</h2>
        <Field label="Email"><input className="field" value={user?.email ?? ''} readOnly /></Field>
        <Field label="Nome completo"><input className="field" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></Field>
        <div className="grid gap-5 sm:grid-cols-2"><Field label="Telefone"><input className="field" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field><Field label="NIF"><input className="field" inputMode="numeric" value={f.nif} onChange={(e) => setF({ ...f, nif: e.target.value })} /></Field></div>
        <Field label="País"><input className="field" value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} /></Field>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={f.marketing_consent} onChange={(e) => setF({ ...f, marketing_consent: e.target.checked })} />Aceito receber novidades e ofertas por email.</label>
        <button className="btn btn-primary">Guardar alterações</button>
      </form>
      <div className="space-y-10">
        <form onSubmit={changePw} className="space-y-4"><h2 className="text-3xl">Palavra-passe</h2><Field label="Nova palavra-passe"><input type="password" className="field" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></Field><button className="btn btn-ink btn-sm">Atualizar</button></form>
        <MfaSetup />
        <div><h2 className="text-3xl">Os seus dados</h2><p className="note mt-2">Tem direito a obter uma cópia dos seus dados e a pedir o apagamento da conta. As reservas concluídas são mantidas de forma anonimizada, como exige a lei fiscal.</p><div className="mt-4 flex flex-wrap gap-3"><button className="btn btn-ghost btn-sm" onClick={exportData}>Exportar os meus dados</button><button className="btn btn-danger btn-sm" onClick={() => setDel(true)}>Eliminar conta</button></div></div>
      </div>
      <Confirm open={del} danger title="Eliminar a conta" text="A conta e os dados pessoais serão apagados de forma definitiva. Esta ação não pode ser anulada." confirmLabel="Eliminar definitivamente" onConfirm={remove} onClose={() => setDel(false)} />
    </div>
  )
}
