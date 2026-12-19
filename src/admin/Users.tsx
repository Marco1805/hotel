import { useState, type FormEvent } from 'react'
import { supabase, errorMessage } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { useAuth } from '../lib/auth'
import { fmtDate, ROLES } from '../lib/format'
import { Confirm, ErrorBox, Field, Spinner, useToast } from '../components/ui'
import { Page } from './ui'

export default function Users() {
  const { can, user } = useAuth()
  const isSuper = can('super_admin')
  const toast = useToast()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('receptionist')
  const [del, setDel] = useState<any>(null)
  const { data, loading, error, reload } = useAsync(async () => {
    const { data: ur, error } = await supabase.from('user_roles').select('*').order('created_at')
    if (error) throw error
    const ids = [...new Set((ur ?? []).map((r) => r.user_id))]
    const { data: pr } = await supabase.from('profiles').select('id,email,full_name').in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000'])
    const m = Object.fromEntries((pr ?? []).map((p) => [p.id, p]))
    return (ur ?? []).map((r) => ({ ...r, profile: m[r.user_id] }))
  }, [])
  async function add(e: FormEvent) {
    e.preventDefault()
    const { data: p } = await supabase.from('profiles').select('id').ilike('email', email.trim()).maybeSingle()
    if (!p) return toast('Não existe nenhuma conta com esse email. A pessoa tem de se registar primeiro no site.', 'erro')
    const { error } = await supabase.from('user_roles').insert({ user_id: p.id, role, granted_by: user?.id })
    if (error) return toast(errorMessage(error), 'erro')
    toast('Perfil atribuído.'); setEmail(''); reload()
  }
  return (
    <Page title="Utilizadores e permissões" sub="Superadministrador: tudo. Administrador: gestão do hotel e conteúdos. Rececionista: reservas, receção e clientes. Gestor financeiro: pagamentos, preços e relatórios.">
      {loading && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      {data && <div className="card overflow-x-auto"><table className="adm-table"><thead><tr><th>Utilizador</th><th>Perfil</th><th>Desde</th>{isSuper && <th />}</tr></thead><tbody>{data.map((r) => <tr key={r.user_id + r.role}><td>{r.profile?.full_name || '—'}<span className="note block">{r.profile?.email}</span></td><td>{ROLES[r.role]}</td><td>{fmtDate(r.created_at)}</td>{isSuper && <td className="text-right"><button className="btn btn-ghost btn-sm text-erro" onClick={() => setDel(r)}>Remover</button></td>}</tr>)}</tbody></table></div>}
      {isSuper ? (
        <form onSubmit={add} className="card mt-8 grid max-w-3xl gap-4 p-5 sm:grid-cols-[2fr_1fr_auto] sm:items-end"><Field label="Email da conta"><input type="email" className="field" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field><Field label="Perfil"><select className="field" value={role} onChange={(e) => setRole(e.target.value)}>{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field><button className="btn btn-primary btn-sm">Atribuir</button></form>
      ) : <p className="note mt-6">Apenas o superadministrador pode atribuir ou remover perfis.</p>}
      <p className="note mt-4">Quem tem verificação em dois passos ativa passa a ser obrigado a usá-la para entrar no painel. Recomenda-se para todas as contas de equipa.</p>
      <Confirm open={!!del} danger title="Remover perfil" text={`Remover o perfil "${del ? ROLES[del.role] : ''}" a ${del?.profile?.email ?? 'este utilizador'}?`} confirmLabel="Remover" onClose={() => setDel(null)} onConfirm={async () => { const { error } = await supabase.from('user_roles').delete().eq('user_id', del.user_id).eq('role', del.role); if (error) toast(errorMessage(error), 'erro'); else toast('Perfil removido.'); setDel(null); reload() }} />
    </Page>
  )
}
