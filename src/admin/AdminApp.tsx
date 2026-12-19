import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { supabase } from '../lib/supabase'
import { ROLES, fmtDateTime } from '../lib/format'
import type { Role } from '../lib/types'
import { Mark } from '../components/Layout'
import { Spinner } from '../components/ui'
import { MfaChallenge } from '../components/Security'
import { Page, RequireRole } from './ui'
import Dashboard from './Dashboard'

const Reservations = lazy(() => import('./Reservations'))
const CalendarView = lazy(() => import('./CalendarView'))
const Reception = lazy(() => import('./Reception'))
const RoomsAdmin = lazy(() => import('./RoomsAdmin'))
const Pricing = lazy(() => import('./Pricing'))
const Customers = lazy(() => import('./Customers'))
const Payments = lazy(() => import('./Payments'))
const ServicesOffers = lazy(() => import('./ServicesOffers'))
const ReviewsAdmin = lazy(() => import('./ReviewsAdmin'))
const Messages = lazy(() => import('./Messages'))
const Content = lazy(() => import('./Content'))
const Reports = lazy(() => import('./Reports'))
const Users = lazy(() => import('./Users'))
const Settings = lazy(() => import('./Settings'))
const Audit = lazy(() => import('./Audit'))

const ALL: Role[] = ['super_admin', 'admin', 'receptionist', 'finance']
const MGMT: Role[] = ['super_admin', 'admin']
const FRONT: Role[] = ['super_admin', 'admin', 'receptionist']
const FIN: Role[] = ['super_admin', 'admin', 'finance']
const NAV: { to: string; label: string; roles: Role[]; end?: boolean }[] = [
  { to: '/admin', label: 'Painel', roles: ALL, end: true }, { to: '/admin/reservas', label: 'Reservas', roles: ALL }, { to: '/admin/calendario', label: 'Calendário', roles: FRONT },
  { to: '/admin/rececao', label: 'Receção', roles: FRONT }, { to: '/admin/quartos', label: 'Quartos', roles: [...FRONT] }, { to: '/admin/precos', label: 'Preços e tarifas', roles: FIN },
  { to: '/admin/clientes', label: 'Clientes', roles: [...FRONT, 'finance'] }, { to: '/admin/pagamentos', label: 'Pagamentos', roles: ALL }, { to: '/admin/servicos', label: 'Serviços e ofertas', roles: MGMT },
  { to: '/admin/avaliacoes', label: 'Avaliações', roles: MGMT }, { to: '/admin/mensagens', label: 'Mensagens', roles: FRONT }, { to: '/admin/conteudo', label: 'Conteúdo do site', roles: MGMT },
  { to: '/admin/relatorios', label: 'Relatórios', roles: [...FIN, 'receptionist'] }, { to: '/admin/utilizadores', label: 'Utilizadores', roles: MGMT }, { to: '/admin/definicoes', label: 'Definições', roles: MGMT }, { to: '/admin/auditoria', label: 'Auditoria', roles: MGMT }
]

function Bell() {
  const [items, setItems] = useState<any[]>([])
  const [open, setOpen] = useState(false)
  const load = async () => { const { data } = await supabase.from('notifications').select('*').eq('audience', 'staff').order('created_at', { ascending: false }).limit(15); setItems(data ?? []) }
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t) }, [])
  const unread = items.filter((i) => !i.read_at).length
  async function readAll() { await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('audience', 'staff').is('read_at', null); load() }
  return (
    <div className="relative">
      <button onClick={() => { setOpen(!open); if (!open) load() }} className="relative p-2" aria-label={`Notificações${unread ? `, ${unread} por ler` : ''}`} aria-expanded={open}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6zM10 19a2 2 0 0 0 4 0" /></svg>
        {unread > 0 && <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center bg-azulejo px-1 text-[10px] font-bold text-white">{unread}</span>}
      </button>
      {open && <div className="absolute right-0 z-50 mt-2 max-h-[70vh] w-[min(92vw,380px)] overflow-y-auto border border-ink/15 bg-nevoeiro shadow-xl"><div className="flex items-center justify-between border-b border-ink/10 p-3"><strong>Notificações</strong>{unread > 0 && <button className="text-sm underline" onClick={readAll}>Marcar todas como lidas</button>}</div>
        {items.length === 0 ? <p className="p-4 text-sm text-granito">Sem notificações.</p> : <ul>{items.map((n) => <li key={n.id} className={`border-b border-ink/10 p-3 text-sm ${n.read_at ? '' : 'bg-azulejo/5'}`}><p className={n.read_at ? '' : 'font-semibold'}>{n.title}</p>{n.body && <p className="note">{n.body}</p>}<p className="note">{fmtDateTime(n.created_at)}</p></li>)}</ul>}</div>}
    </div>
  )
}

export default function AdminApp() {
  const { loading, user, roles, mfaRequired, can, signOut, refresh } = useAuth()
  const nav = useNavigate()
  const [menu, setMenu] = useState(false)
  if (loading) return <div className="p-10"><Spinner /></div>
  if (!user) return <Navigate to="/entrar" state={{ from: '/admin' }} replace />
  if (roles.length === 0) return <div className="mx-auto max-w-lg p-10 pt-32"><h1 className="text-4xl">Acesso reservado</h1><p className="mt-4">A sua conta não tem permissões de administração. Se é colaborador, peça a atribuição de um perfil a um superadministrador.</p><Link to="/" className="btn btn-ink mt-6">Voltar ao site</Link></div>
  if (mfaRequired) return <div className="mx-auto max-w-md p-10 pt-32"><h1 className="mb-6 text-4xl">Verificação em dois passos</h1><MfaChallenge onDone={async () => { await refresh() }} /></div>
  const items = NAV.filter((n) => can(...n.roles))
  return (
    <div className="min-h-screen bg-nevoeiro lg:grid lg:grid-cols-[250px_1fr]">
      <aside className={`${menu ? 'fixed inset-0 z-50 block' : 'hidden'} overflow-y-auto bg-ink text-nevoeiro lg:sticky lg:top-0 lg:block lg:h-screen`}>
        <div className="flex items-center justify-between p-5"><Link to="/admin" className="flex items-center gap-3"><Mark className="h-7 w-7" /><span className="font-display text-2xl">Casa Foz</span></Link><button className="text-2xl lg:hidden" onClick={() => setMenu(false)} aria-label="Fechar menu">×</button></div>
        <nav className="px-3 pb-6" aria-label="Administração">{items.map((n) => <NavLink key={n.to} to={n.to} end={n.end} onClick={() => setMenu(false)} className={({ isActive }) => `block px-3 py-2.5 text-[15px] transition ${isActive ? 'bg-nevoeiro/10 font-semibold' : 'text-nevoeiro/70 hover:bg-nevoeiro/10 hover:text-nevoeiro'}`}>{n.label}</NavLink>)}</nav>
        <div className="border-t border-nevoeiro/15 p-5 text-sm"><p className="truncate">{user.email}</p><p className="text-nevoeiro/60">{roles.map((r) => ROLES[r]).join(', ')}</p><div className="mt-3 flex gap-4"><Link className="underline" to="/">Ver site</Link><button className="underline" onClick={async () => { await signOut(); nav('/') }}>Sair</button></div></div>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-ink/10 bg-nevoeiro/95 px-4 py-2 backdrop-blur lg:justify-end"><button className="p-2 lg:hidden" onClick={() => setMenu(true)} aria-label="Abrir menu"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 7h18M3 12h18M3 17h18" /></svg></button><Bell /></header>
        <Suspense fallback={<div className="p-10"><Spinner /></div>}>
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="reservas" element={<Reservations />} />
            <Route path="calendario" element={<RequireRole roles={FRONT}><CalendarView /></RequireRole>} />
            <Route path="rececao" element={<RequireRole roles={FRONT}><Reception /></RequireRole>} />
            <Route path="quartos" element={<RequireRole roles={FRONT}><RoomsAdmin /></RequireRole>} />
            <Route path="precos" element={<RequireRole roles={FIN}><Pricing /></RequireRole>} />
            <Route path="clientes" element={<RequireRole roles={[...FRONT, 'finance']}><Customers /></RequireRole>} />
            <Route path="pagamentos" element={<Payments />} />
            <Route path="servicos" element={<RequireRole roles={MGMT}><ServicesOffers /></RequireRole>} />
            <Route path="avaliacoes" element={<RequireRole roles={MGMT}><ReviewsAdmin /></RequireRole>} />
            <Route path="mensagens" element={<RequireRole roles={FRONT}><Messages /></RequireRole>} />
            <Route path="conteudo" element={<RequireRole roles={MGMT}><Content /></RequireRole>} />
            <Route path="relatorios" element={<RequireRole roles={[...FIN, 'receptionist']}><Reports /></RequireRole>} />
            <Route path="utilizadores" element={<RequireRole roles={MGMT}><Users /></RequireRole>} />
            <Route path="definicoes" element={<RequireRole roles={MGMT}><Settings /></RequireRole>} />
            <Route path="auditoria" element={<RequireRole roles={MGMT}><Audit /></RequireRole>} />
            <Route path="*" element={<Page title="Página não encontrada"><Link to="/admin" className="btn btn-ink">Voltar ao painel</Link></Page>} />
          </Routes>
        </Suspense>
      </div>
    </div>
  )
}
