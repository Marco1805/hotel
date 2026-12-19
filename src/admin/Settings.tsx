import { useEffect, useState, type FormEvent } from 'react'
import { supabase, errorMessage } from '../lib/supabase'
import { useAsync } from '../lib/data'
import { PAYMENT_METHODS } from '../lib/format'
import { ErrorBox, Field, Spinner, useToast } from '../components/ui'
import { Page } from './ui'

const NUM: [string, string, string?][] = [
  ['vat_rate', 'IVA (%)'], ['tourist_tax_per_adult_night', 'Taxa turística por adulto e noite (€)'], ['tourist_tax_max_nights', 'Taxa turística: máximo de noites'],
  ['weekend_modifier_pct', 'Ajuste de fim de semana (%)'], ['deposit_percent', 'Sinal (%)'], ['payment_deadline_hours', 'Prazo para pagar por transferência (horas)'],
  ['hold_minutes', 'Retenção do quarto durante o pagamento por cartão (minutos)'], ['max_rooms_per_booking', 'Máximo de quartos por reserva'], ['max_advance_days', 'Antecedência máxima de reserva (dias)']
]
export default function Settings() {
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(async () => { const { data, error } = await supabase.from('hotel_settings').select('*').limit(1).single(); if (error) throw error; return data as Record<string, any> }, [])
  const [f, setF] = useState<Record<string, any>>({})
  useEffect(() => { if (data) setF({ ...data, payment_methods: data.payment_methods ?? [] }) }, [data])
  async function save(e: FormEvent) {
    e.preventDefault()
    const body: Record<string, any> = { updated_at: new Date().toISOString() }
    for (const [k] of NUM) body[k] = Number(f[k])
    for (const k of ['check_in_time', 'check_out_time', 'cancellation_policy', 'payment_methods', 'allow_partial_payment', 'auto_confirm_pay_at_hotel', 'prices_include_vat']) body[k] = f[k]
    if (body.deposit_percent < 0 || body.deposit_percent > 100) return toast('O sinal tem de estar entre 0 e 100%.', 'erro')
    const { error } = await supabase.from('hotel_settings').update(body).eq('hotel_id', data!.hotel_id)
    if (error) toast(errorMessage(error), 'erro'); else { toast('Definições guardadas.'); reload() }
  }
  if (loading) return <Page title="Definições"><Spinner /></Page>
  if (error) return <Page title="Definições"><ErrorBox message={error} onRetry={reload} /></Page>
  const toggle = (m: string) => setF({ ...f, payment_methods: f.payment_methods.includes(m) ? f.payment_methods.filter((x: string) => x !== m) : [...f.payment_methods, m] })
  return (
    <Page title="Definições" sub="Regras que o sistema aplica a todas as reservas.">
      <form onSubmit={save} className="max-w-4xl space-y-8">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Hora de check-in"><input type="time" className="field" value={(f.check_in_time ?? '').slice(0, 5)} onChange={(e) => setF({ ...f, check_in_time: e.target.value })} /></Field>
          <Field label="Hora de check-out"><input type="time" className="field" value={(f.check_out_time ?? '').slice(0, 5)} onChange={(e) => setF({ ...f, check_out_time: e.target.value })} /></Field>
          {NUM.map(([k, l]) => <Field key={k} label={l}><input type="number" step="any" className="field" value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} required /></Field>)}
        </div>
        <fieldset><legend className="mb-2 font-semibold">Métodos de pagamento disponíveis no site</legend><div className="flex flex-wrap gap-5 text-sm">{['card', 'transfer', 'pay_at_hotel'].map((m) => <label key={m} className="flex items-center gap-2"><input type="checkbox" checked={f.payment_methods?.includes(m)} onChange={() => toggle(m)} />{PAYMENT_METHODS[m]}</label>)}</div></fieldset>
        <div className="space-y-3 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!f.allow_partial_payment} onChange={(e) => setF({ ...f, allow_partial_payment: e.target.checked })} />Permitir pagamento parcial (sinal)</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!f.auto_confirm_pay_at_hotel} onChange={(e) => setF({ ...f, auto_confirm_pay_at_hotel: e.target.checked })} />Confirmar automaticamente reservas com pagamento no hotel</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!f.prices_include_vat} onChange={(e) => setF({ ...f, prices_include_vat: e.target.checked })} />Os preços apresentados incluem IVA</label>
        </div>
        <Field label="Política de cancelamento (texto geral)"><textarea rows={4} className="field" value={f.cancellation_policy ?? ''} onChange={(e) => setF({ ...f, cancellation_policy: e.target.value })} /></Field>
        <button className="btn btn-primary">Guardar definições</button>
      </form>
    </Page>
  )
}
