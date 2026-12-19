import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { addDays, downloadCsv, eur2, STATUS, todayIso } from '../lib/format'
import { ErrorBox, Spinner } from '../components/ui'
import { Kpi, Page } from './ui'

export default function Reports() {
  const [from, setFrom] = useState(addDays(todayIso(), -90))
  const [to, setTo] = useState(todayIso())
  const { data, loading, error, reload } = useAsync(async () => {
    const { data, error } = await supabase.from('reservations').select('code,status,check_in,check_out,nights,adults,children,subtotal,discount_total,services_total,vat_total,tourist_tax_total,total,paid_total,refunded_total,source,payment_method,created_at,guests(full_name,email),reservation_rooms(room_categories(name))').gte('check_in', from).lte('check_in', to).order('check_in')
    if (error) throw error
    return data as any[]
  }, [from, to])
  const valid = (data ?? []).filter((r) => ['confirmed', 'checked_in', 'checked_out'].includes(r.status))
  const sum = (k: string, rows = valid) => rows.reduce((s, r) => s + Number(r[k] ?? 0), 0)
  const byCat: Record<string, { n: number; rev: number }> = {}
  valid.forEach((r) => r.reservation_rooms.forEach((x: any) => { const n = x.room_categories?.name ?? '—'; byCat[n] = byCat[n] ?? { n: 0, rev: 0 }; byCat[n].n += r.nights; byCat[n].rev += Number(r.subtotal) / r.reservation_rooms.length }))
  const cancelled = (data ?? []).filter((r) => ['cancelled', 'refunded', 'rejected'].includes(r.status)).length
  const rows = (data ?? []).map((r) => ({ codigo: r.code, estado: STATUS[r.status as keyof typeof STATUS]?.label, cliente: r.guests?.full_name, email: r.guests?.email, categorias: r.reservation_rooms.map((x: any) => x.room_categories?.name).join(' + '), entrada: r.check_in, saida: r.check_out, noites: r.nights, alojamento: r.subtotal, desconto: r.discount_total, extras: r.services_total, iva: r.vat_total, taxa_turistica: r.tourist_tax_total, total: r.total, pago: r.paid_total, reembolsado: r.refunded_total, origem: r.source, criada_em: r.created_at }))
  return (
    <Page title="Relatórios" sub="Reservas com entrada no período. Receita = reservas confirmadas, em casa e concluídas."
      actions={<div className="flex flex-wrap items-center gap-2"><input type="date" className="field !w-auto !py-2 text-sm" value={from} max={to} onChange={(e) => setFrom(e.target.value)} aria-label="De" /><input type="date" className="field !w-auto !py-2 text-sm" value={to} min={from} onChange={(e) => setTo(e.target.value)} aria-label="Até" /><button className="btn btn-primary btn-sm" onClick={() => downloadCsv(`relatorio-${from}-${to}.csv`, rows)}>Exportar CSV</button></div>}>
      {loading && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      {data && <div className="space-y-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><Kpi label="Reservas válidas" value={String(valid.length)} sub={`${cancelled} canceladas/rejeitadas`} /><Kpi label="Total faturado" value={eur2(sum('total'))} sub={`IVA incluído: ${eur2(sum('vat_total'))}`} /><Kpi label="Recebido" value={eur2(sum('paid_total'))} sub={`Reembolsado: ${eur2(sum('refunded_total'))}`} /><Kpi label="Noites vendidas" value={String(valid.reduce((s, r) => s + r.nights * r.reservation_rooms.length, 0))} sub={`Taxa turística: ${eur2(sum('tourist_tax_total'))}`} /></div>
        <section className="card overflow-x-auto"><h2 className="p-4 text-2xl">Por categoria</h2><table className="adm-table"><thead><tr><th>Categoria</th><th className="text-right">Noites</th><th className="text-right">Receita de alojamento</th></tr></thead><tbody>{Object.entries(byCat).map(([k, v]) => <tr key={k}><td>{k}</td><td className="text-right">{v.n}</td><td className="text-right">{eur2(v.rev)}</td></tr>)}{Object.keys(byCat).length === 0 && <tr><td colSpan={3} className="py-6 text-center text-granito">Sem dados no período.</td></tr>}</tbody></table></section>
        <section className="card overflow-x-auto"><h2 className="p-4 text-2xl">Reservas do período</h2><table className="adm-table"><thead><tr><th>Código</th><th>Cliente</th><th>Entrada</th><th>Estado</th><th className="text-right">Total</th><th className="text-right">Pago</th></tr></thead><tbody>{data.map((r) => <tr key={r.code}><td>{r.code}</td><td>{r.guests?.full_name}</td><td>{r.check_in}</td><td>{STATUS[r.status as keyof typeof STATUS]?.label}</td><td className="text-right">{eur2(r.total)}</td><td className="text-right">{eur2(r.paid_total)}</td></tr>)}</tbody></table></section>
      </div>}
    </Page>
  )
}
