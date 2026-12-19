// Envia por email (Resend) as notificações pendentes. Segredos: RESEND_API_KEY, RESEND_FROM (opcional).
// É idempotente: cada notificação só é enviada uma vez (emailed_at).
import { createClient } from 'npm:@supabase/supabase-js@2'

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
const html = (title: string, body: string) => `<!doctype html><html lang="pt-PT"><body style="margin:0;background:#EDF0EE;font-family:Arial,Helvetica,sans-serif;color:#0E242C">
<table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 12px"><table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff">
<tr><td style="background:#0E242C;color:#EDF0EE;padding:24px 32px;font-family:Georgia,serif;font-size:24px">Casa Foz Hotel &amp; Spa</td></tr>
<tr><td style="padding:32px"><h1 style="font-family:Georgia,serif;font-weight:normal;font-size:26px;margin:0 0 16px">${esc(title)}</h1><div style="font-size:16px;line-height:1.6;white-space:pre-line">${esc(body)}</div></td></tr>
<tr><td style="padding:20px 32px;background:#D9DDD9;font-size:12px;color:#44535A">Rua do Passeio Alegre 120, 4150-570 Porto · reservas@casafoz.example<br>Hotel fictício, criado para um projeto escolar.</td></tr></table></td></tr></table></body></html>`

Deno.serve(async () => {
  const key = Deno.env.get('RESEND_API_KEY')
  if (!key) return new Response(JSON.stringify({ sent: 0, error: 'RESEND_API_KEY em falta' }), { status: 503, headers: { 'Content-Type': 'application/json' } })
  const from = Deno.env.get('RESEND_FROM') ?? 'Casa Foz Hotel <onboarding@resend.dev>'
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: rows } = await db.from('notifications').select('id,title,body,email_to').not('email_to', 'is', null).is('emailed_at', null).order('created_at').limit(25)
  let sent = 0, failed = 0
  for (const n of rows ?? []) {
    const res = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: [n.email_to], subject: n.title, html: html(n.title, n.body ?? '') }) })
    if (res.ok) { await db.from('notifications').update({ emailed_at: new Date().toISOString() }).eq('id', n.id); sent++ } else { failed++; console.error('Resend', res.status, await res.text()) }
  }
  return new Response(JSON.stringify({ sent, failed }), { headers: { 'Content-Type': 'application/json' } })
})
