// Recebe eventos do Stripe, valida a assinatura e só então regista o pagamento na base de dados.
// Segredos necessários: STRIPE_WEBHOOK_SECRET. (SUPABASE_SERVICE_ROLE_KEY é injetado automaticamente.)
import { createClient } from 'npm:@supabase/supabase-js@2'

const enc = new TextEncoder()
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
async function verify(payload: string, header: string, secret: string) {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]))
  const t = parts['t']; const sigs = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3))
  if (!t || !sigs.length) return false
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${t}.${payload}`)))
  return sigs.some((s) => s.length === mac.length && [...s].reduce((a, c, i) => a | (c.charCodeAt(0) ^ mac.charCodeAt(i)), 0) === 0)
}

Deno.serve(async (req) => {
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET')
  if (!secret) return new Response('Webhook não configurado', { status: 503 })
  const payload = await req.text()
  if (!(await verify(payload, req.headers.get('stripe-signature') ?? '', secret))) return new Response('Assinatura inválida', { status: 400 })
  const event = JSON.parse(payload)
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    const s = event.data.object
    if (s.payment_status === 'paid' && s.metadata?.reservation_id) {
      const { error } = await db.rpc('confirm_card_payment', { p_reservation: s.metadata.reservation_id, p_amount: (s.amount_total ?? 0) / 100, p_provider_ref: String(s.payment_intent ?? s.id) })
      if (error) { console.error(error.message); return new Response('Erro ao registar', { status: 500 }) }
    }
  }
  if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
    console.log('Sessão sem pagamento', event.data.object?.id)
  }
  return new Response(JSON.stringify({ received: true }), { headers: { 'Content-Type': 'application/json' } })
})
