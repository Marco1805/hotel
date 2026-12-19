import { useEffect, useState } from 'react'
import { supabase, errorMessage } from '../lib/supabase'
import { Field, useToast } from './ui'
import { useAuth } from '../lib/auth'

export function MfaChallenge({ onDone }: { onDone: () => void }) {
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  async function verify(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr('')
    try {
      const { data: f, error: e1 } = await supabase.auth.mfa.listFactors()
      if (e1) throw e1
      const factor = f.totp.find((x) => x.status === 'verified')
      if (!factor) throw new Error('Não existe autenticação em dois passos configurada.')
      const { data: ch, error: e2 } = await supabase.auth.mfa.challenge({ factorId: factor.id })
      if (e2) throw e2
      const { error: e3 } = await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: ch.id, code: code.trim() })
      if (e3) throw e3
      onDone()
    } catch (x) { setErr(/invalid/i.test(String((x as Error).message)) ? 'Código inválido. Verifique a aplicação e tente novamente.' : errorMessage(x)) } finally { setBusy(false) }
  }
  return (
    <form onSubmit={verify} className="space-y-5">
      <p className="text-ink/80">Introduza o código de 6 dígitos da sua aplicação de autenticação.</p>
      <Field label="Código" error={err}><input className="field text-center font-mono text-2xl tracking-[.4em]" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus /></Field>
      <button className="btn btn-primary w-full" disabled={busy || code.length !== 6}>{busy ? 'A verificar…' : 'Verificar'}</button>
    </form>
  )
}

export function MfaSetup() {
  const toast = useToast()
  const { refresh } = useAuth()
  const [factors, setFactors] = useState<{ id: string; status: string }[]>([])
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const load = async () => { const { data } = await supabase.auth.mfa.listFactors(); setFactors((data?.totp ?? []).map((x) => ({ id: x.id, status: x.status }))) }
  useEffect(() => { load() }, [])
  const verified = factors.find((f) => f.status === 'verified')
  async function start() {
    setBusy(true)
    try {
      // remove tentativas antigas por concluir
      for (const f of factors.filter((x) => x.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: f.id })
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Aplicação de autenticação ' + new Date().toISOString().slice(0, 10) })
      if (error) throw error
      setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
    } catch (e) { toast(errorMessage(e), 'erro') } finally { setBusy(false) }
  }
  async function confirm(e: React.FormEvent) {
    e.preventDefault(); if (!enroll) return; setBusy(true)
    try {
      const { data: ch, error: e1 } = await supabase.auth.mfa.challenge({ factorId: enroll.id }); if (e1) throw e1
      const { error: e2 } = await supabase.auth.mfa.verify({ factorId: enroll.id, challengeId: ch.id, code }); if (e2) throw e2
      toast('Autenticação em dois passos ativada.'); setEnroll(null); setCode(''); await load(); await refresh()
    } catch (x) { toast(errorMessage(x), 'erro') } finally { setBusy(false) }
  }
  async function remove() {
    if (!verified) return
    setBusy(true)
    const { error } = await supabase.auth.mfa.unenroll({ factorId: verified.id })
    setBusy(false)
    if (error) return toast(errorMessage(error), 'erro')
    toast('Autenticação em dois passos desativada.'); load(); refresh()
  }
  return (
    <div className="border border-ink/15 bg-white/50 p-6">
      <h3 className="text-2xl">Autenticação em dois passos</h3>
      <p className="note mt-1">Protege a conta com um código gerado numa aplicação (Google Authenticator, Microsoft Authenticator, Authy). Recomendado para contas da equipa.</p>
      {verified && !enroll && <div className="mt-4 flex items-center gap-4"><span className="chip bg-ok/15 text-ok">Ativa</span><button className="btn btn-ghost btn-sm" onClick={remove} disabled={busy}>Desativar</button></div>}
      {!verified && !enroll && <button className="btn btn-ink btn-sm mt-4" onClick={start} disabled={busy}>Ativar</button>}
      {enroll && (
        <form onSubmit={confirm} className="mt-5 grid gap-6 sm:grid-cols-[200px_1fr]">
          <img src={enroll.qr} alt="Código QR para configurar a aplicação de autenticação" className="h-[200px] w-[200px] bg-white p-2" />
          <div className="space-y-4"><p className="text-sm">1. Leia o código QR com a aplicação.<br />2. Introduza o código de 6 dígitos para confirmar.</p><p className="note break-all">Chave manual: <span className="font-mono">{enroll.secret}</span></p>
            <input className="field max-w-[200px] text-center font-mono text-xl tracking-[.3em]" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Código de 6 dígitos" />
            <div className="flex gap-3"><button className="btn btn-primary btn-sm" disabled={busy || code.length !== 6}>Confirmar</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEnroll(null)}>Cancelar</button></div></div>
        </form>
      )}
    </div>
  )
}
