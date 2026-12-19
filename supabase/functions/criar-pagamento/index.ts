// Cria uma sessão Stripe Checkout para o sinal/total de uma reserva.
// Requer o segredo STRIPE_SECRET_KEY (definido no painel do Supabase, nunca no frontend).
import { createClient } from 'npm:@supabase/supabase-js@2'

let allowOrigin = '*'
const cors = { get 'Access-Control-Allow-Origin'() { return allowOrigin }, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  {
    // CORS restrito ao(s) site(s) em SITE_URL (e ao localhost em desenvolvimento)
    const o = req.headers.get('origin') ?? ''
    const ok = (Deno.env.get('SITE_URL') ?? '').split(',').map((x) => x.trim()).filter(Boolean)
    allowOrigin = !ok.length || ok.includes(o) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o) ? (o || '*') : ok[0]
  }
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)
  const key = Deno.env.get('STRIPE_SECRET_KEY')
  if (!key) return json({ error: 'Pagamento por cartão ainda não configurado.', code: 'not_configured' }, 503)
  let body: { code?: string; email?: string; origin?: string }
  try { body = await req.json() } catch { return json({ error: 'Pedido inválido' }, 400) }
  const code = String(body.code ?? '').trim().toUpperCase()
  const email = String(body.email ?? '').trim().toLowerCase()
  if (!code || !email) return json({ error: 'Dados em falta' }, 400)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: r } = await db.from('reservations').select('id,code,status,total,paid_total,rate_plan_id,check_in,hold_expires_at,guests(email)').eq('code', code).maybeSingle()
  const guestEmail = String((r as any)?.guests?.email ?? '').toLowerCase()
  if (!r || guestEmail !== email) return json({ error: 'Reserva não encontrada.' }, 404)
  if (!['awaiting_payment', 'pending', 'confirmed'].includes(r.status)) return json({ error: 'Esta reserva já não aceita pagamentos.' }, 409)
  if (r.hold_expires_at && new Date(r.hold_expires_at) < new Date()) return json({ error: 'O tempo para pagar expirou. Faça uma nova reserva.' }, 409)

  const [{ data: plan }, { data: hs }] = await Promise.all([
    db.from('rate_plans').select('payment_mode').eq('id', r.rate_plan_id).maybeSingle(),
    db.from('hotel_settings').select('deposit_percent').limit(1).maybeSingle()
  ])
  const required = plan?.payment_mode === 'full' ? Number(r.total) : Math.round(Number(r.total) * Number(hs?.deposit_percent ?? 30)) / 100
  const due = Math.round((required - Number(r.paid_total)) * 100)
  if (due <= 0) return json({ error: 'Nada para pagar neste momento.' }, 409)

  // Só aceitamos origens do próprio site (evita redirecionamentos para sítios de terceiros)
  const allowed = (Deno.env.get('SITE_URL') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  let origin = String(body.origin ?? '')
  try { origin = new URL(origin).origin } catch { origin = '' }
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  if (!origin || (!isLocal && allowed.length && !allowed.includes(origin))) origin = allowed[0] ?? origin
  if (!origin) return json({ error: 'Origem inválida.' }, 400)

  const form = new URLSearchParams({
    mode: 'payment', 'payment_method_types[0]': 'card', customer_email: email, client_reference_id: r.id,
    'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'eur', 'line_items[0][price_data][unit_amount]': String(due),
    'line_items[0][price_data][product_data][name]': `Reserva ${r.code} · Casa Foz Hotel & Spa`,
    'metadata[reservation_id]': r.id, 'metadata[code]': r.code, 'payment_intent_data[metadata][reservation_id]': r.id,
    success_url: `${origin}/reserva/confirmada?code=${r.code}&email=${encodeURIComponent(email)}`,
    cancel_url: `${origin}/reserva/confirmada?code=${r.code}&email=${encodeURIComponent(email)}&cancelado=1`,
    expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60)
  })
  const res = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: form })
  const s = await res.json()
  if (!res.ok) { console.error('Stripe', s?.error?.message); return json({ error: 'Não foi possível iniciar o pagamento.' }, 502) }
  // O pagamento só fica concluído quando o webhook do Stripe o confirmar.
  return json({ url: s.url })
})
