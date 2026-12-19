import { useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { addDays, fmtDate, iso, parseDate, todayIso } from '../lib/format'
import { ErrorBox, Modal, Spinner } from '../components/ui'
import { Page } from './ui'

const COLORS: Record<string, string> = { pending: '#C58A1B', awaiting_payment: '#C58A1B', confirmed: '#1C4CAE', checked_in: '#2F7A57', checked_out: '#6B777C' }

export default function CalendarView() {
  const [start, setStart] = useState(todayIso())
  const [days, setDays] = useState(21)
  const [info, setInfo] = useState<any>(null)
  const end = addDays(start, days)
  const { data, loading, error, reload } = useAsync(async () => {
    const [rooms, rr, mb, cl] = await Promise.all([
      supabase.from('rooms').select('id,number,status,room_categories(name)').order('number'),
      supabase.from('reservation_rooms').select('id,room_id,check_in,check_out,reservations(id,code,status,guests(full_name))').lt('check_in', end).gt('check_out', start).eq('blocks', true),
      supabase.from('maintenance_blocks').select('*').lt('starts_on', end).gte('ends_on', start),
      supabase.from('closure_periods').select('*').lt('starts_on', end).gte('ends_on', start)
    ])
    if (rooms.error) throw rooms.error
    return { rooms: rooms.data as any[], rr: (rr.data ?? []) as any[], mb: (mb.data ?? []) as any[], cl: (cl.data ?? []) as any[] }
  }, [start, days])
  const cols = useMemo(() => Array.from({ length: days }, (_, i) => addDays(start, i)), [start, days])
  const W = 100 / days
  const pos = (a: string, b: string) => { const s = Math.max(0, (parseDate(a).getTime() - parseDate(start).getTime()) / 86400000), e = Math.min(days, (parseDate(b).getTime() - parseDate(start).getTime()) / 86400000); return { left: `${s * W}%`, width: `${Math.max(e - s, 0.5) * W}%` } }
  return (
    <Page title="Calendário" sub="Ocupação por quarto. Clique numa reserva para ver o resumo."
      actions={<div className="flex items-center gap-2"><button className="btn btn-ghost btn-sm" onClick={() => setStart(addDays(start, -7))}>‹ Semana</button><button className="btn btn-ghost btn-sm" onClick={() => setStart(todayIso())}>Hoje</button><button className="btn btn-ghost btn-sm" onClick={() => setStart(addDays(start, 7))}>Semana ›</button><select className="field !w-auto !py-2 text-sm" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Dias"><option value={14}>14 dias</option><option value={21}>21 dias</option><option value={31}>31 dias</option></select><button className="btn btn-ghost btn-sm" onClick={reload}>Atualizar</button></div>}>
      {loading && !data && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <div className="card overflow-x-auto"><div className="min-w-[900px]">
          <div className="grid grid-cols-[130px_1fr] border-b border-ink/15 text-xs"><div className="p-2 font-semibold">Quarto</div><div className="relative flex">{cols.map((c) => <div key={c} className={`flex-1 border-l border-ink/10 py-2 text-center ${c === todayIso() ? 'bg-azulejo/10 font-bold' : [0, 6].includes(parseDate(c).getDay()) ? 'bg-ink/[.04]' : ''}`}>{c.slice(8)}<span className="block text-[10px] text-granito">{new Intl.DateTimeFormat('pt-PT', { month: 'short' }).format(parseDate(c))}</span></div>)}</div></div>
          {data.rooms.map((r) => (
            <div key={r.id} className="grid grid-cols-[130px_1fr] border-b border-ink/10">
              <div className="p-2 text-sm"><strong>{r.number}</strong> <span className="note">{r.room_categories?.name}</span></div>
              <div className="relative h-10">
                <div className="absolute inset-0 flex">{cols.map((c) => <div key={c} className="flex-1 border-l border-ink/[.07]" />)}</div>
                {data.cl.map((c) => <div key={c.id} className="absolute inset-y-0 bg-ink/15" style={pos(c.starts_on, addDays(c.ends_on, 1))} title={`Encerrado: ${c.reason ?? ''}`} />)}
                {data.mb.filter((m) => m.room_id === r.id).map((m) => <div key={m.id} className="absolute inset-y-1 overflow-hidden bg-erro/70 px-1 text-[11px] text-white" style={pos(m.starts_on, addDays(m.ends_on, 1))} title={`Manutenção: ${m.reason ?? ''}`}>Manutenção</div>)}
                {data.rr.filter((x) => x.room_id === r.id).map((x) => <button key={x.id} onClick={() => setInfo(x)} className="absolute inset-y-1 overflow-hidden px-1.5 text-left text-[11px] font-semibold text-white outline-offset-2 hover:brightness-110" style={{ ...pos(x.check_in, x.check_out), background: COLORS[x.reservations?.status] ?? '#1C4CAE' }}>{x.reservations?.guests?.full_name}</button>)}
              </div>
            </div>
          ))}
        </div></div>
      )}
      <div className="mt-3 flex flex-wrap gap-4 text-xs"><span><i className="mr-1 inline-block h-3 w-3" style={{ background: COLORS.confirmed }} />Confirmada</span><span><i className="mr-1 inline-block h-3 w-3" style={{ background: COLORS.pending }} />Pendente / por pagar</span><span><i className="mr-1 inline-block h-3 w-3" style={{ background: COLORS.checked_in }} />Em casa</span><span><i className="mr-1 inline-block h-3 w-3 bg-erro/70" />Manutenção</span><span><i className="mr-1 inline-block h-3 w-3 bg-ink/15" />Encerramento</span></div>
      <Modal open={!!info} onClose={() => setInfo(null)} title="Reserva">{info && <div className="space-y-2 text-sm"><p className="text-xl font-semibold">{info.reservations?.code}</p><p>{info.reservations?.guests?.full_name}</p><p>{fmtDate(info.check_in)} → {fmtDate(info.check_out)}</p><p className="note">Para alterar, abra a reserva em Reservas e pesquise pelo código.</p></div>}</Modal>
    </Page>
  )
}
export { iso }
