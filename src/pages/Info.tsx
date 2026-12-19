import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { api, useAsync, useContent, useHotel } from '../lib/data'
import { eur, fmtDate, img, safeUrl, GALLERY_CATS } from '../lib/format'
import { supabase, errorMessage } from '../lib/supabase'
import { PageHead } from '../components/Layout'
import { Empty, ErrorBox, Field, Lightbox, Reveal, SectionTitle, Spinner, useToast } from '../components/ui'

export function Services() {
  const { data, loading, error } = useAsync(api.services, [], 'services')
  return (
    <>
      <PageHead title="Serviços" text="Tudo o que o hotel oferece, dentro e fora do quarto." image={img('https://commons.wikimedia.org/wiki/Special:FilePath/Indoor_pool_of_spa_with_open_door_at_Amantaka_luxury_Resort_%26_Hotel_in_Luang_Prabang_Laos.jpg', 1600)} />
      <div className="container-x py-16 lg:py-24">
        {loading && <Spinner />}{error && <ErrorBox message={error} />}
        <div className="space-y-20">
          {(data ?? []).map((s, i) => (
            <article key={s.id} id={s.slug} className="grid items-center gap-8 scroll-mt-24 lg:grid-cols-12">
              {s.image_url && <Reveal kind="img" className={`lg:col-span-6 ${i % 2 ? 'lg:order-2 lg:col-start-7' : ''}`}><img src={img(s.image_url, 1200)} alt={s.title} loading="lazy" className="aspect-[3/2] w-full object-cover" /></Reveal>}
              <div className={`${s.image_url ? 'lg:col-span-5' : 'lg:col-span-8'} ${i % 2 && s.image_url ? 'lg:col-start-1 lg:row-start-1' : s.image_url ? 'lg:col-start-8' : ''}`}>
                <h2 className="display-l text-4xl sm:text-5xl">{s.title}</h2>
                <p className="mt-4 text-lg text-ink/80">{s.description}</p>
                {s.details && <p className="mt-4 border-l-2 border-azulejo pl-4 text-sm text-granito">{s.details}</p>}
                {['salas-de-reunioes', 'eventos'].includes(s.slug) && <Link to={`/contactos?assunto=${encodeURIComponent(s.title)}`} className="btn btn-ink mt-6">Pedir orçamento</Link>}
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  )
}

export function Offers() {
  const { data, loading, error } = useAsync(api.offers, [], 'offers')
  return (
    <>
      <PageHead title="Ofertas e pacotes" text="Condições exclusivas para reservas diretas no site do hotel." image={img('https://commons.wikimedia.org/wiki/Special:FilePath/Swimming_pool_and_terrasse_of_Amantaka_luxury_Resort_%26_Hotel_in_Luang_Prabang_Laos.jpg', 1600)} />
      <div className="container-x py-16 lg:py-24">
        {loading && <Spinner />}{error && <ErrorBox message={error} />}
        {data && data.length === 0 && <Empty title="Sem ofertas ativas" text="Volte em breve ou reserve com a tarifa Standard." action={<Link to="/reservar" className="btn btn-ink">Reservar</Link>} />}
        <div className="space-y-px">
          {(data ?? []).map((o) => (
            <article key={o.id} className="grid gap-8 border-t border-ink/15 py-12 lg:grid-cols-12">
              <Reveal kind="img" className="lg:col-span-5"><div className="relative"><img src={img(o.image_url, 1000)} alt={o.title} loading="lazy" className="aspect-[4/3] w-full object-cover" />{o.badge && <span className="absolute left-4 top-4 bg-azulejo px-3 py-1.5 text-sm font-semibold text-white">{o.badge}</span>}</div></Reveal>
              <div className="lg:col-span-6 lg:col-start-7">
                <h2 className="display-l text-4xl sm:text-5xl">{o.title}</h2>
                <p className="mt-4 text-lg text-ink/80">{o.description}</p>
                <dl className="mt-6 grid grid-cols-2 gap-4 text-sm"><div><dt className="text-granito">Válida</dt><dd className="font-semibold">{o.starts_on ? fmtDate(o.starts_on) : '—'} a {o.ends_on ? fmtDate(o.ends_on) : '—'}</dd></div>{o.price_from && <div><dt className="text-granito">Desde</dt><dd className="font-semibold">{eur(o.price_from)}</dd></div>}<div><dt className="text-granito">Estadia mínima</dt><dd className="font-semibold">{o.min_nights} {o.min_nights === 1 ? 'noite' : 'noites'}</dd></div>{o.promo_codes?.code && <div><dt className="text-granito">Código</dt><dd className="font-mono font-semibold">{o.promo_codes.code}</dd></div>}</dl>
                {o.conditions && <p className="note mt-5">{o.conditions}</p>}
                <Link to={`/reservar${o.promo_codes?.code ? `?promo=${o.promo_codes.code}` : ''}`} className="btn btn-primary mt-7">Reservar com esta oferta</Link>
              </div>
            </article>
          ))}
        </div>
      </div>
    </>
  )
}

export function Gallery() {
  const { data, loading, error } = useAsync(api.gallery, [], 'gallery')
  const [cat, setCat] = useState('todas')
  const [lb, setLb] = useState<number | null>(null)
  const cats = useMemo(() => Array.from(new Set((data ?? []).map((g) => g.category))), [data])
  const list = (data ?? []).filter((g) => cat === 'todas' || g.category === cat)
  return (
    <>
      <PageHead title="Galeria" text="O hotel, os quartos, o spa e a Foz do Douro." image={img('https://commons.wikimedia.org/wiki/Special:FilePath/Foz_do_Douro_(26387458906).jpg', 1600)} />
      <div className="container-x py-12">
        <div className="mb-8 flex flex-wrap gap-2" role="tablist" aria-label="Categorias">
          {['todas', ...cats].map((c) => <button key={c} role="tab" aria-selected={cat === c} onClick={() => setCat(c)} className={`border px-4 py-2 text-sm font-semibold transition ${cat === c ? 'border-ink bg-ink text-nevoeiro' : 'border-ink/25 hover:border-ink'}`} style={{ borderRadius: 2 }}>{c === 'todas' ? 'Todas' : GALLERY_CATS[c] ?? c}</button>)}
        </div>
        {loading && <Spinner />}{error && <ErrorBox message={error} />}
        <div className="columns-1 gap-3 sm:columns-2 lg:columns-3">
          {list.map((g, i) => (
            <button key={g.id} onClick={() => setLb(i)} className="group mb-3 block w-full overflow-hidden" aria-label={`Ampliar: ${g.caption ?? 'fotografia'}`}><img src={img(g.url, 900)} alt={g.caption ?? ''} loading="lazy" className="w-full transition duration-[1200ms] ease-suave group-hover:scale-105" /></button>
          ))}
        </div>
        {data && list.length === 0 && <Empty title="Sem fotografias nesta categoria" />}
      </div>
      <Lightbox items={list.map((g) => ({ url: img(g.url, 2000), caption: g.caption, credit: g.credit }))} index={lb} onClose={() => setLb(null)} onIndex={setLb} />
    </>
  )
}

export function About() {
  const { data } = useContent('about')
  const { data: hotel } = useHotel()
  return (
    <>
      <PageHead title={data?.title ?? 'O hotel'} text={data?.intro} image={img('https://commons.wikimedia.org/wiki/Special:FilePath/Porto_-_Foz_do_Douro_(30567858695).jpg', 1600)} />
      <div className="container-x py-16 lg:py-24">
        <div className="space-y-16">
          {(data?.sections ?? []).map((s: { title: string; text: string }, i: number) => (
            <div key={s.title} className="grid gap-6 border-t border-ink/15 pt-8 lg:grid-cols-12"><h2 className={`display-l text-4xl lg:col-span-4 ${i % 2 ? 'lg:col-start-2' : ''}`}>{s.title}</h2><Reveal className="lg:col-span-6 lg:col-start-7"><p className="text-lg leading-8 text-ink/80">{s.text}</p></Reveal></div>
          ))}
        </div>
        <div className="mt-20 grid gap-px bg-ink/15 sm:grid-cols-3">
          {[['Classificação', `${hotel?.stars ?? 5} estrelas`], ['Localização', hotel?.city ?? 'Porto'], ['Contacto', hotel?.phone ?? '']].map(([k, v]) => <div key={k} className="bg-nevoeiro p-8"><p className="text-sm text-granito">{k}</p><p className="mt-1 font-display text-3xl">{v}</p></div>)}
        </div>
      </div>
    </>
  )
}

export function Contacts() {
  const { data: hotel } = useHotel()
  const { data: c } = useContent('contacts')
  const loc = useLocation()
  const sp = new URLSearchParams(loc.search)
  const [f, setF] = useState({ name: '', email: '', phone: '', subject: sp.get('assunto') ?? '', message: '', consent: false })
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [errs, setErrs] = useState<Record<string, string>>({})
  const toast = useToast()
  async function submit(e: FormEvent) {
    e.preventDefault()
    const er: Record<string, string> = {}
    if (f.name.trim().length < 2) er.name = 'Indique o seu nome.'
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) er.email = 'Indique um email válido.'
    if (f.subject.trim().length < 2) er.subject = 'Indique o assunto.'
    if (f.message.trim().length < 5) er.message = 'Escreva a sua mensagem.'
    if (!f.consent) er.consent = 'É necessário aceitar a política de privacidade.'
    setErrs(er)
    if (Object.keys(er).length) return
    setBusy(true)
    const { error } = await supabase.from('contact_messages').insert({ name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim() || null, subject: f.subject.trim(), message: f.message.trim(), consent: true })
    setBusy(false)
    if (error) return toast(errorMessage(error), 'erro')
    setDone(true)
  }
  return (
    <>
      <PageHead title={c?.title ?? 'Contactos'} text={c?.intro} />
      <div className="container-x grid gap-14 py-16 lg:grid-cols-12 lg:py-24">
        <div className="lg:col-span-5">
          <h2 className="text-3xl">Receção</h2>
          <dl className="mt-6 space-y-5">
            <div><dt className="text-sm text-granito">Morada</dt><dd className="mt-1">{hotel?.address}<br />{hotel?.postal_code} {hotel?.city}</dd></div>
            <div><dt className="text-sm text-granito">Telefone</dt><dd className="mt-1">{hotel?.phone}</dd></div>
            <div><dt className="text-sm text-granito">Email</dt><dd className="mt-1"><a className="link" href={`mailto:${hotel?.email}`}>{hotel?.email}</a></dd></div>
            <div><dt className="text-sm text-granito">Horário</dt><dd className="mt-1">{c?.hours}</dd></div>
          </dl>
          <Link to="/localizacao" className="btn btn-ghost mt-8">Ver mapa e como chegar</Link>
        </div>
        <div className="lg:col-span-7">
          {done ? (
            <div className="border border-ok/40 bg-ok/10 p-8"><h2 className="text-3xl">Mensagem enviada</h2><p className="mt-3">Recebemos o seu pedido e respondemos por email, normalmente no mesmo dia útil.</p></div>
          ) : (
            <form onSubmit={submit} className="grid gap-5 sm:grid-cols-2" noValidate>
              <Field label="Nome" error={errs.name}><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></Field>
              <Field label="Email" error={errs.email}><input type="email" className="field" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></Field>
              <Field label="Telefone (opcional)"><input className="field" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" /></Field>
              <Field label="Assunto" error={errs.subject}><input className="field" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></Field>
              <div className="sm:col-span-2"><Field label="Mensagem" error={errs.message}><textarea rows={6} className="field" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} maxLength={2000} /></Field></div>
              <div className="sm:col-span-2"><label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} /><span>Li e aceito a <Link className="underline" to="/privacidade">política de privacidade</Link> e autorizo o tratamento dos meus dados para responder a este pedido.</span></label>{errs.consent && <p className="field-error">{errs.consent}</p>}</div>
              <div className="sm:col-span-2"><button className="btn btn-primary" disabled={busy}>{busy ? 'A enviar…' : 'Enviar mensagem'}</button></div>
            </form>
          )}
        </div>
      </div>
    </>
  )
}

export function Location() {
  const { data: hotel } = useHotel()
  const { data: c } = useContent('contacts')
  return (
    <>
      <PageHead title="Como chegar" text="O hotel fica no Passeio Alegre, na Foz do Douro, junto ao estuário." />
      <div className="container-x py-16">
        {c?.map_embed && <iframe title="Mapa da localização do hotel" src={c.map_embed} className="h-[480px] w-full border-0" loading="lazy" />}
        <p className="note mt-3">Mapa © contribuidores do OpenStreetMap. <a className="underline" href={safeUrl(c?.map_link)} target="_blank" rel="noreferrer">Abrir mapa maior</a></p>
        <div className="mt-14 grid gap-px bg-ink/15 md:grid-cols-3">
          {[['De avião', 'O Aeroporto Francisco Sá Carneiro fica a cerca de 25 minutos de carro. Pode reservar transfer privado ao reservar o quarto.'], ['De comboio', 'A estação de Campanhã fica a 35 minutos de carro ou de táxi. A estação de São Bento fica a 20 minutos.'], ['De carro', `Siga em direção à Foz do Douro e ao Passeio Alegre. O hotel tem garagem coberta (12 € por noite). Morada: ${hotel?.address ?? ''}, ${hotel?.postal_code ?? ''} ${hotel?.city ?? ''}.`]].map(([t, x]) => <div key={t} className="bg-nevoeiro p-8"><h2 className="text-2xl">{t}</h2><p className="mt-3 text-ink/75">{x}</p></div>)}
        </div>
      </div>
    </>
  )
}

export function Faq() {
  const { data, loading, error } = useAsync(api.faqs, [], 'faqs')
  const [open, setOpen] = useState<string | null>(null)
  return (
    <>
      <PageHead title="Perguntas frequentes" text="Respostas rápidas sobre reservas, pagamentos e estadia." />
      <div className="container-x max-w-4xl py-16">
        {loading && <Spinner />}{error && <ErrorBox message={error} />}
        {(data ?? []).map((f) => (
          <div key={f.id} className="border-t border-ink/15 last:border-b">
            <h2><button className="flex w-full items-center justify-between gap-6 py-6 text-left font-display text-2xl" aria-expanded={open === f.id} onClick={() => setOpen(open === f.id ? null : f.id)}>{f.question}<span className="text-3xl text-azulejo">{open === f.id ? '−' : '+'}</span></button></h2>
            {open === f.id && <p className="pb-6 pr-10 text-lg leading-8 text-ink/80">{f.answer}</p>}
          </div>
        ))}
        <p className="mt-10">Não encontrou a resposta? <Link to="/contactos" className="link font-semibold">Fale connosco</Link>.</p>
      </div>
    </>
  )
}

export function Policy({ k }: { k: string }) {
  const { data, loading } = useContent(k)
  useEffect(() => { if (data?.title) document.title = `${data.title} | Casa Foz` }, [data])
  return (
    <>
      <PageHead title={data?.title ?? 'Informação'} text={data?.updated ? `Atualizado em ${fmtDate(data.updated)}` : undefined} />
      <div className="container-x max-w-3xl py-16">
        {loading && <Spinner />}
        {(data?.sections ?? []).map((s: { title: string; text: string }) => <section key={s.title} className="mb-10"><h2 className="text-3xl">{s.title}</h2><p className="mt-3 text-lg leading-8 text-ink/80">{s.text}</p></section>)}
      </div>
    </>
  )
}

export function NotFound() {
  useEffect(() => { document.title = 'Página não encontrada | Casa Foz' }, [])
  return <div className="container-x pb-32 pt-44 text-center"><p className="display-xl text-[clamp(6rem,20vw,16rem)] text-azulejo">404</p><h1 className="text-4xl">Página não encontrada</h1><p className="mx-auto mt-4 max-w-md text-granito">A página que procura não existe ou foi movida.</p><Link to="/" className="btn btn-ink mt-8">Voltar ao início</Link></div>
}
export { SectionTitle }
