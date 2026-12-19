import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { fmtDate } from '../lib/format'
import { CrudTable, Page, Tabs, Yes } from './ui'

export default function Pricing() {
  const [tab, setTab] = useState('epocas')
  const { data: cats } = useAsync(async () => (await supabase.from('room_categories').select('id,name').order('sort')).data ?? [], [])
  const opts: [string, string][] = (cats ?? []).map((c: any) => [c.id, c.name])
  const pct = (n: number) => `${n > 0 ? '+' : ''}${n}%`
  return (
    <Page title="Preços e tarifas" sub="As alterações aplicam-se de imediato a novas pesquisas e reservas. Reservas existentes mantêm o preço calculado.">
      <Tabs value={tab} onChange={setTab} tabs={[['epocas', 'Épocas e eventos'], ['tarifas', 'Tarifas'], ['codigos', 'Códigos promocionais']]} />
      {tab === 'epocas' && <CrudTable table="seasonal_rates" title="Preços sazonais" order="starts_on" select="*, room_categories(name)"
        defaults={{ active: true, priority: 1, kind: 'season' }}
        cols={[{ key: 'name', label: 'Nome' }, { key: 'cat', label: 'Categoria', render: (r) => r.room_categories?.name ?? 'Todas' }, { key: 'period', label: 'Período', render: (r) => `${fmtDate(r.starts_on)} → ${fmtDate(r.ends_on)}` }, { key: 'price_modifier_pct', label: 'Ajuste', render: (r) => pct(r.price_modifier_pct) }, { key: 'active', label: 'Estado', render: (r) => <Yes v={r.active} /> }]}
        fields={[{ key: 'name', label: 'Nome', required: true }, { key: 'kind', label: 'Tipo', type: 'select', required: true, options: [['season', 'Época'], ['holiday', 'Feriado ou evento'], ['promo', 'Promoção']] }, { key: 'category_id', label: 'Categoria (vazio = todas)', type: 'select', options: opts }, { key: 'starts_on', label: 'Início', type: 'date', required: true }, { key: 'ends_on', label: 'Fim (inclusive)', type: 'date', required: true }, { key: 'price_modifier_pct', label: 'Ajuste de preço (%)', type: 'number', required: true, hint: 'Ex.: 25 = +25%; -10 = −10%' }, { key: 'min_nights', label: 'Mínimo de noites', type: 'number' }, { key: 'priority', label: 'Prioridade', type: 'number', required: true }, { key: 'active', label: 'Ativa', type: 'bool' }]} />}
      {tab === 'tarifas' && <CrudTable table="rate_plans" title="Tarifas (rate plans)" order="sort" ascending defaults={{ active: true, sort: 0, price_modifier_pct: 0, refundable: true, free_cancellation_days: 0, payment_mode: 'deposit' }}
        cols={[{ key: 'name', label: 'Nome' }, { key: 'price_modifier_pct', label: 'Ajuste', render: (r) => pct(r.price_modifier_pct) }, { key: 'payment_mode', label: 'Pagamento', render: (r) => ({ deposit: 'Sinal', full: 'Total', at_hotel: 'No hotel' } as any)[r.payment_mode] }, { key: 'refundable', label: 'Reembolsável', render: (r) => (r.refundable ? `Sim (${r.free_cancellation_days} dias)` : 'Não') }, { key: 'active', label: 'Estado', render: (r) => <Yes v={r.active} /> }]}
        fields={[{ key: 'code', label: 'Código', required: true }, { key: 'name', label: 'Nome', required: true }, { key: 'description', label: 'Descrição', type: 'textarea' }, { key: 'price_modifier_pct', label: 'Ajuste de preço (%)', type: 'number', required: true }, { key: 'payment_mode', label: 'Modo de pagamento', type: 'select', required: true, options: [['deposit', 'Sinal'], ['full', 'Pagamento total'], ['at_hotel', 'No hotel']] }, { key: 'free_cancellation_days', label: 'Dias de cancelamento gratuito', type: 'number', required: true }, { key: 'breakfast_included', label: 'Pequeno-almoço incluído', type: 'bool' }, { key: 'refundable', label: 'Reembolsável', type: 'bool' }, { key: 'sort', label: 'Ordem', type: 'number' }, { key: 'active', label: 'Ativa', type: 'bool' }]} />}
      {tab === 'codigos' && <CrudTable table="promo_codes" title="Códigos promocionais" order="code" ascending defaults={{ active: true, uses: 0, discount_type: 'percent' }}
        transform={(v) => ({ ...v, code: String(v.code).toUpperCase().trim() })}
        cols={[{ key: 'code', label: 'Código' }, { key: 'discount', label: 'Desconto', render: (r) => (r.discount_type === 'percent' ? `${r.discount_value}%` : `${r.discount_value} €`) }, { key: 'validity', label: 'Validade', render: (r) => `${r.valid_from ? fmtDate(r.valid_from) : '—'} → ${r.valid_until ? fmtDate(r.valid_until) : '—'}` }, { key: 'uses', label: 'Usos', render: (r) => `${r.uses}${r.max_uses ? ` / ${r.max_uses}` : ''}` }, { key: 'active', label: 'Estado', render: (r) => <Yes v={r.active} /> }]}
        fields={[{ key: 'code', label: 'Código', required: true }, { key: 'description', label: 'Descrição' }, { key: 'discount_type', label: 'Tipo', type: 'select', required: true, options: [['percent', 'Percentagem'], ['fixed', 'Valor fixo (€)']] }, { key: 'discount_value', label: 'Valor', type: 'number', required: true }, { key: 'valid_from', label: 'Válido desde', type: 'date' }, { key: 'valid_until', label: 'Válido até', type: 'date' }, { key: 'min_nights', label: 'Mínimo de noites', type: 'number' }, { key: 'max_uses', label: 'Máximo de utilizações', type: 'number' }, { key: 'active', label: 'Ativo', type: 'bool' }]} />}
    </Page>
  )
}
