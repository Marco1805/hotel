import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, rpc, useAsync, useCategories, useSettings } from '../lib/data'
import { eur2, fmtDate, fmtDateTime, img, nightsBetween, PAYMENT_METHODS, plural, STATUS } from '../lib/format'
import { supabase, errorMessage } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import type { Availability, Quote, ReservationStatus } from '../lib/types'
import { PageHead } from '../components/Layout'
import { SearchBar, useStayParams } from '../components/SearchBar'
import { ErrorBox, Field, Spinner, useToast } from '../components/ui'

const STEPS = ['Quartos e tarifa', 'Serviços extra', 'Os seus dados', 'Pagamento']

export function Booking() {
  const p = useStayParams()
  const nav = useNavigate()
  const { user } = useAuth()
  const toast = useToast()
  const { data: cats } = useCategories()
  const { data: plans } = useAsync(api.ratePlans, [], 'plans')
  const { data: extras } = useAsync(api.extras, [], 'extras')
  const { data: settings } = useSettings()
  const valid = Boolean(p.ci && p.co && p.co > p.ci)
  const nights = valid ? nightsBetween(p.ci, p.co) : 0

  const [step, setStep] = useState(0)
  const [slots, setSlots] = useState<string[]>([])
  const [planId, setPlanId] = useState('')
  const [promo, setPromo] = useState(p.promo.toUpperCase())
  const [promoApplied, setPromoApplied] = useState(p.promo.toUpperCase())
  const [svc, setSvc] = useState<Record<string, number>>({})
  const [guest, setGuest] = useState({ full_name: '', email: '', phone: '', nif: '', country: 'Portugal' })
  const [requests, setRequests] = useState('')
  const [consent, setConsent] = useState(false)
  const [marketing, setMarketing] = useState(false)
  const [method, setMethod] = useState('')
  const [errs, setErrs] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [avail, setAvail] = useState<Record<string, Availability> | null>(null)
  const [availErr, setAvailErr] = useState('')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [quoteErr, setQuoteErr] = useState('')
  const [quoting, setQuoting] = useState(false)

  useEffect(() => { document.title = 'Reservar | Casa Foz Hotel & Spa' }, [])

  // Plano por omissão
  useEffect(() => {
    if (!plans?.length || planId) return
    const wanted = plans.find((x) => x.code === p.plan) ?? plans.find((x) => x.code === 'standard') ?? plans[0]
    setPlanId(wanted.id)
  }, [plans, planId, p.plan])

  // Disponibilidade real
  useEffect(() => {
    if (!valid) { setAvail(null); return }
    let alive = true
    setAvailErr('')
    rpc<Availability[]>('search_availability', { p_check_in: p.ci, p_check_out: p.co, p_adults: p.adults, p_children: p.children, p_rooms: p.rooms })
      .then((rows) => { if (alive) setAvail(Object.fromEntries(rows.map((r) => [r.category_id, r]))) })
      .catch((e) => alive && setAvailErr(errorMessage(e)))
    return () => { alive = false }
  }, [valid, p.ci, p.co, p.adults, p.children, p.rooms])

  // Quartos iniciais
  useEffect(() => {
    if (!cats || !avail || slots.length) return
    const pre = cats.find((c) => c.slug === p.cat)
    const pick = pre && avail[pre.id]?.fits ? pre : cats.find((c) => avail[c.id]?.fits)
    if (pick) setSlots(Array.from({ length: p.rooms }, () => pick.id))
  }, [cats, avail, slots.length, p.cat, p.rooms])
  useEffect(() => { setSlots([]) }, [p.ci, p.co, p.rooms])

  // Dados do utilizador autenticado
  useEffect(() => {
    if (!user) return
    supabase.from('profiles').select('full_name,email,phone,nif,country').eq('id', user.id).maybeSingle().then(({ data }) => {
      setGuest((g) => ({ ...g, full_name: g.full_name || data?.full_name || '', email: user.email ?? data?.email ?? '', phone: g.phone || data?.phone || '', nif: g.nif || data?.nif || '', country: data?.country || g.country }))
    })
  }, [user])

  const payload = useMemo(() => ({
    check_in: p.ci, check_out: p.co, adults: p.adults, children: p.children, rooms: slots, rate_plan_id: planId || null,
    promo_code: promoApplied || null, services: Object.entries(svc).filter(([, q]) => q > 0).map(([id, qty]) => ({ id, qty }))
  }), [p.ci, p.co, p.adults, p.children, slots, planId, promoApplied, svc])

  const lastReq = useRef(0)
  useEffect(() => {
    if (!valid || !slots.length || !planId) { setQuote(null); return }
    const id = ++lastReq.current
    setQuoting(true)
    const t = setTimeout(() => {
      rpc<Quote>('quote_stay', { p: payload })
        .then((q) => { if (id === lastReq.current) { setQuote(q); setQuoteErr('') } })
        .catch((e) => { if (id === lastReq.current) { setQuote(null); setQuoteErr(errorMessage(e)) } })
        .finally(() => { if (id === lastReq.current) setQuoting(false) })
    }, 250)
    return () => clearTimeout(t)
  }, [payload, valid, slots.length, planId])

  const plan = plans?.find((x) => x.id === planId)
  const methods = (settings?.payment_methods ?? ['card', 'transfer', 'pay_at_hotel']).filter((m) => (plan?.payment_mode === 'at_hotel' ? m === 'pay_at_hotel' : m !== 'pay_at_hotel'))
  useEffect(() => { if (methods.length && !methods.includes(method)) setMethod(methods[0]) }, [plan?.id, settings]) // eslint-disable-line

  const usage = (id: string) => slots.filter((s) => s === id).length
  const slotOk = slots.length > 0 && slots.every((s) => avail?.[s] && avail[s].available >= usage(s) && p.adults <= slots.reduce((a, x) => a + (cats?.find((c) => c.id === x)?.capacity_adults ?? 0), 0))

  function next() {
    if (step === 0) {
      if (!valid) return toast('Escolha primeiro as datas.', 'erro')
      if (!slotOk || !quote) return toast(quoteErr || 'Escolha quartos disponíveis para todos os hóspedes.', 'erro')
    }
    if (step === 2 && !validateGuest()) return
    setStep(step + 1); window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function validateGuest() {
    const e: Record<string, string> = {}
    if (guest.full_name.trim().length < 2) e.full_name = 'Indique o nome completo.'
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(guest.email)) e.email = 'Indique um email válido.'
    if (guest.phone.trim().length < 6) e.phone = 'Indique um telefone de contacto.'
    if (guest.nif && !/^\d{9}$/.test(guest.nif.replace(/\s/g, ''))) e.nif = 'O NIF tem 9 dígitos.'
    if (!consent) e.consent = 'É necessário aceitar os termos e a política de privacidade.'
    setErrs(e)
    return Object.keys(e).length === 0
  }

  async function confirm() {
    if (!validateGuest()) return setStep(2)
    if (!method) return toast('Escolha um método de pagamento.', 'erro')
    setBusy(true)
    try {
      const res = await rpc<{ id: string; code: string; status: ReservationStatus; deposit: number; payment_method: string }>('create_reservation', {
        p: { ...payload, guest: { ...guest, nif: guest.nif.replace(/\s/g, ''), marketing_consent: marketing }, payment_method: method, special_requests: requests, consent }
      })
      if (marketing) await supabase.from('newsletter_subscribers').insert({ email: guest.email.trim() })
      if (method === 'card' && res.deposit > 0) {
        const { data, error } = await supabase.functions.invoke('criar-pagamento', { body: { code: res.code, email: guest.email, origin: window.location.origin } })
        if (!error && data?.url) { window.location.href = data.url; return }
        sessionStorage.setItem('cf-pay-note', 'stripe')
      }
      nav(`/reserva/confirmada?code=${res.code}&email=${encodeURIComponent(guest.email)}`)
    } catch (e) {
      toast(errorMessage(e), 'erro')
      setStep(0)
    } finally { setBusy(false) }
  }

  const payNow = quote ? (method === 'pay_at_hotel' || plan?.payment_mode === 'at_hotel' ? 0 : quote.deposit) : 0

  return (
    <>
      <PageHead title="Reservar" text="Escolha as datas e o quarto. Os preços e a disponibilidade vêm diretamente do sistema do hotel." />
      <div className="container-x py-10">
        <SearchBar variant="inline" to="/reservar" extra={p.cat ? { cat: p.cat } : undefined} />
        {!valid && <div className="mt-8"><ErrorBox message="Escolha as datas de entrada e de saída para ver os quartos disponíveis." /></div>}
        {availErr && <div className="mt-6"><ErrorBox message={availErr} /></div>}
      </div>
      {valid && (
        <div className="container-x grid gap-12 pb-28 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <ol className="mb-10 grid grid-cols-4 gap-2" aria-label="Passos da reserva">
              {STEPS.map((s, i) => <li key={s} className={`border-t-2 pt-3 text-sm ${i === step ? 'border-azulejo font-semibold' : i < step ? 'border-ink' : 'border-ink/15 text-granito'}`}>{s}</li>)}
            </ol>

            {step === 0 && (
              <section aria-labelledby="s0">
                <h2 id="s0" className="text-3xl">Quartos disponíveis</h2>
                <p className="note mt-1">{plural(nights, 'noite', 'noites')} · {plural(p.adults, 'adulto', 'adultos')}{p.children ? ` · ${plural(p.children, 'criança', 'crianças')}` : ''} · {plural(p.rooms, 'quarto', 'quartos')}</p>
                {!avail && !availErr && <Spinner />}
                <div className="mt-6 space-y-4">
                  {slots.map((sid, i) => (
                    <div key={i} className="border border-ink/15 bg-white/50 p-4">
                      {p.rooms > 1 && <p className="mb-3 text-sm font-semibold">Quarto {i + 1}</p>}
                      <div className="grid gap-3 sm:grid-cols-2">
                        {(cats ?? []).map((c) => {
                          const a = avail?.[c.id]
                          const taken = usage(c.id) - (sid === c.id ? 1 : 0)
                          const ok = a && a.fits !== false && a.available > taken && (a.min_nights <= nights)
                          return (
                            <label key={c.id} className={`flex cursor-pointer gap-3 border p-3 transition ${sid === c.id ? 'border-azulejo bg-azulejo/5' : 'border-ink/15 hover:border-ink/40'} ${!a || (!ok && sid !== c.id) ? 'opacity-45' : ''}`}>
                              <input type="radio" name={`slot${i}`} className="mt-1" checked={sid === c.id} disabled={!ok && sid !== c.id} onChange={() => setSlots(slots.map((x, j) => (j === i ? c.id : x)))} />
                              <img src={img(c.cover_url, 300)} alt="" className="h-16 w-20 shrink-0 object-cover" />
                              <span className="min-w-0 flex-1"><span className="block font-semibold">{c.name}</span><span className="note block">{c.area_m2} m² · até {c.capacity_adults + c.capacity_children} pessoas</span><span className="block text-sm">{a ? <>{eur2(a.total)} <span className="text-granito">({eur2(a.nightly_average)}/noite)</span></> : '—'}</span>
                                <span className={`text-xs font-semibold ${ok ? 'text-ok' : 'text-erro'}`}>{!a ? '' : a.available === 0 ? 'Esgotado' : a.min_nights > nights ? `Mínimo ${a.min_nights} noites` : !a.fits && a.available > 0 && a.available < p.rooms ? 'Sem quartos suficientes' : ok ? (a.available <= 2 ? `Restam ${a.available}` : 'Disponível') : 'Indisponível'}</span></span>
                            </label>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                  {avail && slots.length === 0 && <ErrorBox message="Não existem quartos disponíveis para estas datas e número de hóspedes. Experimente outras datas." />}
                </div>
                <h2 className="mt-12 text-3xl">Tarifa</h2>
                <div className="mt-5 space-y-3">
                  {(plans ?? []).map((r) => (
                    <label key={r.id} className={`flex cursor-pointer items-start gap-4 border p-4 transition ${planId === r.id ? 'border-azulejo bg-azulejo/5' : 'border-ink/15 hover:border-ink/40'}`}>
                      <input type="radio" name="plan" className="mt-1.5" checked={planId === r.id} onChange={() => setPlanId(r.id)} />
                      <span className="flex-1"><span className="block font-semibold">{r.name}</span><span className="note block">{r.description}</span>
                        <span className="mt-2 flex flex-wrap gap-2 text-xs">{r.breakfast_included && <span className="chip bg-ok/15 text-ok">Pequeno-almoço incluído</span>}<span className={`chip ${r.refundable ? 'bg-ink/10 text-ink/80' : 'bg-erro/10 text-erro'}`}>{r.refundable ? `Cancelamento gratuito até ${r.free_cancellation_days} dias antes`.replace('até 2 dias', 'até 48 horas') : 'Não reembolsável'}</span></span></span>
                      <span className="text-sm font-semibold">{r.price_modifier_pct === 0 ? 'Preço base' : `${r.price_modifier_pct > 0 ? '+' : ''}${r.price_modifier_pct}%`}</span>
                    </label>
                  ))}
                </div>
                <div className="mt-10 flex max-w-md items-end gap-3">
                  <div className="flex-1"><Field label="Código promocional"><input className="field uppercase" value={promo} onChange={(e) => setPromo(e.target.value)} placeholder="Opcional" /></Field></div>
                  <button className="btn btn-ghost" onClick={() => setPromoApplied(promo.trim().toUpperCase())}>Aplicar</button>
                </div>
                {quoteErr && <div className="mt-4"><ErrorBox message={quoteErr} /></div>}
              </section>
            )}

            {step === 1 && (
              <section aria-labelledby="s1">
                <h2 id="s1" className="text-3xl">Serviços extra</h2>
                <p className="note mt-1">Opcionais. Pode adicioná-los agora ou na receção.</p>
                <div className="mt-6 divide-y divide-ink/10 border-y border-ink/10">
                  {(extras ?? []).map((x) => (
                    <div key={x.id} className="flex flex-wrap items-center justify-between gap-4 py-5">
                      <div className="max-w-md"><p className="font-semibold">{x.name}</p><p className="note">{x.description}</p></div>
                      <div className="flex items-center gap-5"><span className="text-sm">{eur2(x.price)} <span className="text-granito">{x.pricing_type === 'per_night' ? 'por noite' : x.pricing_type === 'per_person' ? 'por pessoa' : 'por estadia'}</span></span>
                        <div className="flex items-center border border-ink/25" role="group" aria-label={`Quantidade de ${x.name}`}>
                          <button className="px-3 py-2" onClick={() => setSvc({ ...svc, [x.id]: Math.max(0, (svc[x.id] ?? 0) - 1) })} aria-label="Menos">−</button>
                          <span className="w-8 text-center" aria-live="polite">{svc[x.id] ?? 0}</span>
                          <button className="px-3 py-2" onClick={() => setSvc({ ...svc, [x.id]: Math.min(x.pricing_type === 'per_person' ? p.adults + p.children : 10, (svc[x.id] ?? 0) + 1) })} aria-label="Mais">+</button>
                        </div></div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {step === 2 && (
              <section aria-labelledby="s2">
                <h2 id="s2" className="text-3xl">Os seus dados</h2>
                {!user && <p className="note mt-2">Já tem conta? <Link className="underline" to="/entrar" state={{ from: `/reservar${window.location.search}` }}>Inicie sessão</Link> para ver a reserva na sua área de cliente. Também pode continuar sem conta.</p>}
                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                  <Field label="Nome completo" error={errs.full_name}><input className="field" autoComplete="name" value={guest.full_name} onChange={(e) => setGuest({ ...guest, full_name: e.target.value })} /></Field>
                  <Field label="Email" error={errs.email}><input type="email" className="field" autoComplete="email" value={guest.email} readOnly={Boolean(user)} onChange={(e) => setGuest({ ...guest, email: e.target.value })} /></Field>
                  <Field label="Telefone" error={errs.phone}><input className="field" autoComplete="tel" value={guest.phone} onChange={(e) => setGuest({ ...guest, phone: e.target.value })} /></Field>
                  <Field label="País"><input className="field" autoComplete="country-name" value={guest.country} onChange={(e) => setGuest({ ...guest, country: e.target.value })} /></Field>
                  <Field label="NIF (opcional, para fatura)" error={errs.nif}><input className="field" inputMode="numeric" value={guest.nif} onChange={(e) => setGuest({ ...guest, nif: e.target.value })} /></Field>
                  <div className="sm:col-span-2"><Field label="Pedidos especiais (opcional)" hint="Hora prevista de chegada, berço, andar alto… Os pedidos dependem de disponibilidade."><textarea rows={4} maxLength={1500} className="field" value={requests} onChange={(e) => setRequests(e.target.value)} /></Field></div>
                  <div className="space-y-3 sm:col-span-2">
                    <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>Li e aceito os <Link className="underline" to="/termos" target="_blank">termos e condições</Link>, a <Link className="underline" to="/politica-reservas" target="_blank">política de cancelamento</Link> e a <Link className="underline" to="/privacidade" target="_blank">política de privacidade</Link>.</span></label>
                    {errs.consent && <p className="field-error">{errs.consent}</p>}
                    <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} /><span>Quero receber novidades e ofertas por email (opcional).</span></label>
                  </div>
                </div>
              </section>
            )}

            {step === 3 && quote && (
              <section aria-labelledby="s3">
                <h2 id="s3" className="text-3xl">Pagamento</h2>
                <div className="mt-6 space-y-3">
                  {methods.map((m) => (
                    <label key={m} className={`flex cursor-pointer items-start gap-4 border p-4 ${method === m ? 'border-azulejo bg-azulejo/5' : 'border-ink/15'}`}>
                      <input type="radio" name="pay" className="mt-1.5" checked={method === m} onChange={() => setMethod(m)} />
                      <span><span className="block font-semibold">{PAYMENT_METHODS[m]}</span><span className="note block">{m === 'card' ? `Pagamento seguro processado pelo Stripe. A reserva fica retida durante ${settings?.hold_minutes ?? 30} minutos até ao pagamento.` : m === 'transfer' ? `Enviamos os dados bancários por email. A transferência tem de ser recebida em ${settings?.payment_deadline_hours ?? 48} horas.` : 'Sem pagamento antecipado. O pagamento é feito no hotel, no check-in.'}</span></span>
                    </label>
                  ))}
                </div>
                <div className="mt-6 border border-ink/15 bg-white/50 p-5 text-sm">
                  <p className="flex justify-between"><span>A pagar agora</span><strong>{eur2(payNow)}</strong></p>
                  <p className="mt-1 flex justify-between"><span>A pagar no hotel</span><strong>{eur2(quote.total - payNow)}</strong></p>
                </div>
                <p className="note mt-4">Nunca guardamos dados do seu cartão. Os pagamentos por cartão só ficam confirmados depois de validados pelo prestador de pagamentos.</p>
              </section>
            )}

            <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
              {step > 0 ? <button className="btn btn-ghost" onClick={() => setStep(step - 1)}>Voltar</button> : <span />}
              {step < 3 ? <button className="btn btn-primary" onClick={next} disabled={step === 0 && (quoting || !quote)}>Continuar</button> : <button className="btn btn-primary" onClick={confirm} disabled={busy || !quote}>{busy ? 'A confirmar…' : method === 'card' && payNow > 0 ? `Pagar ${eur2(payNow)} e reservar` : 'Confirmar reserva'}</button>}
            </div>
          </div>

          <aside className="lg:col-span-4" aria-label="Resumo da reserva">
            <div className="sticky top-24 border border-ink/15 bg-white/60 p-6">
              <h2 className="text-2xl">Resumo</h2>
              <p className="note mt-1">{fmtDate(p.ci)} → {fmtDate(p.co)} · {plural(nights, 'noite', 'noites')}</p>
              {quote ? (
                <dl className={`mt-5 space-y-2 text-sm ${quoting ? 'opacity-50' : ''}`}>
                  {quote.rooms.map((r, i) => <div key={i} className="flex justify-between gap-4"><dt>{r.name}<span className="note block">{eur2(r.nightly_average)} / noite</span></dt><dd>{eur2(r.total)}</dd></div>)}
                  {quote.discount > 0 && <div className="flex justify-between text-ok"><dt>Desconto {promoApplied && `(${promoApplied})`}</dt><dd>−{eur2(quote.discount)}</dd></div>}
                  {quote.services.map((s) => <div key={s.id} className="flex justify-between gap-4"><dt>{s.name} × {s.qty}</dt><dd>{eur2(s.total)}</dd></div>)}
                  <div className="flex justify-between"><dt>Taxa turística</dt><dd>{eur2(quote.tourist_tax)}</dd></div>
                  <div className="flex justify-between border-t border-ink/15 pt-3 font-display text-3xl"><dt>Total</dt><dd>{eur2(quote.total)}</dd></div>
                  <p className="note">IVA incluído: {eur2(quote.vat)}. Tarifa: {quote.rate_plan}.</p>
                </dl>
              ) : <p className="note mt-5">{quoteErr || (quoting ? 'A calcular…' : 'Escolha um quarto para ver o preço.')}</p>}
            </div>
          </aside>
        </div>
      )}
    </>
  )
}

export function BookingConfirmed() {
  const [sp] = useSearchParams()
  const code = sp.get('code') ?? ''
  const email = sp.get('email') ?? ''
  const [r, setR] = useState<any>(null)
  const [err, setErr] = useState('')
  const [tries, setTries] = useState(0)
  const stripeNote = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('cf-pay-note') === 'stripe'
  useEffect(() => { document.title = 'Reserva | Casa Foz Hotel & Spa' }, [])
  useEffect(() => {
    let alive = true
    rpc<any>('lookup_reservation', { p_code: code, p_email: email }).then((d) => { if (!alive) return; if (!d) setErr('Reserva não encontrada.'); else setR(d) }).catch((e) => alive && setErr(errorMessage(e)))
    return () => { alive = false }
  }, [code, email, tries])
  // A confirmação de pagamentos por cartão chega por webhook: voltar a consultar durante um minuto
  useEffect(() => {
    if (!r || r.status !== 'awaiting_payment' || tries > 20) return
    const t = setTimeout(() => setTries((n) => n + 1), 3000)
    return () => clearTimeout(t)
  }, [r, tries])
  const st = r ? STATUS[r.status as ReservationStatus] : null
  return (
    <>
      <PageHead title="A sua reserva" />
      <div className="container-x max-w-3xl py-16">
        {err && <ErrorBox message={err} />}
        {!r && !err && <Spinner />}
        {r && (
          <div className="border border-ink/15 bg-white/60 p-8" id="recibo">
            <p className="text-sm text-granito">Código da reserva</p>
            <p className="font-display text-6xl tracking-tight">{r.code}</p>
            <p className="mt-3"><span className={`chip ${st?.tone}`}>{st?.label}</span></p>
            {r.status === 'confirmed' && <p className="mt-5">A reserva está confirmada. Enviámos os detalhes para <strong>{email}</strong>.</p>}
            {r.status === 'awaiting_payment' && <p className="mt-5 border-l-4 border-alerta bg-alerta/10 p-4 text-sm">A reserva está a aguardar pagamento. {stripeNote ? 'O pagamento por cartão ainda não está disponível neste ambiente de demonstração (o prestador de pagamentos não está configurado). A reserva fica retida durante o prazo indicado e pode ser paga por transferência, contactando a receção.' : 'Só fica confirmada depois de o pagamento ser validado.'}</p>}
            <dl className="mt-8 grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="text-granito">Entrada</dt><dd className="font-semibold">{fmtDate(r.check_in)}</dd></div>
              <div><dt className="text-granito">Saída</dt><dd className="font-semibold">{fmtDate(r.check_out)}</dd></div>
              <div><dt className="text-granito">Hóspedes</dt><dd className="font-semibold">{plural(r.adults, 'adulto', 'adultos')}{r.children ? `, ${plural(r.children, 'criança', 'crianças')}` : ''}</dd></div>
              <div><dt className="text-granito">Quartos</dt><dd className="font-semibold">{r.rooms.map((x: { category: string }) => x.category).join(', ')}</dd></div>
              <div><dt className="text-granito">Total</dt><dd className="font-semibold">{eur2(r.total)}</dd></div>
              <div><dt className="text-granito">Pago / em dívida</dt><dd className="font-semibold">{eur2(r.paid_total)} / {eur2(r.balance_due)}</dd></div>
            </dl>
            <div className="mt-8 flex flex-wrap gap-3 no-print"><button className="btn btn-ink" onClick={() => window.print()}>Imprimir comprovativo</button><Link to="/" className="btn btn-ghost">Voltar ao início</Link><Link to="/conta" className="btn btn-ghost">A minha conta</Link></div>
            <p className="note mt-6">Emitido em {fmtDateTime(new Date().toISOString())}. Documento informativo, sem valor fiscal.</p>
          </div>
        )}
      </div>
    </>
  )
}

export function LookupReservation() {
  const [code, setCode] = useState('')
  const [email, setEmail] = useState('')
  const nav = useNavigate()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { document.title = 'Consultar reserva | Casa Foz Hotel & Spa' }, [])
  async function go(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('')
    try { const d = await rpc<unknown>('lookup_reservation', { p_code: code, p_email: email }); if (!d) setErr('Não encontrámos nenhuma reserva com esse código e email.'); else nav(`/reserva/confirmada?code=${code.trim().toUpperCase()}&email=${encodeURIComponent(email.trim())}`) }
    catch (x) { setErr(errorMessage(x)) } finally { setBusy(false) }
  }
  return (
    <>
      <PageHead title="Consultar reserva" text="Introduza o código da reserva e o email usado na marcação." />
      <div className="container-x max-w-xl py-16">
        <form onSubmit={go} className="space-y-5">
          <Field label="Código da reserva"><input className="field uppercase" value={code} onChange={(e) => setCode(e.target.value)} required /></Field>
          <Field label="Email"><input type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
          {err && <ErrorBox message={err} />}
          <button className="btn btn-primary" disabled={busy}>{busy ? 'A procurar…' : 'Consultar'}</button>
        </form>
      </div>
    </>
  )
}
