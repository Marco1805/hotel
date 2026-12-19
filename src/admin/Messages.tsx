import { useState } from 'react'
import { supabase, errorMessage } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { downloadCsv, fmtDateTime } from '../lib/format'
import { ErrorBox, Modal, Spinner, useToast } from '../components/ui'
import { Page, Tabs } from './ui'

const ST: [string, string][] = [['new', 'Nova'], ['read', 'Lida'], ['answered', 'Respondida'], ['archived', 'Arquivada']]
export default function Messages() {
  const toast = useToast()
  const [tab, setTab] = useState('msgs')
  const [sel, setSel] = useState<any>(null)
  const { data, loading, error, reload } = useAsync(async () => { const { data, error } = await supabase.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(300); if (error) throw error; return data as any[] }, [])
  const { data: subs, reload: reloadSubs } = useAsync(async () => (await supabase.from('newsletter_subscribers').select('*').order('consent_at', { ascending: false })).data ?? [], [])
  async function setStatus(id: string, status: string) { const { error } = await supabase.from('contact_messages').update({ status }).eq('id', id); if (error) toast(errorMessage(error), 'erro'); else { reload(); setSel((s: any) => (s ? { ...s, status } : s)) } }
  return (
    <Page title="Mensagens e newsletter">
      <Tabs value={tab} onChange={setTab} tabs={[['msgs', `Mensagens${data?.filter((m) => m.status === 'new').length ? ` (${data.filter((m) => m.status === 'new').length})` : ''}`], ['news', 'Subscritores']]} />
      {loading && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      {tab === 'msgs' && data && <div className="card overflow-x-auto"><table className="adm-table"><thead><tr><th>Data</th><th>De</th><th>Assunto</th><th>Estado</th></tr></thead><tbody>{data.map((m) => <tr key={m.id} className="cursor-pointer hover:bg-ink/[.03]" onClick={() => { setSel(m); if (m.status === 'new') setStatus(m.id, 'read') }}><td>{fmtDateTime(m.created_at)}</td><td className={m.status === 'new' ? 'font-semibold' : ''}>{m.name}<span className="note block">{m.email}</span></td><td>{m.subject}</td><td>{ST.find((s) => s[0] === m.status)?.[1]}</td></tr>)}{data.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-granito">Sem mensagens.</td></tr>}</tbody></table></div>}
      {tab === 'news' && <><button className="btn btn-ghost btn-sm mb-3" onClick={() => downloadCsv('newsletter.csv', (subs ?? []).filter((s: any) => s.active).map((s: any) => ({ email: s.email, consentimento_em: s.consent_at })))}>Exportar CSV</button><div className="card overflow-x-auto"><table className="adm-table"><thead><tr><th>Email</th><th>Consentimento</th><th>Estado</th><th /></tr></thead><tbody>{(subs ?? []).map((s: any) => <tr key={s.id}><td>{s.email}</td><td>{fmtDateTime(s.consent_at)}</td><td>{s.active ? 'Ativo' : 'Cancelado'}</td><td className="text-right"><button className="btn btn-ghost btn-sm" onClick={async () => { await supabase.from('newsletter_subscribers').update({ active: !s.active }).eq('id', s.id); reloadSubs() }}>{s.active ? 'Cancelar subscrição' : 'Reativar'}</button></td></tr>)}</tbody></table></div></>}
      <Modal open={!!sel} onClose={() => setSel(null)} title={sel?.subject ?? ''}>{sel && <div className="space-y-4 text-sm"><p><strong>{sel.name}</strong> · <a className="link" href={`mailto:${sel.email}?subject=${encodeURIComponent('Re: ' + sel.subject)}`}>{sel.email}</a>{sel.phone ? ` · ${sel.phone}` : ''}</p><p className="note">{fmtDateTime(sel.created_at)}</p><p className="whitespace-pre-wrap border-l-2 border-azulejo pl-3">{sel.message}</p><div className="flex flex-wrap gap-2">{ST.slice(1).map(([k, l]) => <button key={k} className={`btn btn-sm ${sel.status === k ? 'btn-ink' : 'btn-ghost'}`} onClick={() => setStatus(sel.id, k)}>{l}</button>)}</div></div>}</Modal>
    </Page>
  )
}
