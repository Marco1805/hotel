import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { api, useAsync, useCategories, useContent, useHotel } from '../lib/data'
import { eur, img } from '../lib/format'
import { SearchBar } from '../components/SearchBar'
import { Reveal, SectionTitle, Stars, Lightbox } from '../components/ui'
import { useEffect } from 'react'
gsap.registerPlugin(ScrollTrigger)

function Hero({ eyebrow, title, subtitle }: { eyebrow: string; title: string; subtitle: string }) {
  const root = useRef<HTMLElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const photo = useRef<HTMLImageElement>(null)
  const word = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)

  useLayoutEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const ctx = gsap.context(() => {
      if (reduce) { gsap.set(frame.current, { clipPath: 'inset(0 0 0 0 round 0)' }); return }
      const mm = gsap.matchMedia()
      mm.add({ wide: '(min-width: 768px)', narrow: '(max-width: 767px)' }, (c) => {
        const start = c.conditions?.wide ? 'inset(15vh 33vw 20vh 33vw round 50vw 50vw 0 0)' : 'inset(17vh 12vw 25vh 12vw round 50vw 50vw 0 0)'
        gsap.set(frame.current, { clipPath: start })
        gsap.set(photo.current, { scale: 1.35 })
        // Entrada: um único momento orquestrado
        gsap.timeline({ defaults: { ease: 'power3.out' } })
          .from(frame.current, { yPercent: 8, opacity: 0, duration: 1.4 })
          .from(word.current, { opacity: 0, scale: 0.94, duration: 1.6 }, 0.1)
          .from(bar.current, { y: 40, opacity: 0, duration: 1 }, 0.8)
        // Scroll: o arco abre até ocupar o ecrã inteiro
        gsap.timeline({ scrollTrigger: { trigger: root.current, start: 'top top', end: 'bottom bottom', scrub: 0.6 } })
          .to(frame.current, { clipPath: 'inset(0vh 0vw 0vh 0vw round 0vw 0vw 0 0)', ease: 'none', duration: 1 }, 0)
          .to(photo.current, { scale: 1, ease: 'none', duration: 1 }, 0)
          .to(word.current, { scale: 1.5, opacity: 0, ease: 'none', duration: 0.7 }, 0)
          .fromTo(copy.current, { opacity: 0, y: 40 }, { opacity: 1, y: 0, ease: 'none', duration: 0.35 }, 0.65)
          .to(bar.current, { y: 0, ease: 'none', duration: 1 }, 0)
      })
      return () => mm.revert()
    }, root)
    setReady(true)
    return () => ctx.revert()
  }, [])

  return (
    <section ref={root} className="relative h-[230vh] bg-ink" aria-label="Apresentação">
      <div className="sticky top-0 h-screen overflow-hidden">
        <div ref={word} className="absolute inset-0 flex items-start justify-center pt-[16vh]" aria-hidden="true">
          <span className="display-xl select-none whitespace-nowrap text-[27vw] text-nevoeiro/[.09]">Casa Foz</span>
        </div>
        <div ref={frame} className="absolute inset-0 overflow-hidden" style={{ clipPath: ready ? undefined : 'inset(15vh 33vw 20vh 33vw round 50vw 50vw 0 0)' }}>
          <img ref={photo} src={img('https://commons.wikimedia.org/wiki/Special:FilePath/Porto_-_Foz_do_Douro_(30567858695).jpg', 2200)} alt="A Foz do Douro, no Porto, ao final do dia" className="h-full w-full object-cover" fetchPriority="high" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-ink/30" />
        </div>
        <div ref={copy} className="pointer-events-none absolute inset-x-0 bottom-[19vh] z-10 text-nevoeiro opacity-0">
          <div className="container-x">
            <p className="mb-3 text-sm font-semibold text-nevoeiro/80">{eyebrow}</p>
            <h1 className="display-xl max-w-4xl text-[clamp(3.2rem,9vw,8.5rem)]">{title}</h1>
            <p className="mt-5 max-w-xl text-lg text-nevoeiro/85">{subtitle}</p>
          </div>
        </div>
        <div ref={bar} className="absolute inset-x-0 bottom-5 z-20"><div className="container-x"><SearchBar /></div></div>
      </div>
    </section>
  )
}

export default function Home() {
  const { data: home } = useContent('home')
  const { data: hotel } = useHotel()
  const { data: cats } = useCategories()
  const { data: services } = useAsync(api.services, [], 'services')
  const { data: offers } = useAsync(api.offers, [], 'offers')
  const { data: gallery } = useAsync(api.gallery, [], 'gallery')
  const { data: reviews } = useAsync(api.reviews, [], 'reviews')
  const { data: contacts } = useContent('contacts')
  const [lb, setLb] = useState<number | null>(null)
  useEffect(() => { document.title = 'Casa Foz Hotel & Spa | Foz do Douro, Porto' }, [])

  const featured = (cats ?? []).filter((c) => ['superior', 'deluxe', 'suite'].includes(c.slug))
  const avg = reviews && reviews.length ? reviews.reduce((a, r) => a + r.rating, 0) / reviews.length : 0

  return (
    <>
      <Hero eyebrow={home?.eyebrow ?? 'Foz do Douro, Porto'} title={home?.title ?? 'Casa Foz'} subtitle={home?.subtitle ?? hotel?.tagline ?? ''} />

      <section className="container-x grid gap-12 py-24 lg:grid-cols-12 lg:py-36">
        <div className="lg:col-span-7">
          <Reveal><h2 className="display-l text-4xl sm:text-6xl">{home?.about_title}</h2></Reveal>
          <Reveal delay={120}><p className="mt-8 max-w-xl text-lg leading-8 text-ink/75">{home?.about_text}</p></Reveal>
          <Reveal delay={200}><Link to="/sobre" className="link mt-8 inline-block font-semibold">Conhecer o hotel</Link></Reveal>
        </div>
        <dl className="grid grid-cols-3 gap-6 self-end lg:col-span-5">
          {(home?.stats ?? []).map((s: { value: string; label: string }) => (
            <div key={s.label} className="border-t border-ink/25 pt-4"><dt className="font-display text-4xl sm:text-5xl">{s.value}</dt><dd className="mt-1 text-sm text-granito">{s.label}</dd></div>
          ))}
        </dl>
      </section>

      <section className="bg-pedra/55 py-24 lg:py-32" aria-labelledby="quartos-h">
        <div className="container-x">
          <div className="mb-14 flex flex-wrap items-end justify-between gap-6"><div id="quartos-h"><SectionTitle title="Quartos e suites" text="Cinco categorias, do quarto Standard à Suite Premium com terraço privado." /></div><Link to="/quartos" className="btn btn-ghost">Ver todos os quartos</Link></div>
          <div className="space-y-20 lg:space-y-28">
            {featured.map((c, i) => (
              <article key={c.id} className={`grid items-center gap-8 lg:grid-cols-12 ${i % 2 ? 'lg:[&>*:first-child]:order-2' : ''}`}>
                <Reveal kind="img" className="lg:col-span-7"><Link to={`/quartos/${c.slug}`} className="block overflow-hidden"><img src={img(c.cover_url, 1400)} alt={`Quarto ${c.name}`} loading="lazy" className="aspect-[4/3] w-full object-cover transition duration-[1200ms] ease-suave hover:scale-[1.04]" /></Link></Reveal>
                <div className={`lg:col-span-4 ${i % 2 ? 'lg:col-start-1 lg:row-start-1' : 'lg:col-start-9'}`}>
                  <h3 className="display-l text-4xl sm:text-5xl">{c.name}</h3>
                  <p className="mt-4 text-ink/75">{c.summary}</p>
                  <p className="mt-4 text-sm text-granito">{c.area_m2} m² · até {c.capacity_adults + c.capacity_children} pessoas · {c.bed_type}</p>
                  <p className="mt-6 font-display text-3xl">{eur(c.base_price)}<span className="font-sans text-sm text-granito"> / noite, a partir de</span></p>
                  <div className="mt-6 flex gap-3"><Link to={`/quartos/${c.slug}`} className="btn btn-ink">Ver quarto</Link><Link to={`/reservar?cat=${c.slug}`} className="btn btn-ghost">Reservar</Link></div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-mare py-24 text-nevoeiro lg:py-32 grain" aria-labelledby="serv-h">
        <div className="container-x grid gap-14 lg:grid-cols-12">
          <div className="lg:col-span-4"><div id="serv-h"><SectionTitle light title="Serviços do hotel" text="Spa, restaurante, bar com vista para o rio e tudo o que a estadia precisa." /></div><Link to="/servicos" className="btn btn-ghost-light mt-8">Todos os serviços</Link></div>
          <ul className="grid gap-x-10 sm:grid-cols-2 lg:col-span-8">
            {(services ?? []).slice(0, 8).map((s) => (
              <li key={s.id} className="border-t border-nevoeiro/20 py-6"><h3 className="font-display text-2xl">{s.title}</h3><p className="mt-2 text-sm leading-6 text-nevoeiro/70">{s.summary}</p></li>
            ))}
          </ul>
        </div>
      </section>

      {offers && offers.length > 0 && (
        <section className="container-x py-24 lg:py-32" aria-labelledby="of-h">
          <div className="mb-12 flex flex-wrap items-end justify-between gap-6"><div id="of-h"><SectionTitle title="Ofertas e pacotes" text="Condições especiais para reservas diretas no site." /></div><Link to="/ofertas" className="link font-semibold">Ver todas as ofertas</Link></div>
          <div className="grid gap-px bg-ink/15 lg:grid-cols-3">
            {offers.map((o) => (
              <Link key={o.id} to="/ofertas" className="group relative block bg-nevoeiro">
                <div className="relative overflow-hidden"><img src={img(o.image_url, 900)} alt="" loading="lazy" className="aspect-[5/4] w-full object-cover transition duration-[1200ms] ease-suave group-hover:scale-105" />{o.badge && <span className="absolute left-4 top-4 bg-azulejo px-3 py-1.5 text-sm font-semibold text-white">{o.badge}</span>}</div>
                <div className="p-6"><h3 className="font-display text-3xl">{o.title}</h3><p className="mt-2 text-ink/70">{o.summary}</p>{o.price_from && <p className="mt-4 text-sm text-granito">Desde <span className="font-display text-2xl text-ink">{eur(o.price_from)}</span></p>}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {gallery && gallery.length > 0 && (
        <section className="bg-ink py-20" aria-label="Galeria">
          <div className="container-x">
            <div className="grid auto-rows-[120px] grid-cols-6 gap-2 sm:auto-rows-[170px] md:gap-3">
              {gallery.slice(0, 6).map((g, i) => (
                <button key={g.id} onClick={() => setLb(i)} className={`group relative overflow-hidden ${['col-span-4 row-span-2', 'col-span-2 row-span-1', 'col-span-2 row-span-1', 'col-span-2 row-span-2', 'col-span-2 row-span-1', 'col-span-2 row-span-1'][i]}`} aria-label={`Ampliar: ${g.caption ?? 'fotografia'}`}>
                  <img src={img(g.url, 1000)} alt={g.caption ?? ''} loading="lazy" className="h-full w-full object-cover transition duration-[1200ms] ease-suave group-hover:scale-105" />
                </button>
              ))}
            </div>
            <div className="mt-8 text-center"><Link to="/galeria" className="btn btn-ghost-light">Ver galeria completa</Link></div>
          </div>
          <Lightbox items={gallery.slice(0, 6)} index={lb} onClose={() => setLb(null)} onIndex={setLb} />
        </section>
      )}

      {reviews && reviews.length > 0 && (
        <section className="container-x py-24 lg:py-32" aria-labelledby="av-h">
          <div className="mb-12 flex flex-wrap items-end justify-between gap-6">
            <div id="av-h"><SectionTitle title="O que dizem os hóspedes" /></div>
            <p className="flex items-center gap-3"><span className="font-display text-5xl">{avg.toFixed(1).replace('.', ',')}</span><span><Stars value={Math.round(avg)} /><span className="note block">{reviews.length} avaliações</span></span></p>
          </div>
          <div className="grid gap-px bg-ink/15 md:grid-cols-2">
            {reviews.slice(0, 4).map((r) => (
              <figure key={r.id} className="bg-nevoeiro p-8"><Stars value={r.rating} /><blockquote className="mt-4 font-display text-2xl leading-snug">“{r.comment}”</blockquote><figcaption className="mt-5 text-sm text-granito">{r.guest_name}</figcaption></figure>
            ))}
          </div>
        </section>
      )}

      <section className="bg-pedra/55" aria-labelledby="loc-h">
        <div className="grid lg:grid-cols-2">
          <div className="container-x py-20 lg:py-28 lg:pr-16"><div id="loc-h"><SectionTitle title="Na Foz do Douro" text="A dez minutos a pé da praia do Molhe e a vinte minutos de carro do centro histórico do Porto. O aeroporto fica a cerca de 25 minutos." /></div>
            <p className="mt-6 text-ink/80">{hotel?.address}<br />{hotel?.postal_code} {hotel?.city}</p><Link to="/localizacao" className="btn btn-ink mt-8">Como chegar</Link></div>
          {contacts?.map_embed && <iframe title="Mapa da localização do hotel" src={contacts.map_embed} className="h-[420px] w-full border-0 grayscale contrast-[.95] lg:h-full" loading="lazy" />}
        </div>
      </section>

      <section className="bg-azulejo py-20 text-center text-white"><div className="container-x"><h2 className="display-l mx-auto max-w-3xl text-4xl sm:text-6xl">Reserve diretamente e escolha a tarifa que lhe convém</h2><Link to="/reservar" className="btn btn-light mt-10">Verificar disponibilidade</Link></div></section>
    </>
  )
}
