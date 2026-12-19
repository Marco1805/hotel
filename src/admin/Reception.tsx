import { supabase, errorMessage } from '../lib/supabase'
import { rpc, useAsync } from '../lib/data'
import { eur2, fmtDate, todayIso } from '../lib/format'
import { ErrorBox, Spinner, StatusChip, useToast } from '../components/ui'
import { Page } from './ui'

export default function Reception() {
  const toast = useToast()
  const t = todayIso()
  const { data, loading, error, reload } = useAsync(async () => {
    const sel = 'id,code,status,check_in,check_out,adults,children,balance_due,special_requests,guests(full_name,phone),reservation_rooms(rooms(number),room_categories(name))'
    const [a, b, c] = await Promise.all([
      supabase.from('reservations').select(sel).eq('check_in', t).in('status', ['confirmed', 'awaiting_payment', 'pending']).order('code'),
      supabase.from('reservations').select(sel).eq('check_out', t).eq('status', 'checked_in').order('code'),
      supabase.from('reservations').select(sel).eq('status', 'checked_in').neq('check_out', t).order('check_out')
    ])
    if (a.error) throw a.error
    return { arrivals: a.data as any[], departures: (b.data ?? []) as any[], inhouse: (c.data ?? []) as any[] }
  }, [])
  async function go(id: string, status: string, ok: string) { try { await rpc('set_reservation_status', { p_id: id, p_status: status }); toast(ok); reload() } catch (e) { toast(errorMessage(e), 'erro') } }
  const List = ({ rows, action, empty }: { rows: any[]; action?: (r: any) => React.ReactNode; empty: string }) => rows.length === 0 ? <p className="note py-4">{empty}</p> : (
    <ul className="divide-y divide-ink/10">{rows.map((r) => (
      <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
        <div><p className="font-semibold">{r.guests?.full_name} <span className="note">· {r.code}</span></p><p className="note">{r.reservation_rooms.map((x: any) => `${x.room_categories?.name} ${x.rooms?.number}`).join(', ')} · até {fmtDate(r.check_out)} · {r.adults} ad.{r.children ? ` + ${r.children} cr.` : ''}{r.guests?.phone ? ` · ${r.guests.phone}` : ''}</p>{r.special_requests && <p className="mt-1 border-l-2 border-azulejo pl-2">{r.special_requests}</p>}</div>
        <div className="flex items-center gap-3"><StatusChip status={r.status} />{r.balance_due > 0 && <span className="chip bg-alerta/15 text-alerta">Em dívida {eur2(r.balance_due)}</span>}{action?.(r)}</div>
      </li>))}</ul>
  )
  return (
    <Page title="Receção" sub="Chegadas, partidas e hóspedes em casa hoje." actions={<button className="btn btn-ghost btn-sm" onClick={reload}>Atualizar</button>}>
      {loading && !data && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      {data && <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5"><h2 className="text-2xl">Chegadas de hoje ({data.arrivals.length})</h2><List rows={data.arrivals} empty="Sem chegadas hoje." action={(r) => <button className="btn btn-primary btn-sm" onClick={() => go(r.id, 'checked_in', 'Check-in feito.')}>Fazer check-in</button>} /></section>
        <section className="card p-5"><h2 className="text-2xl">Partidas de hoje ({data.departures.length})</h2><List rows={data.departures} empty="Sem partidas hoje." action={(r) => <button className="btn btn-ink btn-sm" onClick={() => go(r.id, 'checked_out', 'Check-out feito.')}>Fazer check-out</button>} /></section>
        <section className="card p-5 lg:col-span-2"><h2 className="text-2xl">Em casa ({data.inhouse.length})</h2><List rows={data.inhouse} empty="Nenhum hóspede em casa." action={(r) => <button className="btn btn-ghost btn-sm" onClick={() => go(r.id, 'checked_out', 'Check-out feito.')}>Check-out</button>} /></section>
      </div>}
    </Page>
  )
}
