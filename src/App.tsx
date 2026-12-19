import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { useLocation } from 'react-router-dom'
import { PublicShell } from './components/Layout'
import { Spinner } from './components/ui'
import { configured } from './lib/supabase'
import Home from './pages/Home'
import { RoomDetail, Rooms } from './pages/Rooms'
import { About, Contacts, Faq, Gallery, Location, NotFound, Offers, Policy, Services } from './pages/Info'
import { Booking, BookingConfirmed, LookupReservation } from './pages/Booking'
import { Login, Recover, Register, ResetPassword } from './pages/Auth'
import Account from './pages/Account'

const Admin = lazy(() => import('./admin/AdminApp'))

function Missing() {
  return (
    <div className="mx-auto max-w-xl p-10 pt-32">
      <h1 className="text-4xl">Configuração em falta</h1>
      <p className="mt-4">Crie o ficheiro <code>.env</code> a partir de <code>.env.example</code> com <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> e reinicie o servidor.</p>
    </div>
  )
}

export default function App() {
  const { pathname } = useLocation()
  if (!configured) return <Missing />
  if (pathname === '/admin' || pathname.startsWith('/admin/')) return <Suspense fallback={<div className="p-10"><Spinner /></div>}><Routes><Route path="/admin/*" element={<Admin />} /></Routes></Suspense>
  return (
    <PublicShell
      routes={(loc) => (
        <Routes location={loc}>
          <Route path="/" element={<Home />} />
          <Route path="/quartos" element={<Rooms />} />
          <Route path="/quartos/:slug" element={<RoomDetail />} />
          <Route path="/servicos" element={<Services />} />
          <Route path="/ofertas" element={<Offers />} />
          <Route path="/galeria" element={<Gallery />} />
          <Route path="/sobre" element={<About />} />
          <Route path="/contactos" element={<Contacts />} />
          <Route path="/localizacao" element={<Location />} />
          <Route path="/faq" element={<Faq />} />
          <Route path="/privacidade" element={<Policy k="policy_privacy" />} />
          <Route path="/cookies" element={<Policy k="policy_cookies" />} />
          <Route path="/termos" element={<Policy k="policy_terms" />} />
          <Route path="/politica-reservas" element={<Policy k="policy_booking" />} />
          <Route path="/reservar" element={<Booking />} />
          <Route path="/reserva/confirmada" element={<BookingConfirmed />} />
          <Route path="/consultar-reserva" element={<LookupReservation />} />
          <Route path="/entrar" element={<Login />} />
          <Route path="/registar" element={<Register />} />
          <Route path="/recuperar" element={<Recover />} />
          <Route path="/repor-palavra-passe" element={<ResetPassword />} />
          <Route path="/conta" element={<Account />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      )}
    />
  )
}
