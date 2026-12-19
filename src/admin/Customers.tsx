import { useState } from 'react'
import { supabase, errorMessage } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { useAuth } from '../lib/auth'
import { downloadCsv, eur2, fmtDate, fmtDateTime } from '../lib/format'
import { ErrorBox, Modal, Spinner, StatusChip, useToast } from '../components/ui'
import { Page } from './ui'

export default function Customers() {
  const { can } = useAuth()
  const front = can('super_admin', 'admin', 'receptionist')
  const toast = useToast()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState<any>(null)
  const [note, setNote] = useState('')
  const { data, loading, error, reload } = useAsync(async () => { const { data, error } = await supabase.from('guests').select('*, reservations(id,total,status)').order('created_at', { ascending: false }).limit(500); if (error) throw error; return data as any[] }, [])
  const { data: detail, reload: reloadDetail } = useAsync(async () => {
    if (!sel) return null
    const [r, n] = await Promise.all([supabase.from('reservations').select('id,code,status,check_in,check_out,total').eq('guest_id', sel.id).order('check_in', { ascending: false }), front ? supabase.from('guest_notes').select('*').eq('guest_id', sel.id).order('created_at', { ascending: false }) : Promise.resolve({ data: [] as any[] })])
    return { res: (r.data ?? []) as any[], notes: (n.data ?? []) as any[] }
  }, [sel?.id])
  const rows = (data ?? []).filter((g) => !q.trim() || `${g.full_name} ${g.email} ${g.phone ?? ''}`.toLowerCase().includes(q.toLowerCase()))
  const spent = (g: any) => g.reservations.filter((r: any) => ['confirmed', 'checked_in', 'checked_out'].includes(r.status)).reduce((s: number, r: any) => s + Number(r.total), 0)
  return (
    <Page title="Clientes" actions={<button className="btn btn-ghost btn-sm" onClick={() => downloadCsv('clientes.csv', rows.map((g) => ({ nome: g.full_name, email: g.email, telefone: g.phone, nif: g.nif, pais: g.country, marketing: g.marketing_consent ? 'sim' : 'não', reservas: g.reservations.length })))}>Exportar CSV</button>}>
      <input className="field mb-4 max-w-md" placeholder="Pesquisar por nome, email ou telefone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar clientes" />
      {loading && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      {data && <div className="card overflow-x-auto"><table className="adm-table"><thead><tr><th>Cliente</th><th>Contacto</th><th>País</th><th className="text-right">Reservas</th><th className="text-right">Total</th><th>Marketing</th></tr></thead><tbody>{rows.map((g) => <tr key={g.id} className="cursor-pointer hover:bg-ink/[.03]" onClick={() => setSel(g)}><td><button className="font-semibold hover:underline" onClick={() => setSel(g)}>{g.full_name}</button></td><td>{g.email}<span className="note block">{g.phone}</span></td><td>{g.country ?? '—'}</td><td className="text-right">{g.reservations.length}</td><td className="text-right">{eur2(spent(g))}</td><td>{g.marketing_consent ? 'Sim' : 'Não'}</td></tr>)}{rows.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-granito">Sem clientes.</td></tr>}</tbody></table></div>}
      <Modal open={!!sel} onClose={() => setSel(null)} title={sel?.full_name ?? ''} wide>{sel && <div className="space-y-6"><p className="text-sm">{sel.email} · {sel.phone ?? 'sem telefone'}{sel.nif ? ` · NIF ${sel.nif}` : ''}<br />Cliente desde {fmtDate(sel.created_at)} · {sel.user_id ? 'com conta no site' : 'sem conta'}</p>
        <div><h3 className="mb-2 text-xl">Reservas</h3><ul className="divide-y divide-ink/10 text-sm">{detail?.res.map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2"><span>{r.code} · {fmtDate(r.check_in)} → {fmtDate(r.check_out)}</span><span className="flex items-center gap-3"><StatusChip status={r.status} />{eur2(r.total)}</span></li>)}{detail && detail.res.length === 0 && <li className="py-2 text-granito">Sem reservas.</li>}</ul></div>
        {front && <div><h3 className="mb-2 text-xl">Notas e preferências</h3><ul className="space-y-2 text-sm">{detail?.notes.map((n) => <li key={n.id} className="border-l-2 border-azulejo pl-3">{n.note}<span className="note block">{fmtDateTime(n.created_at)}</span></li>)}</ul><form className="mt-3 flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (!note.trim()) return; const { error } = await supabase.from('guest_notes').insert({ guest_id: sel.id, note: note.trim() }); if (error) toast(errorMessage(error), 'erro'); else { setNote(''); reloadDetail() } }}><input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: prefere andar alto, alergia a pólen…" /><button className="btn btn-ink btn-sm">Adicionar</button></form><p className="note mt-1">Evite registar dados de saúde; use apenas preferências de serviço.</p></div>}</div>}</Modal>
    </Page>
  )
}
