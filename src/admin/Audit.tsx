import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { downloadCsv, fmtDateTime } from '../lib/format'
import { ErrorBox, Modal, Spinner } from '../components/ui'
import { Page } from './ui'

export default function Audit() {
  const [table, setTable] = useState('')
  const [sel, setSel] = useState<any>(null)
  const { data, loading, error, reload } = useAsync(async () => { let q = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(300); if (table) q = q.eq('table_name', table); const { data, error } = await q; if (error) throw error; return data as any[] }, [table])
  const { data: actors } = useAsync(async () => { const { data } = await supabase.from('profiles').select('id,email,full_name'); return Object.fromEntries((data ?? []).map((p: any) => [p.id, p.full_name || p.email])) as Record<string, string> }, [])
  const tables = ['reservations', 'payments', 'refunds', 'rooms', 'room_categories', 'rate_plans', 'seasonal_rates', 'promo_codes', 'user_roles', 'hotel_settings', 'website_content', 'reviews']
  return (
    <Page title="Registo de auditoria" sub="Alterações a dados sensíveis, com autor e data. Não pode ser editado." actions={<button className="btn btn-ghost btn-sm" onClick={() => downloadCsv('auditoria.csv', (data ?? []).map((a) => ({ data: a.created_at, autor: actors?.[a.actor_id] ?? a.actor_id ?? 'sistema', acao: a.action, tabela: a.table_name, registo: a.record_id })))}>Exportar CSV</button>}>
      <select className="field mb-4 max-w-xs" value={table} onChange={(e) => setTable(e.target.value)} aria-label="Tabela"><option value="">Todas as tabelas</option>{tables.map((t) => <option key={t}>{t}</option>)}</select>
      {loading && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      {data && <div className="card overflow-x-auto"><table className="adm-table"><thead><tr><th>Data</th><th>Autor</th><th>Ação</th><th>Tabela</th><th /></tr></thead><tbody>{data.map((a) => <tr key={a.id}><td>{fmtDateTime(a.created_at)}</td><td>{actors?.[a.actor_id] ?? (a.actor_id ? 'utilizador' : 'sistema')}</td><td>{a.action}</td><td>{a.table_name}</td><td className="text-right"><button className="btn btn-ghost btn-sm" onClick={() => setSel(a)}>Detalhes</button></td></tr>)}{data.length === 0 && <tr><td colSpan={5} className="py-8 text-center text-granito">Sem registos.</td></tr>}</tbody></table></div>}
      <button className="btn btn-ghost btn-sm mt-3" onClick={reload}>Atualizar</button>
      <Modal open={!!sel} onClose={() => setSel(null)} title="Detalhes da alteração" wide>{sel && <div className="grid gap-4 md:grid-cols-2"><div><h3 className="text-lg">Antes</h3><pre className="max-h-96 overflow-auto bg-ink/5 p-3 text-xs">{JSON.stringify(sel.old_data, null, 2) ?? '—'}</pre></div><div><h3 className="text-lg">Depois</h3><pre className="max-h-96 overflow-auto bg-ink/5 p-3 text-xs">{JSON.stringify(sel.new_data, null, 2) ?? '—'}</pre></div></div>}</Modal>
    </Page>
  )
}
