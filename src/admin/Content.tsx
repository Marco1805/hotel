import { useState } from 'react'
import { supabase, errorMessage } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { ErrorBox, Field, Spinner, useToast } from '../components/ui'
import { CrudTable, Page, Tabs, Yes } from './ui'
import { GALLERY_CATS } from '../lib/format'

const KEYS: Record<string, string> = { home: 'Página inicial', about: 'Sobre', contacts: 'Contactos e mapa', footer: 'Rodapé', policy_privacy: 'Política de privacidade', policy_cookies: 'Política de cookies', policy_terms: 'Termos e condições', policy_booking: 'Reservas e cancelamentos' }

function JsonEditor() {
  const toast = useToast()
  const [key, setKey] = useState('home')
  const [text, setText] = useState('')
  const { data, loading, error, reload } = useAsync(async () => { const { data, error } = await supabase.from('website_content').select('*').eq('key', key).maybeSingle(); if (error) throw error; setText(JSON.stringify(data?.value ?? {}, null, 2)); return data }, [key])
  async function save() {
    let value: unknown
    try { value = JSON.parse(text) } catch { return toast('O conteúdo não é JSON válido. Verifique vírgulas e aspas.', 'erro') }
    const { error } = await supabase.from('website_content').upsert({ key, value, updated_at: new Date().toISOString() })
    if (error) toast(errorMessage(error), 'erro'); else { toast('Conteúdo guardado e publicado.'); reload() }
  }
  return (
    <div className="space-y-4">
      <Field label="Secção"><select className="field max-w-sm" value={key} onChange={(e) => setKey(e.target.value)}>{Object.entries(KEYS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      {loading && <Spinner />}{error && <ErrorBox message={error} onRetry={reload} />}
      {!loading && <><textarea className="field font-mono text-xs" rows={22} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} aria-label="Conteúdo" /><div className="flex items-center gap-4"><button className="btn btn-primary btn-sm" onClick={save}>Guardar e publicar</button><span className="note">{data ? 'Última edição guardada na base de dados.' : 'Ainda sem conteúdo guardado.'} As alterações aparecem no site de imediato.</span></div></>}
    </div>
  )
}

export default function Content() {
  const [tab, setTab] = useState('texto')
  return (
    <Page title="Conteúdo do site" sub="Textos, galeria, perguntas frequentes e dados do hotel.">
      <Tabs value={tab} onChange={setTab} tabs={[['texto', 'Textos das páginas'], ['galeria', 'Galeria'], ['faq', 'Perguntas frequentes'], ['hotel', 'Dados do hotel']]} />
      {tab === 'texto' && <JsonEditor />}
      {tab === 'galeria' && <CrudTable table="gallery_images" title="Galeria" order="sort" ascending defaults={{ active: true, sort: 0, category: 'quartos' }}
        cols={[{ key: 'url', label: 'Imagem', render: (r) => <img src={r.url} alt="" className="h-12 w-20 object-cover" /> }, { key: 'category', label: 'Categoria', render: (r) => GALLERY_CATS[r.category] ?? r.category }, { key: 'caption', label: 'Legenda' }, { key: 'active', label: 'Estado', render: (r) => <Yes v={r.active} /> }]}
        fields={[{ key: 'url', label: 'Imagem', type: 'image', bucket: 'gallery', required: true }, { key: 'category', label: 'Categoria', type: 'select', required: true, options: Object.entries(GALLERY_CATS) }, { key: 'caption', label: 'Legenda', required: true }, { key: 'credit', label: 'Crédito / licença' }, { key: 'sort', label: 'Ordem', type: 'number' }, { key: 'active', label: 'Visível', type: 'bool' }]} />}
      {tab === 'faq' && <CrudTable table="faqs" title="Perguntas frequentes" order="sort" ascending defaults={{ active: true, sort: 0 }}
        cols={[{ key: 'question', label: 'Pergunta' }, { key: 'active', label: 'Estado', render: (r) => <Yes v={r.active} /> }]}
        fields={[{ key: 'question', label: 'Pergunta', required: true, wide: true }, { key: 'answer', label: 'Resposta', type: 'textarea', required: true }, { key: 'sort', label: 'Ordem', type: 'number' }, { key: 'active', label: 'Visível', type: 'bool' }]} />}
      {tab === 'hotel' && <CrudTable table="hotels" title="Hotel" canCreate={false} canDelete={false} order="created_at"
        cols={[{ key: 'name', label: 'Nome' }, { key: 'address', label: 'Morada' }, { key: 'phone', label: 'Telefone' }, { key: 'email', label: 'Email' }]}
        fields={[{ key: 'name', label: 'Nome', required: true }, { key: 'tagline', label: 'Slogan' }, { key: 'description', label: 'Descrição', type: 'textarea' }, { key: 'address', label: 'Morada', required: true }, { key: 'postal_code', label: 'Código postal' }, { key: 'city', label: 'Cidade' }, { key: 'country', label: 'País' }, { key: 'phone', label: 'Telefone' }, { key: 'email', label: 'Email' }, { key: 'latitude', label: 'Latitude', type: 'number' }, { key: 'longitude', label: 'Longitude', type: 'number' }, { key: 'stars', label: 'Estrelas', type: 'number' }, { key: 'logo_url', label: 'Logótipo', type: 'image', bucket: 'hotel-images' }]} />}
    </Page>
  )
}
