import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { useAuth } from '../lib/auth'
import { eur, fmtDate } from '../lib/format'
import { CrudTable, Page, Tabs, Yes } from './ui'

const ROOM_STATUS: [string, string][] = [['available', 'Disponível'], ['cleaning', 'Em limpeza'], ['maintenance', 'Manutenção'], ['inactive', 'Inativo']]

export default function RoomsAdmin() {
  const { can } = useAuth()
  const mgmt = can('super_admin', 'admin')
  const [tab, setTab] = useState('quartos')
  const { data: cats } = useAsync(async () => (await supabase.from('room_categories').select('id,name').order('sort')).data ?? [], [tab])
  const { data: rooms } = useAsync(async () => (await supabase.from('rooms').select('id,number').order('number')).data ?? [], [tab])
  const catOpts: [string, string][] = (cats ?? []).map((c: any) => [c.id, c.name])
  const roomOpts: [string, string][] = (rooms ?? []).map((c: any) => [c.id, `Quarto ${c.number}`])
  return (
    <Page title="Quartos" sub="Categorias, quartos físicos, imagens, comodidades e bloqueios.">
      <Tabs value={tab} onChange={setTab} tabs={[['quartos', 'Quartos'], ['bloqueios', 'Manutenção'], ...(mgmt ? [['categorias', 'Categorias'], ['imagens', 'Imagens'], ['comodidades', 'Comodidades'], ['encerramentos', 'Encerramentos']] as [string, string][] : [])]} />
      {tab === 'quartos' && cats && <CrudTable table="rooms" title="Quartos" order="number" ascending canWrite={mgmt || true} canDelete={mgmt} canCreate={mgmt} select="*, room_categories(name)"
        cols={[{ key: 'number', label: 'Nº' }, { key: 'cat', label: 'Categoria', render: (r) => r.room_categories?.name }, { key: 'floor', label: 'Piso' }, { key: 'status', label: 'Estado', render: (r) => ROOM_STATUS.find((s) => s[0] === r.status)?.[1] ?? r.status }, { key: 'notes', label: 'Notas' }]}
        fields={[{ key: 'number', label: 'Número', required: true }, { key: 'category_id', label: 'Categoria', type: 'select', options: catOpts, required: true }, { key: 'floor', label: 'Piso', type: 'number' }, { key: 'status', label: 'Estado', type: 'select', options: ROOM_STATUS, required: true }, { key: 'notes', label: 'Notas', type: 'textarea' }]} />}
      {tab === 'bloqueios' && rooms && <CrudTable table="maintenance_blocks" title="Bloqueios de manutenção" order="starts_on" select="*, rooms(number)"
        cols={[{ key: 'room', label: 'Quarto', render: (r) => r.rooms?.number }, { key: 'starts_on', label: 'De', render: (r) => fmtDate(r.starts_on) }, { key: 'ends_on', label: 'Até (inclusive)', render: (r) => fmtDate(r.ends_on) }, { key: 'reason', label: 'Motivo' }]}
        fields={[{ key: 'room_id', label: 'Quarto', type: 'select', options: roomOpts, required: true }, { key: 'starts_on', label: 'Início', type: 'date', required: true }, { key: 'ends_on', label: 'Fim (inclusive)', type: 'date', required: true }, { key: 'reason', label: 'Motivo', type: 'text' }]} />}
      {tab === 'categorias' && <CrudTable table="room_categories" title="Categorias de quarto" order="sort" ascending
        cols={[{ key: 'name', label: 'Nome' }, { key: 'base_price', label: 'Preço base', render: (r) => eur(r.base_price) }, { key: 'capacity_adults', label: 'Adultos' }, { key: 'min_nights', label: 'Mín. noites' }, { key: 'active', label: 'Estado', render: (r) => <Yes v={r.active} /> }]}
        defaults={{ active: true, tier: 1, sort: 0, min_nights: 1, capacity_adults: 2, capacity_children: 1, beds_count: 1 }}
        fields={[{ key: 'name', label: 'Nome', required: true }, { key: 'slug', label: 'Endereço (slug)', required: true, hint: 'sem espaços, ex.: suite-premium' }, { key: 'summary', label: 'Resumo', required: true }, { key: 'description', label: 'Descrição', type: 'textarea' }, { key: 'base_price', label: 'Preço base por noite (€)', type: 'number', required: true }, { key: 'tier', label: 'Nível', type: 'number', required: true }, { key: 'capacity_adults', label: 'Adultos', type: 'number', required: true }, { key: 'capacity_children', label: 'Crianças', type: 'number', required: true }, { key: 'beds_count', label: 'Camas', type: 'number' }, { key: 'bed_type', label: 'Tipo de cama' }, { key: 'area_m2', label: 'Área (m²)', type: 'number' }, { key: 'view', label: 'Vista' }, { key: 'bathroom', label: 'Casa de banho' }, { key: 'min_nights', label: 'Mínimo de noites', type: 'number', required: true }, { key: 'max_nights', label: 'Máximo de noites', type: 'number' }, { key: 'included_services', label: 'Incluído', type: 'list' }, { key: 'conditions', label: 'Condições', type: 'textarea' }, { key: 'cancellation_policy', label: 'Política de cancelamento', type: 'textarea' }, { key: 'cover_url', label: 'Imagem de capa', type: 'image', bucket: 'room-images' }, { key: 'sort', label: 'Ordem', type: 'number' }, { key: 'active', label: 'Ativa (visível no site)', type: 'bool' }]} />}
      {tab === 'imagens' && cats && <CrudTable table="room_images" title="Imagens dos quartos" order="sort" ascending select="*, room_categories(name)"
        cols={[{ key: 'url', label: 'Imagem', render: (r) => <img src={r.url} alt="" className="h-12 w-20 object-cover" /> }, { key: 'cat', label: 'Categoria', render: (r) => r.room_categories?.name }, { key: 'alt', label: 'Texto alternativo' }, { key: 'credit', label: 'Crédito' }]}
        fields={[{ key: 'category_id', label: 'Categoria', type: 'select', options: catOpts, required: true }, { key: 'url', label: 'Imagem', type: 'image', bucket: 'room-images', required: true }, { key: 'alt', label: 'Texto alternativo', required: true }, { key: 'credit', label: 'Crédito / licença' }, { key: 'sort', label: 'Ordem', type: 'number' }]} />}
      {tab === 'comodidades' && <CrudTable table="amenities" title="Comodidades" order="sort" ascending cols={[{ key: 'name', label: 'Nome' }, { key: 'icon', label: 'Ícone' }]} fields={[{ key: 'name', label: 'Nome', required: true }, { key: 'icon', label: 'Ícone (nome)' }, { key: 'sort', label: 'Ordem', type: 'number' }]} />}
      {tab === 'encerramentos' && <CrudTable table="closure_periods" title="Períodos de encerramento do hotel" order="starts_on" cols={[{ key: 'starts_on', label: 'De', render: (r) => fmtDate(r.starts_on) }, { key: 'ends_on', label: 'Até', render: (r) => fmtDate(r.ends_on) }, { key: 'reason', label: 'Motivo' }]} fields={[{ key: 'starts_on', label: 'Início', type: 'date', required: true }, { key: 'ends_on', label: 'Fim (inclusive)', type: 'date', required: true }, { key: 'reason', label: 'Motivo' }]} />}
    </Page>
  )
}
