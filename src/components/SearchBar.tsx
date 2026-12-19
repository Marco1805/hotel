import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { addDays, nightsBetween, todayIso } from '../lib/format'

export function useStayParams() {
  const [sp] = useSearchParams()
  const today = todayIso()
  const ci = sp.get('ci') ?? ''
  const co = sp.get('co') ?? ''
  return {
    ci: ci >= today ? ci : '', co, adults: Math.max(1, Number(sp.get('a') ?? 2) || 2), children: Math.max(0, Number(sp.get('c') ?? 0) || 0), rooms: Math.max(1, Number(sp.get('r') ?? 1) || 1),
    cat: sp.get('cat') ?? '', plan: sp.get('plan') ?? '', promo: sp.get('promo') ?? ''
  }
}

export function SearchBar({ variant = 'hero', to = '/reservar', extra }: { variant?: 'hero' | 'inline'; to?: string; extra?: Record<string, string> }) {
  const init = useStayParams()
  const nav = useNavigate()
  const today = todayIso()
  const [ci, setCi] = useState(init.ci)
  const [co, setCo] = useState(init.co)
  const [adults, setAdults] = useState(init.adults)
  const [children, setChildren] = useState(init.children)
  const [rooms, setRooms] = useState(init.rooms)
  const [err, setErr] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!ci || !co) return setErr('Escolha as datas de entrada e de saída.')
    if (ci < today) return setErr('A data de entrada não pode estar no passado.')
    if (co <= ci) return setErr('A saída tem de ser depois da entrada.')
    if (nightsBetween(ci, co) > 30) return setErr('A estadia máxima é de 30 noites.')
    if (adults < rooms) return setErr('Cada quarto precisa de pelo menos um adulto.')
    setErr('')
    const p = new URLSearchParams({ ci, co, a: String(adults), c: String(children), r: String(rooms), ...(extra ?? {}) })
    nav(`${to}?${p.toString()}`)
  }
  const hero = variant === 'hero'
  const box = hero ? 'bg-nevoeiro text-ink shadow-[0_30px_80px_-30px_rgba(0,0,0,.6)]' : 'border border-ink/15 bg-white/60'
  const lab = 'mb-1 block text-xs font-semibold text-granito'
  const inp = 'w-full bg-transparent py-1 text-[17px] font-medium focus:outline-none'
  return (
    <form onSubmit={submit} className={`${box} p-2`} aria-label="Pesquisa de disponibilidade" noValidate>
      <div className="grid gap-px bg-ink/10 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_.8fr_.8fr_.8fr_auto]">
        <label className="bg-nevoeiro px-5 py-3.5"><span className={lab}>Entrada</span><input type="date" className={inp} min={today} value={ci} onChange={(e) => { setCi(e.target.value); if (!co || co <= e.target.value) setCo(addDays(e.target.value, 1)) }} aria-label="Data de entrada" /></label>
        <label className="bg-nevoeiro px-5 py-3.5"><span className={lab}>Saída</span><input type="date" className={inp} min={ci ? addDays(ci, 1) : today} value={co} onChange={(e) => setCo(e.target.value)} aria-label="Data de saída" /></label>
        <label className="bg-nevoeiro px-5 py-3.5"><span className={lab}>Adultos</span><select className={inp} value={adults} onChange={(e) => setAdults(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label className="bg-nevoeiro px-5 py-3.5"><span className={lab}>Crianças</span><select className={inp} value={children} onChange={(e) => setChildren(Number(e.target.value))}>{[0, 1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></label>
        <label className="bg-nevoeiro px-5 py-3.5"><span className={lab}>Quartos</span><select className={inp} value={rooms} onChange={(e) => setRooms(Number(e.target.value))}>{[1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></label>
        <button className="btn btn-primary !rounded-none px-8 text-base sm:col-span-2 lg:col-span-1">Ver disponibilidade</button>
      </div>
      {err && <p className="field-error px-3 py-2" role="alert">{err}</p>}
    </form>
  )
}
