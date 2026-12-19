import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase, configured } from './supabase'
import type { Role } from './types'

interface AuthState {
  loading: boolean
  session: Session | null
  user: User | null
  roles: Role[]
  mfaRequired: boolean // a conta de equipa tem 2FA ativo mas a sessão ainda não passou o desafio
  isStaff: boolean
  can: (...r: Role[]) => boolean
  refresh: () => Promise<void>
  signOut: () => Promise<void>
}
const Ctx = createContext<AuthState>(null as unknown as AuthState)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [roles, setRoles] = useState<Role[]>([])
  const [mfaRequired, setMfa] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (s: Session | null) => {
    setSession(s)
    if (!s) { setRoles([]); setMfa(false); setLoading(false); return }
    const { data } = await supabase.from('user_roles').select('role').eq('user_id', s.user.id)
    const r = (data ?? []).map((x) => x.role as Role)
    setRoles(r)
    if (r.length) {
      const { data: a } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
      setMfa(Boolean(a && a.nextLevel === 'aal2' && a.currentLevel !== 'aal2'))
    } else setMfa(false)
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!configured) { setLoading(false); return }
    supabase.auth.getSession().then(({ data }) => load(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      // evita chamadas ao Supabase dentro do callback (bloqueio interno do cliente)
      setTimeout(() => load(s), 0)
      if (event === 'SIGNED_IN' && s) setTimeout(() => { supabase.rpc('claim_reservations') }, 200)
    })
    return () => sub.subscription.unsubscribe()
  }, [load])

  const value = useMemo<AuthState>(() => ({
    loading, session, user: session?.user ?? null, roles, mfaRequired,
    isStaff: roles.length > 0,
    can: (...r) => roles.some((x) => r.includes(x)),
    refresh: async () => { const { data } = await supabase.auth.getSession(); await load(data.session) },
    signOut: async () => { await supabase.auth.signOut() }
  }), [loading, session, roles, mfaRequired, load])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
