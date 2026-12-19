import { useState } from 'react'
import { supabase, errorMessage } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { fmtDate } from '../lib/format'
import { Confirm, ErrorBox, Spinner, Stars, useToast } from '../components/ui'
import { Page, Tabs } from './ui'

const LABEL: Record<string, string> = { pending: 'Por moderar', approved: 'Aprovadas', rejected: 'Rejeitadas' }
export default function ReviewsAdmin() {
  const toast = useToast()
  const [tab, setTab] = useState('pending')
  const [del, setDel] = useState<any>(null)
  const { data, loading, error, reload } = useAsync(async () => { const { data, error } = await supabase.from('reviews').select('*').eq('status', tab).order('created_at', { ascending: false }); if (error) throw error; return data as any[] }, [tab])
  async function set(id: string, status: string) { const { error } = await supabase.from('reviews').update({ status }).eq('id', id); if (error) toast(errorMessage(error), 'erro'); else { toast('Avaliação atualizada.'); reload() } }
  return (
    <Page title="Avaliações" sub="Só as avaliações aprovadas aparecem no site.">
      <Tabs value={tab} onChange={setTab} tabs={Object.entries(LABEL)} />
      {loading && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      <ul className="space-y-3">{data?.map((r) => <li key={r.id} className="card flex flex-wrap items-start justify-between gap-4 p-4"><div><div className="flex items-center gap-3"><Stars value={r.rating} /><strong>{r.guest_name}</strong><span className="note">{fmtDate(r.created_at)}</span></div><p className="mt-2 max-w-2xl text-sm">{r.comment}</p></div><div className="flex gap-2">{tab !== 'approved' && <button className="btn btn-primary btn-sm" onClick={() => set(r.id, 'approved')}>Aprovar</button>}{tab !== 'rejected' && <button className="btn btn-ghost btn-sm" onClick={() => set(r.id, 'rejected')}>Rejeitar</button>}<button className="btn btn-ghost btn-sm text-erro" onClick={() => setDel(r)}>Apagar</button></div></li>)}{data?.length === 0 && <p className="note">Nada nesta lista.</p>}</ul>
      <Confirm open={!!del} danger title="Apagar avaliação" text="Esta ação é definitiva." confirmLabel="Apagar" onClose={() => setDel(null)} onConfirm={async () => { const { error } = await supabase.from('reviews').delete().eq('id', del.id); if (error) toast(errorMessage(error), 'erro'); setDel(null); reload() }} />
    </Page>
  )
}
