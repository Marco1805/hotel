import { useState } from 'react'
import { Link } from 'react-router-dom'
import { rpc, useAsync } from '../lib/data'
import { addDays, eur, fmtDateTime, fmtMonth, iso, todayIso } from '../lib/format'
import { ErrorBox, Spinner } from '../components/ui'
import { Kpi, Page } from './ui'
import { BarChart, HBars, LineChart } from './charts'

export default function Dashboard() {
  const [range, setRange] = useState('30')
  const [custom, setCustom] = useState({ from: addDays(todayIso(), -30), to: todayIso() })
  const to = range === 'custom' ? custom.to : todayIso()
  const from = range === 'custom' ? custom.from : range === 'year' ? `${new Date().getFullYear()}-01-01` : addDays(todayIso(), -Number(range))
  const { data: d, loading, error, reload } = useAsync(() => rpc<any>('admin_dashboard', { p_from: from, p_to: to }), [from, to])
  const delta = (a: number, b: number) => (b === 0 ? (a > 0 ? '+100%' : '—') : `${a >= b ? '+' : ''}${(((a - b) / b) * 100).toFixed(0)}%`)
  return (
    <Page title="Painel" sub="Dados em tempo real a partir da base de dados."
      actions={<div className="flex flex-wrap items-center gap-2"><select className="field !w-auto !py-2 text-sm" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Período"><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="90">Últimos 90 dias</option><option value="year">Este ano</option><option value="custom">Personalizado</option></select>
        {range === 'custom' && <><input type="date" className="field !w-auto !py-2 text-sm" value={custom.from} max={custom.to} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /><input type="date" className="field !w-auto !py-2 text-sm" value={custom.to} min={custom.from} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></>}<button className="btn btn-ghost btn-sm" onClick={reload}>Atualizar</button></div>}>
      {loading && !d && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      {d && (
        <div className="space-y-8">
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="Indicadores">
            <Kpi label="Reservas no período" value={String(d.counts.total)} sub={`${delta(d.comparison.reservations, d.comparison.reservations_previous)} face ao período anterior`} tone={d.comparison.reservations >= d.comparison.reservations_previous ? 'ok' : 'erro'} />
            <Kpi label="Confirmadas" value={String(d.counts.confirmed)} sub={`${d.counts.pending} pendentes · ${d.counts.cancelled} canceladas`} />
            <Kpi label="Receita do período" value={eur(d.revenue.period)} sub={`${delta(d.revenue.period, d.revenue.previous)} face ao anterior`} tone={d.revenue.period >= d.revenue.previous ? 'ok' : 'erro'} />
            <Kpi label="Receita do mês" value={eur(d.revenue.month)} sub={`Por receber: ${eur(d.revenue.pending_payments)}`} />
            <Kpi label="Check-ins hoje" value={String(d.today.check_ins)} />
            <Kpi label="Check-outs hoje" value={String(d.today.check_outs)} sub={`${d.today.in_house} reservas em casa`} />
            <Kpi label="Quartos ocupados" value={`${d.today.occupied_rooms} / ${d.today.total_rooms}`} sub={`${d.today.available_rooms} disponíveis`} />
            <Kpi label="Taxa de ocupação hoje" value={`${d.today.occupancy_rate ?? 0}%`} sub={`Média do período: ${d.comparison.occupancy}% (anterior ${d.comparison.occupancy_previous}%)`} />
          </section>
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card p-5"><h2 className="mb-3 text-2xl">Reservas por mês</h2><BarChart data={d.monthly.map((m: any) => ({ label: fmtMonth(m.month), value: m.reservations }))} /></section>
            <section className="card p-5"><h2 className="mb-3 text-2xl">Evolução da receita</h2><LineChart data={d.monthly.map((m: any) => ({ label: fmtMonth(m.month), value: Number(m.revenue) }))} format={(n) => eur(n)} /></section>
            <section className="card p-5"><h2 className="mb-3 text-2xl">Ocupação diária</h2><LineChart max={100} data={d.occupancy_daily.map((o: any) => ({ label: o.date.slice(5), value: Number(o.rate) }))} format={(n) => `${Math.round(n)}%`} color="#2F7A57" /></section>
            <section className="card p-5"><h2 className="mb-4 text-2xl">Receita por categoria</h2><HBars data={d.by_category.map((c: any) => ({ label: `${c.category} (${c.nights} noites)`, value: Number(c.revenue) }))} format={(n) => eur(n)} /></section>
          </div>
          <section className="card p-5"><div className="mb-3 flex items-center justify-between"><h2 className="text-2xl">Atividade recente</h2><Link to="/admin/reservas" className="link text-sm font-semibold">Ver reservas</Link></div>
            {d.recent.length === 0 ? <p className="note">Sem atividade recente.</p> : <ul className="divide-y divide-ink/10">{d.recent.map((n: any, i: number) => <li key={i} className="flex justify-between gap-4 py-2.5 text-sm"><span>{n.title}{n.body && <span className="note block">{n.body}</span>}</span><span className="note whitespace-nowrap">{fmtDateTime(n.created_at)}</span></li>)}</ul>}</section>
        </div>
      )}
    </Page>
  )
}
export { iso }
