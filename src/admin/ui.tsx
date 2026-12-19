import { useEffect, useState, type ReactNode } from 'react'
import { supabase, errorMessage } from '../lib/supabase'
import { Confirm, ErrorBox, Field, Modal, Spinner, useToast } from '../components/ui'
import { useAsync } from '../lib/data'
import { useAuth } from '../lib/auth'
import type { Role } from '../lib/types'

export const Page = ({ title, actions, children, sub }: { title: string; actions?: ReactNode; children: ReactNode; sub?: string }) => {
  useEffect(() => { document.title = `${title} | Administração Casa Foz` }, [title])
  return (
    <div className="mx-auto max-w-[1400px] p-5 sm:p-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-4xl sm:text-5xl">{title}</h1>{sub && <p className="note mt-1">{sub}</p>}</div><div className="flex flex-wrap gap-2">{actions}</div></div>
      {children}
    </div>
  )
}

export const Tabs = ({ tabs, value, onChange }: { tabs: [string, string][]; value: string; onChange: (v: string) => void }) => (
  <div className="mb-6 flex gap-1 overflow-x-auto border-b border-ink/15" role="tablist">{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold ${value === k ? 'border-azulejo text-ink' : 'border-transparent text-granito hover:text-ink'}`}>{l}</button>)}</div>
)

export const Kpi = ({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'ok' | 'erro' }) => (
  <div className="card p-5"><p className="text-sm text-granito">{label}</p><p className="mt-1 font-display text-4xl">{value}</p>{sub && <p className={`mt-1 text-xs font-semibold ${tone === 'ok' ? 'text-ok' : tone === 'erro' ? 'text-erro' : 'text-granito'}`}>{sub}</p>}</div>
)

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { can } = useAuth()
  if (!can(...roles)) return <Page title="Sem permissão"><ErrorBox message="O seu perfil não tem acesso a esta secção." /></Page>
  return <>{children}</>
}

/* Upload de imagens para o Storage (com validação) */
export async function uploadImage(bucket: string, file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) throw new Error('Formato inválido. Use JPG, PNG, WebP ou AVIF.')
  if (file.size > 5 * 1024 * 1024) throw new Error('A imagem excede 5 MB.')
  const ext = file.type.split('/')[1].replace('jpeg', 'jpg')
  const path = `${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw error
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl
}

export function ImageInput({ value, onChange, bucket }: { value: string | null; onChange: (url: string) => void; bucket: string }) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  return (
    <div className="flex items-center gap-4">
      {value ? <img src={value} alt="" className="h-20 w-28 border border-ink/15 object-cover" /> : <div className="grid h-20 w-28 place-items-center border border-dashed border-ink/30 text-xs text-granito">Sem imagem</div>}
      <div className="space-y-2">
        <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy} className="block text-sm" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; setBusy(true); try { onChange(await uploadImage(bucket, f)); toast('Imagem carregada.') } catch (x) { toast(errorMessage(x), 'erro') } finally { setBusy(false); e.target.value = '' } }} />
        <input className="field !py-1.5 text-xs" placeholder="ou cole o endereço (URL) da imagem" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
      </div>
    </div>
  )
}

/* CRUD genérico para tabelas simples */
export type FieldDef = { key: string; label: string; type?: 'text' | 'textarea' | 'number' | 'bool' | 'select' | 'date' | 'time' | 'image' | 'list'; options?: [string, string][]; required?: boolean; hint?: string; bucket?: string; step?: string; wide?: boolean }
export type ColDef = { key: string; label: string; render?: (row: any) => ReactNode }

export function CrudTable({ table, select = '*', title, cols, fields, order = 'created_at', ascending = false, canWrite = true, defaults = {}, canDelete = true, canCreate = true, filter, transform, extraActions }: {
  table: string; select?: string; title: string; cols: ColDef[]; fields: FieldDef[]; order?: string; ascending?: boolean; canWrite?: boolean; defaults?: Record<string, unknown>; canDelete?: boolean; canCreate?: boolean
  filter?: (q: any) => any; transform?: (v: Record<string, any>) => Record<string, any>; extraActions?: (row: any, reload: () => void) => ReactNode
}) {
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(async () => { let q = supabase.from(table).select(select).order(order, { ascending }); if (filter) q = filter(q); const { data, error } = await q; if (error) throw error; return data as any[] }, [table])
  const [edit, setEdit] = useState<Record<string, any> | null>(null)
  const [del, setDel] = useState<any | null>(null)
  const [busy, setBusy] = useState(false)
  const isNew = edit && !edit.__id

  function start(row?: any) {
    const base: Record<string, any> = { ...defaults }
    if (row) { for (const f of fields) base[f.key] = f.type === 'list' ? (row[f.key] ?? []).join('\n') : row[f.key] ?? (f.type === 'bool' ? false : ''); base.__id = row.id ?? row.key ?? true; base.__row = row }
    else for (const f of fields) if (!(f.key in base)) base[f.key] = f.type === 'bool' ? true : ''
    setEdit(base)
  }
  async function save() {
    if (!edit) return
    const values: Record<string, any> = {}
    for (const f of fields) {
      let v = edit[f.key]
      if (f.required && (v === '' || v == null)) return toast(`Preencha o campo "${f.label}".`, 'erro')
      if (f.type === 'number') v = v === '' || v == null ? null : Number(v)
      else if (f.type === 'list') v = String(v ?? '').split('\n').map((x) => x.trim()).filter(Boolean)
      else if (v === '') v = f.required ? v : null
      values[f.key] = v
    }
    setBusy(true)
    try {
      const payload = transform ? transform(values) : values
      const r = isNew ? await supabase.from(table).insert(payload) : await supabase.from(table).update(payload).eq(table === 'website_content' ? 'key' : 'id', edit.__id)
      if (r.error) throw r.error
      toast('Guardado.'); setEdit(null); reload()
    } catch (e) { toast(errorMessage(e), 'erro') } finally { setBusy(false) }
  }
  async function remove() {
    const { error } = await supabase.from(table).delete().eq('id', del.id)
    if (error) toast(errorMessage(error), 'erro'); else { toast('Removido.'); reload() }
    setDel(null)
  }
  return (
    <div>
      <div className="mb-4 flex items-center justify-between"><h2 className="text-2xl">{title}</h2>{canWrite && canCreate && <button className="btn btn-primary btn-sm" onClick={() => start()}>Adicionar</button>}</div>
      {loading && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      {data && (
        <div className="card overflow-x-auto"><table className="adm-table"><thead><tr>{cols.map((c) => <th key={c.key}>{c.label}</th>)}{canWrite && <th className="text-right">Ações</th>}</tr></thead>
          <tbody>{data.map((row) => <tr key={row.id ?? row.key}>{cols.map((c) => <td key={c.key}>{c.render ? c.render(row) : String(row[c.key] ?? '—')}</td>)}{canWrite && <td className="whitespace-nowrap text-right"><span className="inline-flex items-center gap-2">{extraActions?.(row, reload)}<button className="btn btn-ghost btn-sm" onClick={() => start(row)}>Editar</button>{canDelete && <button className="btn btn-ghost btn-sm text-erro" onClick={() => setDel(row)}>Apagar</button>}</span></td>}</tr>)}
            {data.length === 0 && <tr><td colSpan={cols.length + 1} className="py-8 text-center text-granito">Sem registos.</td></tr>}</tbody></table></div>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={isNew ? `Adicionar: ${title}` : `Editar: ${title}`} wide>
        {edit && (
          <form onSubmit={(e) => { e.preventDefault(); save() }} className="grid gap-4 sm:grid-cols-2">
            {fields.map((f) => (
              <div key={f.key} className={f.type === 'textarea' || f.type === 'image' || f.type === 'list' || f.wide ? 'sm:col-span-2' : ''}>
                {f.type === 'bool' ? <label className="flex items-center gap-3 pt-6 text-sm"><input type="checkbox" checked={!!edit[f.key]} onChange={(e) => setEdit({ ...edit, [f.key]: e.target.checked })} />{f.label}</label> : (
                  <Field label={f.label + (f.required ? ' *' : '')} hint={f.hint}>
                    {f.type === 'textarea' ? <textarea rows={4} className="field" value={edit[f.key] ?? ''} onChange={(e) => setEdit({ ...edit, [f.key]: e.target.value })} />
                      : f.type === 'list' ? <textarea rows={4} className="field" placeholder="Um por linha" value={edit[f.key] ?? ''} onChange={(e) => setEdit({ ...edit, [f.key]: e.target.value })} />
                      : f.type === 'select' ? <select className="field" value={edit[f.key] ?? ''} onChange={(e) => setEdit({ ...edit, [f.key]: e.target.value })}>{!f.required && <option value="">—</option>}{f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                      : f.type === 'image' ? <ImageInput value={edit[f.key]} bucket={f.bucket ?? 'hotel-images'} onChange={(u) => setEdit({ ...edit, [f.key]: u })} />
                      : <input className="field" type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : 'text'} step={f.step ?? (f.type === 'number' ? 'any' : undefined)} value={edit[f.key] ?? ''} onChange={(e) => setEdit({ ...edit, [f.key]: e.target.value })} />}
                  </Field>)}
              </div>
            ))}
            <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>Cancelar</button><button className="btn btn-primary btn-sm" disabled={busy}>{busy ? 'A guardar…' : 'Guardar'}</button></div>
          </form>
        )}
      </Modal>
      <Confirm open={!!del} danger title="Apagar registo" text="Esta ação é definitiva. Se o registo estiver em uso, prefira desativá-lo." confirmLabel="Apagar" onConfirm={remove} onClose={() => setDel(null)} />
    </div>
  )
}

export const Yes = ({ v }: { v: boolean }) => <span className={`chip ${v ? 'bg-ok/15 text-ok' : 'bg-ink/10 text-granito'}`}>{v ? 'Ativo' : 'Inativo'}</span>
