import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, NavLink, useLocation, type Location } from 'react-router-dom'
import gsap from 'gsap'
import Lenis from 'lenis'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
gsap.registerPlugin(ScrollTrigger)
import { useAuth } from '../lib/auth'
import { useHotel, useContent } from '../lib/data'
import { supabase, errorMessage } from '../lib/supabase'
import { useToast } from './ui'
import { safeUrl } from '../lib/format'

export const Mark = ({ className = 'h-7 w-7' }: { className?: string }) => (
  <svg viewBox="0 0 40 40" className={className} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M6 35V19a14 14 0 0 1 28 0v16" /><path d="M13 35V20a7 7 0 0 1 14 0v15" /><path d="M3 35h34" />
  </svg>
)

const NAV = [
  { to: '/quartos', label: 'Quartos' }, { to: '/servicos', label: 'Serviços' }, { to: '/ofertas', label: 'Ofertas' },
  { to: '/galeria', label: 'Galeria' }, { to: '/sobre', label: 'O hotel' }, { to: '/contactos', label: 'Contactos' }
]

export function Header() {
  const { pathname } = useLocation()
  const { user, isStaff } = useAuth()
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  const overHero = pathname === '/' && !scrolled && !open
  useEffect(() => { const f = () => setScrolled(window.scrollY > 40); f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f) }, [])
  useEffect(() => { setOpen(false) }, [pathname])
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : '' }, [open])
  const tone = overHero ? 'text-nevoeiro' : 'text-ink'
  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ease-suave no-print ${overHero ? 'bg-transparent' : 'bg-nevoeiro/92 backdrop-blur border-b border-ink/10'} ${tone}`}>
      <div className="container-x flex h-[72px] items-center justify-between">
        <Link to="/" className="flex items-center gap-3" aria-label="Casa Foz, página inicial">
          <Mark /><span className="font-display text-[26px] leading-none tracking-tight">Casa Foz</span>
        </Link>
        <nav className="hidden items-center gap-8 lg:flex" aria-label="Principal">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => `link text-[15px] font-medium ${isActive ? 'bg-[length:100%_1px]' : ''}`}>{n.label}</NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <Link to={isStaff ? '/admin' : user ? '/conta' : '/entrar'} className="link hidden text-[15px] font-medium sm:inline">{isStaff ? 'Administração' : user ? 'A minha conta' : 'Entrar'}</Link>
          <Link to="/reservar" className={`btn btn-sm ${overHero ? 'btn-light' : 'btn-primary'}`}>Reservar</Link>
          <button className="-mr-2 p-2 lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Fechar menu' : 'Abrir menu'}>
            <svg width="26" height="26" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none">{open ? <path d="M5 5l14 14M19 5L5 19" /> : <path d="M3 8h18M3 16h18" />}</svg>
          </button>
        </div>
      </div>
      {open && (
        <div className="fixed inset-x-0 bottom-0 top-[72px] overflow-y-auto bg-ink text-nevoeiro lg:hidden">
          <nav className="container-x flex flex-col py-8" aria-label="Principal (móvel)">
            {[...NAV, { to: user ? (isStaff ? '/admin' : '/conta') : '/entrar', label: isStaff ? 'Administração' : user ? 'A minha conta' : 'Entrar' }, { to: '/consultar-reserva', label: 'Consultar reserva' }].map((n) => (
              <Link key={n.to} to={n.to} className="border-b border-nevoeiro/15 py-4 font-display text-3xl">{n.label}</Link>
            ))}
          </nav>
        </div>
      )}
    </header>
  )
}

function Newsletter() {
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const toast = useToast()
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!consent) { toast('Aceite receber a newsletter para subscrever.', 'erro'); return }
    setBusy(true)
    const { error } = await supabase.from('newsletter_subscribers').insert({ email: email.trim() })
    setBusy(false)
    if (error && !/duplicate/i.test(error.message)) { toast(errorMessage(error), 'erro'); return }
    setDone(true)
  }
  if (done) return <p className="text-nevoeiro/80">Subscrição registada. Obrigado.</p>
  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="flex">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="O seu email" aria-label="Email para newsletter" className="min-w-0 flex-1 border border-nevoeiro/30 bg-transparent px-4 py-3 text-nevoeiro placeholder:text-nevoeiro/50 focus:border-nevoeiro focus:outline-none" style={{ borderRadius: 2 }} />
        <button disabled={busy} className="btn btn-light ml-2">Subscrever</button>
      </div>
      <label className="flex items-start gap-2 text-xs text-nevoeiro/65"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5" />Aceito receber novidades e ofertas por email. Posso cancelar a qualquer momento.</label>
    </form>
  )
}

export function Footer() {
  const { data: h } = useHotel()
  const { data: f } = useContent('footer')
  return (
    <footer className="relative overflow-hidden bg-ink text-nevoeiro no-print">
      <div className="container-x grid gap-12 py-16 md:grid-cols-12">
        <div className="md:col-span-4">
          <div className="flex items-center gap-3"><Mark className="h-9 w-9" /><span className="font-display text-4xl">Casa Foz</span></div>
          <p className="mt-5 max-w-xs text-nevoeiro/70">{h?.address}<br />{h?.postal_code} {h?.city}, {h?.country}</p>
          <p className="mt-4 text-nevoeiro/70">{h?.phone}<br /><a className="link" href={`mailto:${h?.email}`}>{h?.email}</a></p>
          <div className="mt-5 flex gap-5 text-sm">
            {h?.social && Object.entries(h.social).map(([k, v]) => <a key={k} className="link capitalize" href={safeUrl(v as string)} target="_blank" rel="noopener noreferrer">{k}</a>)}
          </div>
        </div>
        <nav className="md:col-span-2" aria-label="Explorar">
          <p className="mb-4 text-sm font-semibold text-nevoeiro/50">Explorar</p>
          <ul className="space-y-2.5">{[...NAV, { to: '/faq', label: 'Perguntas frequentes' }, { to: '/localizacao', label: 'Como chegar' }].map((n) => <li key={n.to}><Link className="link" to={n.to}>{n.label}</Link></li>)}</ul>
        </nav>
        <nav className="md:col-span-3" aria-label="Informação legal">
          <p className="mb-4 text-sm font-semibold text-nevoeiro/50">Informação</p>
          <ul className="space-y-2.5">
            {[['/consultar-reserva', 'Consultar reserva'], ['/politica-reservas', 'Reservas e cancelamento'], ['/privacidade', 'Política de privacidade'], ['/cookies', 'Política de cookies'], ['/termos', 'Termos e condições']].map(([to, l]) => <li key={to}><Link className="link" to={to}>{l}</Link></li>)}
            <li><a className="link" href="https://www.livroreclamacoes.pt" target="_blank" rel="noreferrer">Livro de reclamações</a></li>
          </ul>
        </nav>
        <div className="md:col-span-3"><p className="mb-4 text-sm font-semibold text-nevoeiro/50">Newsletter</p><Newsletter /></div>
      </div>
      <div className="border-t border-nevoeiro/15"><div className="container-x flex flex-col gap-2 py-6 text-xs text-nevoeiro/55 sm:flex-row sm:justify-between"><span>© {new Date().getFullYear()} Casa Foz Hotel & Spa</span><span className="max-w-2xl">{f?.text}</span></div></div>
    </footer>
  )
}

export function CookieNotice() {
  const [show, setShow] = useState(() => { try { return !localStorage.getItem('cf-cookies') } catch { return false } })
  if (!show) return null
  return (
    <div className="fixed inset-x-3 bottom-3 z-[80] mx-auto max-w-3xl bg-ink p-5 text-sm text-nevoeiro shadow-2xl sm:flex sm:items-center sm:gap-6 no-print" role="region" aria-label="Aviso de cookies">
      <p className="flex-1">Este site utiliza apenas armazenamento estritamente necessário (sessão e preferências). Não usamos cookies de publicidade. <Link className="underline" to="/cookies">Saber mais</Link></p>
      <button className="btn btn-light btn-sm mt-3 sm:mt-0" onClick={() => { try { localStorage.setItem('cf-cookies', '1') } catch { /* ignora */ } setShow(false) }}>Compreendi</button>
    </div>
  )
}

/* Transição de páginas (cortina) + scroll suave */
export function PublicShell({ routes }: { routes: (loc: Location) => ReactNode }) {
  const location = useLocation()
  const curtain = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(location)
  const first = useRef(true)
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  useEffect(() => {
    if (reduce) return
    const lenis = new Lenis({ duration: 1.1, easing: (t) => 1 - Math.pow(1 - t, 3) })
    lenis.on('scroll', ScrollTrigger.update)
    let raf = 0
    const loop = (t: number) => { lenis.raf(t); raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    ;(window as unknown as { __lenis?: Lenis }).__lenis = lenis
    return () => { cancelAnimationFrame(raf); lenis.destroy() }
  }, [reduce])

  useLayoutEffect(() => {
    if (first.current) { first.current = false; return }
    if (location.pathname === shown.pathname) { setShown(location); return }
    const lenis = (window as unknown as { __lenis?: Lenis }).__lenis
    if (reduce || !curtain.current) { setShown(location); window.scrollTo(0, 0); return }
    const tl = gsap.timeline()
    tl.set(curtain.current, { yPercent: 100, display: 'block' })
      .to(curtain.current, { yPercent: 0, duration: 0.5, ease: 'power3.inOut' })
      .add(() => { setShown(location); lenis?.scrollTo(0, { immediate: true }); window.scrollTo(0, 0) })
      .to(curtain.current, { yPercent: -100, duration: 0.6, ease: 'power3.inOut', delay: 0.08 })
      .set(curtain.current, { display: 'none' })
    return () => { tl.kill() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location])

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <div ref={curtain} className="fixed inset-0 z-[70] hidden bg-azulejo" style={{ display: 'none' }} aria-hidden="true">
        <div className="flex h-full items-center justify-center text-nevoeiro"><Mark className="h-16 w-16" /></div>
      </div>
      <main id="conteudo" className="flex-1">{routes(shown)}</main>
      <Footer />
      <CookieNotice />
    </div>
  )
}
export function PageHead({ title, text, image, children }: { title: string; text?: string; image?: string; children?: ReactNode }) {
  useEffect(() => { document.title = `${title} | Casa Foz Hotel & Spa` }, [title])
  return (
    <section className="relative isolate overflow-hidden bg-mare pt-[72px] text-nevoeiro grain">
      {image && <img src={image} alt="" className="absolute inset-0 -z-10 h-full w-full object-cover opacity-35" />}
      <div className="container-x pb-16 pt-20 sm:pb-24 sm:pt-28">
        <h1 className="display-xl max-w-4xl text-[clamp(3rem,8vw,7rem)]">{title}</h1>
        {text && <p className="mt-6 max-w-xl text-lg leading-relaxed text-nevoeiro/75">{text}</p>}
        {children}
      </div>
    </section>
  )
}
