import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { supabase, errorMessage } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { PageHead } from '../components/Layout'
import { ErrorBox, Field, useToast } from '../components/ui'
import { MfaChallenge } from '../components/Security'

const Shell = ({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) => (
  <>
    <PageHead title={title} text={text} />
    <div className="container-x max-w-md py-14">{children}</div>
  </>
)

export function Login() {
  const nav = useNavigate()
  const loc = useLocation()
  const from = (loc.state as { from?: string } | null)?.from
  const { user, isStaff, mfaRequired, refresh, loading } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { document.title = 'Entrar | Casa Foz Hotel & Spa' }, [])

  if (!loading && user && !mfaRequired) return <Navigate to={from ?? (isStaff ? '/admin' : '/conta')} replace />
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setErr('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setErr(errorMessage(error))
  }
  if (user && mfaRequired) return <Shell title="Verificação" text="A sua conta tem autenticação em dois passos."><MfaChallenge onDone={async () => { await refresh(); nav(from ?? '/admin') }} /></Shell>
  return (
    <Shell title="Entrar" text="Aceda à sua área de cliente para ver reservas, pagamentos e favoritos.">
      <form onSubmit={submit} className="space-y-5">
        <Field label="Email"><input type="email" className="field" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
        <Field label="Palavra-passe"><input type="password" className="field" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
        {err && <ErrorBox message={err} />}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'A entrar…' : 'Entrar'}</button>
        <p className="text-sm"><Link className="link" to="/recuperar">Esqueceu-se da palavra-passe?</Link></p>
        <p className="text-sm text-granito">Ainda não tem conta? <Link className="link font-semibold text-ink" to="/registar" state={{ from }}>Criar conta</Link></p>
      </form>
    </Shell>
  )
}

export function Register() {
  const [f, setF] = useState({ name: '', email: '', password: '', consent: false, marketing: false })
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { document.title = 'Criar conta | Casa Foz Hotel & Spa' }, [])
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('')
    if (f.name.trim().length < 2) return setErr('Indique o seu nome.')
    if (f.password.length < 8) return setErr('A palavra-passe tem de ter pelo menos 8 caracteres.')
    if (!f.consent) return setErr('É necessário aceitar a política de privacidade.')
    setBusy(true)
    const { error } = await supabase.auth.signUp({ email: f.email.trim(), password: f.password, options: { data: { full_name: f.name.trim(), marketing_consent: f.marketing }, emailRedirectTo: `${window.location.origin}/conta` } })
    setBusy(false)
    if (error) return setErr(errorMessage(error))
    setDone(true)
  }
  if (done) return <Shell title="Confirme o email"><div className="border border-ok/40 bg-ok/10 p-6"><p>Enviámos uma mensagem de confirmação para <strong>{f.email}</strong>. Abra a ligação para ativar a conta e depois <Link className="underline" to="/entrar">inicie sessão</Link>.</p><p className="note mt-3">Se não encontrar a mensagem, verifique a pasta de spam.</p></div></Shell>
  return (
    <Shell title="Criar conta" text="Guarde os seus dados, consulte reservas e peça cancelamentos num só lugar.">
      <form onSubmit={submit} className="space-y-5">
        <Field label="Nome completo"><input className="field" autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></Field>
        <Field label="Email"><input type="email" className="field" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></Field>
        <Field label="Palavra-passe" hint="Mínimo de 8 caracteres."><input type="password" className="field" autoComplete="new-password" minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></Field>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} /><span>Li e aceito a <Link className="underline" to="/privacidade" target="_blank">política de privacidade</Link> e os <Link className="underline" to="/termos" target="_blank">termos</Link>.</span></label>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1" checked={f.marketing} onChange={(e) => setF({ ...f, marketing: e.target.checked })} /><span>Quero receber novidades e ofertas (opcional).</span></label>
        {err && <ErrorBox message={err} />}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'A criar…' : 'Criar conta'}</button>
        <p className="text-sm text-granito">Já tem conta? <Link className="link font-semibold text-ink" to="/entrar">Entrar</Link></p>
      </form>
    </Shell>
  )
}

export function Recover() {
  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/repor-palavra-passe` })
    setBusy(false)
    if (error) return toast(errorMessage(error), 'erro')
    setDone(true)
  }
  return (
    <Shell title="Recuperar palavra-passe" text="Enviamos uma ligação para definir uma nova palavra-passe.">
      {done ? <div className="border border-ok/40 bg-ok/10 p-6">Se existir uma conta com este email, receberá uma mensagem com as instruções.</div> : (
        <form onSubmit={submit} className="space-y-5"><Field label="Email"><input type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field><button className="btn btn-primary w-full" disabled={busy}>{busy ? 'A enviar…' : 'Enviar ligação'}</button></form>
      )}
    </Shell>
  )
}

export function ResetPassword() {
  const { session, loading } = useAuth()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const nav = useNavigate()
  const toast = useToast()
  async function submit(e: FormEvent) {
    e.preventDefault(); setErr('')
    if (pw.length < 8) return setErr('A palavra-passe tem de ter pelo menos 8 caracteres.')
    if (pw !== pw2) return setErr('As palavras-passe não coincidem.')
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) return setErr(errorMessage(error))
    toast('Palavra-passe atualizada.'); nav('/conta')
  }
  if (!loading && !session) return <Shell title="Ligação inválida"><ErrorBox message="A ligação expirou ou já foi utilizada. Peça uma nova." /><Link to="/recuperar" className="btn btn-ink mt-6">Pedir nova ligação</Link></Shell>
  return (
    <Shell title="Nova palavra-passe">
      <form onSubmit={submit} className="space-y-5">
        <Field label="Nova palavra-passe"><input type="password" className="field" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field>
        <Field label="Repetir palavra-passe"><input type="password" className="field" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required /></Field>
        {err && <ErrorBox message={err} />}
        <button className="btn btn-primary w-full" disabled={busy}>Guardar</button>
      </form>
    </Shell>
  )
}
