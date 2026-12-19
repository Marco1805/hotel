import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { eur, fmtDate } from '../lib/format'
import { CrudTable, Page, Tabs, Yes } from './ui'

export default function ServicesOffers() {
  const [tab, setTab] = useState('ofertas')
  const { data: promos } = useAsync(async () => (await supabase.from('promo_codes').select('id,code').order('code')).data ?? [], [tab])
  const popts: [string, string][] = (promos ?? []).map((p: any) => [p.id, p.code])
  return (
    <Page title="Serviços e ofertas">
      <Tabs value={tab} onChange={setTab} tabs={[['ofertas', 'Ofertas'], ['extras', 'Extras de reserva'], ['servicos', 'Serviços do hotel']]} />
      {tab === 'ofertas' && <CrudTable table="offers" title="Ofertas e pacotes" order="sort" ascending defaults={{ active: true, sort: 0, discount_type: 'percent' }}
        cols={[{ key: 'title', label: 'Título' }, { key: 'badge', label: 'Etiqueta' }, { key: 'period', label: 'Validade', render: (r) => `${r.starts_on ? fmtDate(r.starts_on) : '—'} → ${r.ends_on ? fmtDate(r.ends_on) : '—'}` }, { key: 'active', label: 'Estado', render: (r) => <Yes v={r.active} /> }]}
        fields={[{ key: 'title', label: 'Título', required: true }, { key: 'slug', label: 'Endereço (slug)', required: true }, { key: 'badge', label: 'Etiqueta' }, { key: 'summary', label: 'Resumo', required: true }, { key: 'description', label: 'Descrição', type: 'textarea' }, { key: 'image_url', label: 'Imagem', type: 'image', bucket: 'offer-images' }, { key: 'discount_type', label: 'Tipo de desconto', type: 'select', options: [['percent', 'Percentagem'], ['fixed', 'Valor fixo'], ['package', 'Pacote']] }, { key: 'discount_value', label: 'Valor do desconto', type: 'number' }, { key: 'price_from', label: 'Preço "desde" (€)', type: 'number' }, { key: 'promo_code_id', label: 'Código promocional associado', type: 'select', options: popts }, { key: 'starts_on', label: 'Válida desde', type: 'date' }, { key: 'ends_on', label: 'Válida até', type: 'date' }, { key: 'min_nights', label: 'Mínimo de noites', type: 'number' }, { key: 'conditions', label: 'Condições', type: 'textarea' }, { key: 'sort', label: 'Ordem', type: 'number' }, { key: 'active', label: 'Ativa', type: 'bool' }]} />}
      {tab === 'extras' && <CrudTable table="additional_services" title="Extras que o cliente pode adicionar à reserva" order="sort" ascending defaults={{ active: true, sort: 0, pricing_type: 'per_stay' }}
        cols={[{ key: 'name', label: 'Nome' }, { key: 'price', label: 'Preço', render: (r) => `${eur(r.price)} ${({ per_stay: 'por estadia', per_night: 'por noite', per_person: 'por pessoa' } as any)[r.pricing_type]}` }, { key: 'active', label: 'Estado', render: (r) => <Yes v={r.active} /> }]}
        fields={[{ key: 'name', label: 'Nome', required: true }, { key: 'description', label: 'Descrição', type: 'textarea' }, { key: 'price', label: 'Preço (€)', type: 'number', required: true }, { key: 'pricing_type', label: 'Cobrança', type: 'select', required: true, options: [['per_stay', 'Por estadia'], ['per_night', 'Por noite'], ['per_person', 'Por pessoa']] }, { key: 'image_url', label: 'Imagem', type: 'image', bucket: 'service-images' }, { key: 'sort', label: 'Ordem', type: 'number' }, { key: 'active', label: 'Ativo', type: 'bool' }]} />}
      {tab === 'servicos' && <CrudTable table="hotel_services" title="Serviços apresentados no site" order="sort" ascending defaults={{ active: true, sort: 0 }}
        cols={[{ key: 'title', label: 'Título' }, { key: 'summary', label: 'Resumo' }, { key: 'active', label: 'Estado', render: (r) => <Yes v={r.active} /> }]}
        fields={[{ key: 'title', label: 'Título', required: true }, { key: 'slug', label: 'Endereço (slug)', required: true }, { key: 'summary', label: 'Resumo', required: true }, { key: 'description', label: 'Descrição', type: 'textarea' }, { key: 'details', label: 'Detalhes (horários, condições)', type: 'textarea' }, { key: 'image_url', label: 'Imagem', type: 'image', bucket: 'service-images' }, { key: 'icon', label: 'Ícone' }, { key: 'sort', label: 'Ordem', type: 'number' }, { key: 'active', label: 'Ativo', type: 'bool' }]} />}
    </Page>
  )
}
