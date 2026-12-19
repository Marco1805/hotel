import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, rpc, useAsync, useCategories } from '../lib/data'
import { eur, img, nightsBetween } from '../lib/format'
import { supabase, errorMessage } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import type { Availability, RoomCategory } from '../lib/types'
import { PageHead } from '../components/Layout'
import { SearchBar, useStayParams } from '../components/SearchBar'
import { Empty, ErrorBox, Lightbox, Modal, Reveal, Spinner, useToast } from '../components/ui'

function useFavorites() {
  const { user } = useAuth()
  const toast = useToast()
  const nav = useNavigate()
  const { data, reload } = useAsync(async () => {
    if (!user) return [] as string[]
    const { data } = await supabase.from('favorites').select('category_id')
    return (data ?? []).map((x) => x.category_id as string)
  }, [user?.id])
  const toggle = async (id: string) => {
    if (!user) { nav('/entrar', { state: { from: '/quartos' } }); return }
    const has = (data ?? []).includes(id)
    const { error } = has ? await supabase.from('favorites').delete().eq('category_id', id).eq('user_id', user.id) : await supabase.from('favorites').insert({ category_id: id, user_id: user.id })
    if (error) toast(errorMessage(error), 'erro'); else { toast(has ? 'Removido dos favoritos.' : 'Guardado nos favoritos.'); reload() }
  }
  return { favs: data ?? [], toggle }
}

const Heart = ({ on }: { on: boolean }) => <svg width="20" height="20" viewBox="0 0 24 24" fill={on ? '#1C4CAE' : 'none'} stroke="#1C4CAE" strokeWidth="1.7"><path d="M12 21s-7.5-4.6-9.3-9.2C1.5 8.4 3.4 5 6.8 5c2 0 3.5 1.1 5.2 3 1.7-1.9 3.2-3 5.2-3 3.4 0 5.3 3.4 4.1 6.8C19.500 16.400 12 21 12 21z" /></svg>

export function useAvailability() {
  const p = useStayParams()
  const valid = Boolean(p.ci && p.co && p.co > p.ci)
  const { data, loading, error } = useAsync(async () => {
    if (!valid) return null
    const rows = await rpc<Availability[]>('search_availability', { p_check_in: p.ci, p_check_out: p.co, p_adults: p.adults, p_children: p.children, p_rooms: p.rooms })
    return Object.fromEntries(rows.map((r) => [r.category_id, r]))
  }, [p.ci, p.co, p.adults, p.children, p.rooms])
  return { params: p, valid, byCat: data as Record<string, Availability> | null, loading, error }
}

export function Rooms() {
  const { data: cats, loading, error } = useCategories()
  const { data: images } = useAsync(api.roomImages, [], 'roomImages')
  const { data: amenities } = useAsync(api.amenities, [], 'amenities')
  const { data: links } = useAsync(api.roomAmenities, [], 'roomAmenities')
  const av = useAvailability()
  const { favs, toggle } = useFavorites()
  const [sort, setSort] = useState('tier')
  const [cmp, setCmp] = useState<string[]>([])
  const [showCmp, setShowCmp] = useState(false)

  const list = useMemo(() => {
    const l = [...(cats ?? [])]
    if (sort === 'asc') l.sort((a, b) => a.base_price - b.base_price)
    if (sort === 'desc') l.sort((a, b) => b.base_price - a.base_price)
    if (sort === 'cap') l.sort((a, b) => b.capacity_adults + b.capacity_children - (a.capacity_adults + a.capacity_children))
    return l
  }, [cats, sort])
  const amName = (id: string) => amenities?.find((a) => a.id === id)?.name ?? ''
  const chosen = (cats ?? []).filter((c) => cmp.includes(c.id))

  return (
    <>
      <PageHead title="Quartos e suites" text="Cinco categorias, todas com Wi-Fi, ar condicionado e roupa de cama em algodão. Escolha as datas para ver preços e disponibilidade reais." image={img('https://commons.wikimedia.org/wiki/Special:FilePath/Bed_at_hotel_room_at_Hotel_Palace_Tallinn.jpg', 1600)} />
      <div className="container-x py-10">
        <SearchBar variant="inline" to="/quartos" />
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <p className="note">{av.valid ? `${nightsBetween(av.params.ci, av.params.co)} noites · ${av.params.adults} adultos${av.params.children ? `, ${av.params.children} crianças` : ''} · ${av.params.rooms} ${av.params.rooms > 1 ? 'quartos' : 'quarto'}` : 'Indique as datas para ver o preço total e a disponibilidade.'}</p>
          <label className="flex items-center gap-2 text-sm">Ordenar<select className="field !w-auto !py-2" value={sort} onChange={(e) => setSort(e.target.value)}><option value="tier">Categoria</option><option value="asc">Preço: do mais baixo</option><option value="desc">Preço: do mais alto</option><option value="cap">Capacidade</option></select></label>
        </div>
        {loading && <Spinner />}
        {error && <ErrorBox message={error} />}
        {av.error && <ErrorBox message={av.error} />}
      </div>
      <div className="container-x space-y-px pb-24">
        {list.map((c) => {
          const imgs = (images ?? []).filter((i) => i.category_id === c.id)
          const a = av.byCat?.[c.id]
          const am = (links ?? []).filter((l) => l.category_id === c.id).map((l) => amName(l.amenity_id)).filter(Boolean)
          const q = new URLSearchParams({ cat: c.slug, ...(av.valid ? { ci: av.params.ci, co: av.params.co, a: String(av.params.adults), c: String(av.params.children), r: String(av.params.rooms) } : {}) }).toString()
          return (
            <article key={c.id} className="grid gap-0 border-t border-ink/15 py-10 lg:grid-cols-12 lg:gap-12">
              <Reveal kind="img" className="lg:col-span-6">
                <Link to={`/quartos/${c.slug}`} className="relative block overflow-hidden"><img src={img(imgs[0]?.url ?? c.cover_url, 1200)} alt={imgs[0]?.alt || `Quarto ${c.name}`} loading="lazy" className="aspect-[4/3] w-full object-cover transition duration-[1200ms] ease-suave hover:scale-[1.04]" /></Link>
              </Reveal>
              <div className="mt-6 flex flex-col lg:col-span-6 lg:mt-0">
                <div className="flex items-start justify-between gap-4"><h2 className="display-l text-4xl sm:text-5xl">{c.name}</h2>
                  <button onClick={() => toggle(c.id)} className="p-2" aria-label={favs.includes(c.id) ? `Remover ${c.name} dos favoritos` : `Guardar ${c.name} nos favoritos`} aria-pressed={favs.includes(c.id)}><Heart on={favs.includes(c.id)} /></button></div>
                <p className="mt-3 text-lg text-ink/75">{c.summary}</p>
                <dl className="mt-6 grid grid-cols-2 gap-x-8 gap-y-3 text-sm sm:grid-cols-3">
                  <div><dt className="text-granito">Área</dt><dd className="font-semibold">{c.area_m2} m²</dd></div>
                  <div><dt className="text-granito">Capacidade</dt><dd className="font-semibold">{c.capacity_adults} adultos{c.capacity_children ? ` + ${c.capacity_children} crianças` : ''}</dd></div>
                  <div><dt className="text-granito">Cama</dt><dd className="font-semibold">{c.bed_type}</dd></div>
                  <div className="col-span-2 sm:col-span-3"><dt className="text-granito">Vista</dt><dd className="font-semibold">{c.view}</dd></div>
                </dl>
                <ul className="mt-5 flex flex-wrap gap-2">{am.slice(0, 6).map((x) => <li key={x} className="chip bg-ink/10 text-ink/80">{x}</li>)}{am.length > 6 && <li className="chip bg-ink/10 text-ink/80">+{am.length - 6}</li>}</ul>
                <div className="mt-auto flex flex-wrap items-end justify-between gap-5 pt-8">
                  <div>
                    {a ? (
                      <>
                        <p className="font-display text-4xl">{eur(a.total)}<span className="font-sans text-sm text-granito"> total · {eur(a.nightly_average)} / noite</span></p>
                        <p className={`mt-1 text-sm font-semibold ${a.fits ? 'text-ok' : 'text-erro'}`}>{a.fits ? (a.available <= 2 ? `Restam ${a.available} quartos` : 'Disponível') : a.available === 0 ? 'Indisponível nestas datas' : a.min_nights > nightsBetween(av.params.ci, av.params.co) ? `Estadia mínima de ${a.min_nights} noites` : 'Não comporta o grupo escolhido'}</p>
                      </>
                    ) : <p className="font-display text-3xl">{eur(c.base_price)}<span className="font-sans text-sm text-granito"> / noite, a partir de</span></p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={cmp.includes(c.id)} disabled={!cmp.includes(c.id) && cmp.length >= 3} onChange={(e) => setCmp(e.target.checked ? [...cmp, c.id] : cmp.filter((x) => x !== c.id))} />Comparar</label>
                    <Link to={`/quartos/${c.slug}${av.valid ? `?${q}` : ''}`} className="btn btn-ghost">Detalhes</Link>
                    <Link to={`/reservar?${q}`} className={`btn btn-primary ${a && !a.fits ? 'pointer-events-none opacity-40' : ''}`} aria-disabled={a ? !a.fits : false}>Reservar</Link>
                  </div>
                </div>
              </div>
            </article>
          )
        })}
        {!loading && list.length === 0 && <Empty title="Sem quartos disponíveis" text="Não existem categorias de quarto ativas neste momento." />}
      </div>
      {cmp.length >= 2 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/20 bg-nevoeiro p-3 no-print"><div className="container-x flex items-center justify-between gap-3"><span className="text-sm">{cmp.length} quartos selecionados</span><div className="flex gap-2"><button className="btn btn-ghost btn-sm" onClick={() => setCmp([])}>Limpar</button><button className="btn btn-primary btn-sm" onClick={() => setShowCmp(true)}>Comparar</button></div></div></div>
      )}
      <Modal open={showCmp} onClose={() => setShowCmp(false)} title="Comparação de quartos" wide>
        <div className="overflow-x-auto"><table className="adm-table min-w-[560px]"><thead><tr><th></th>{chosen.map((c) => <th key={c.id} className="!text-ink !normal-case !text-base">{c.name}</th>)}</tr></thead><tbody>
          {([['Preço por noite', (c: RoomCategory) => eur(c.base_price)], ['Área', (c: RoomCategory) => `${c.area_m2} m²`], ['Capacidade', (c: RoomCategory) => `${c.capacity_adults} adultos + ${c.capacity_children} crianças`], ['Cama', (c: RoomCategory) => c.bed_type], ['Vista', (c: RoomCategory) => c.view], ['Casa de banho', (c: RoomCategory) => c.bathroom], ['Estadia mínima', (c: RoomCategory) => `${c.min_nights} noites`]] as [string, (c: RoomCategory) => string | null][]).map(([l, f]) => <tr key={l}><td className="font-semibold">{l}</td>{chosen.map((c) => <td key={c.id}>{f(c)}</td>)}</tr>)}
        </tbody></table></div>
      </Modal>
    </>
  )
}

export function RoomDetail() {
  const { slug } = useParams()
  const { data: cats, loading } = useCategories()
  const { data: images } = useAsync(api.roomImages, [], 'roomImages')
  const { data: amenities } = useAsync(api.amenities, [], 'amenities')
  const { data: links } = useAsync(api.roomAmenities, [], 'roomAmenities')
  const av = useAvailability()
  const [lb, setLb] = useState<number | null>(null)
  const [main, setMain] = useState(0)
  const c = cats?.find((x) => x.slug === slug)
  useEffect(() => { if (c) document.title = `${c.name} | Casa Foz Hotel & Spa` }, [c])
  useEffect(() => { setMain(0) }, [slug])
  if (loading) return <div className="container-x pt-40"><Spinner /></div>
  if (!c) return <div className="container-x pb-24 pt-40"><Empty title="Quarto não encontrado" action={<Link to="/quartos" className="btn btn-ink">Ver todos os quartos</Link>} /></div>
  const imgs = (images ?? []).filter((i) => i.category_id === c.id)
  const gallery = imgs.length ? imgs.map((i) => ({ url: img(i.url, 1800), caption: i.alt, credit: i.credit })) : [{ url: img(c.cover_url, 1800), caption: c.name, credit: null }]
  const am = (links ?? []).filter((l) => l.category_id === c.id).map((l) => amenities?.find((a) => a.id === l.amenity_id)?.name).filter(Boolean) as string[]
  const a = av.byCat?.[c.id]
  const q = new URLSearchParams({ cat: c.slug, ...(av.valid ? { ci: av.params.ci, co: av.params.co, a: String(av.params.adults), c: String(av.params.children), r: String(av.params.rooms) } : {}) }).toString()
  return (
    <>
      <section className="bg-ink pt-[72px] text-nevoeiro">
        <div className="container-x grid gap-3 py-8 lg:grid-cols-12">
          <button onClick={() => setLb(main)} className="group relative overflow-hidden lg:col-span-9" aria-label="Ampliar fotografia"><img src={gallery[main].url} alt={gallery[main].caption ?? c.name} className="aspect-[16/10] w-full object-cover transition duration-[1200ms] ease-suave group-hover:scale-[1.03]" fetchPriority="high" /></button>
          <div className="grid grid-cols-4 gap-3 lg:col-span-3 lg:grid-cols-1 lg:content-start">
            {gallery.map((g, i) => <button key={i} onClick={() => setMain(i)} className={`overflow-hidden border-2 ${main === i ? 'border-nevoeiro' : 'border-transparent opacity-70 hover:opacity-100'}`} aria-label={`Fotografia ${i + 1}`}><img src={g.url} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" /></button>)}
          </div>
        </div>
      </section>
      <Lightbox items={gallery} index={lb} onClose={() => setLb(null)} onIndex={setLb} />
      <div className="container-x grid gap-14 py-16 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Link to="/quartos" className="link text-sm">← Todos os quartos</Link>
          <h1 className="display-xl mt-4 text-6xl sm:text-8xl">{c.name}</h1>
          <p className="mt-6 text-xl leading-8 text-ink/80">{c.description}</p>
          <h2 className="mt-14 text-3xl">Características</h2>
          <dl className="mt-5 grid gap-px bg-ink/15 sm:grid-cols-2">
            {([['Área', `${c.area_m2} m²`], ['Capacidade máxima', `${c.capacity_adults} adultos${c.capacity_children ? ` e ${c.capacity_children} crianças` : ''}`], ['Camas', `${c.beds_count} · ${c.bed_type}`], ['Vista', c.view], ['Casa de banho', c.bathroom], ['Estadia', `${c.min_nights} a ${c.max_nights} noites`]] as [string, string | null][]).map(([k, v]) => <div key={k} className="bg-nevoeiro p-4"><dt className="text-sm text-granito">{k}</dt><dd className="mt-1 font-semibold">{v}</dd></div>)}
          </dl>
          <h2 className="mt-14 text-3xl">Comodidades</h2>
          <ul className="mt-5 grid gap-x-8 gap-y-3 sm:grid-cols-2">{am.map((x) => <li key={x} className="flex items-center gap-3 border-b border-ink/10 pb-3"><span className="h-1.5 w-1.5 bg-azulejo" />{x}</li>)}</ul>
          {c.included_services.length > 0 && <><h2 className="mt-14 text-3xl">Incluído</h2><ul className="mt-5 space-y-2">{c.included_services.map((x) => <li key={x} className="flex gap-3"><span className="mt-2.5 h-1.5 w-1.5 shrink-0 bg-azulejo" />{x}</li>)}</ul></>}
          <h2 className="mt-14 text-3xl">Condições</h2>
          <p className="mt-4 text-ink/80">{c.conditions}</p>
          <p className="mt-3 text-ink/80"><strong>Cancelamento:</strong> {c.cancellation_policy} <Link className="link font-semibold" to="/politica-reservas">Ver política completa</Link></p>
        </div>
        <aside className="lg:col-span-5"><div className="sticky top-24 border border-ink/15 bg-white/60 p-6">
          <p className="font-display text-5xl">{eur(c.base_price)}<span className="font-sans text-sm text-granito"> / noite, a partir de</span></p>
          <div className="mt-6"><SearchBar variant="inline" to={`/quartos/${c.slug}`} /></div>
          {a && <div className="mt-6 border-t border-ink/15 pt-5"><p className="font-display text-3xl">{eur(a.total)}<span className="font-sans text-sm text-granito"> · {nightsBetween(av.params.ci, av.params.co)} noites</span></p><p className={`mt-1 text-sm font-semibold ${a.fits ? 'text-ok' : 'text-erro'}`}>{a.fits ? 'Disponível nestas datas' : a.available === 0 ? 'Indisponível nestas datas' : 'Não cumpre as condições da pesquisa'}</p></div>}
          {av.error && <p className="field-error">{av.error}</p>}
          <Link to={`/reservar?${q}`} className={`btn btn-primary mt-6 w-full ${a && !a.fits ? 'pointer-events-none opacity-40' : ''}`}>Reservar este quarto</Link>
          <p className="note mt-3">Preços com IVA incluído. Taxa turística de 2 € por adulto e noite, calculada na reserva.</p>
        </div></aside>
      </div>
    </>
  )
}
