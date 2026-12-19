# Casa Foz Hotel & Spa

Plataforma completa de reservas para um hotel (fictício, projeto escolar): site público, reservas com disponibilidade em tempo real, área de cliente, painel de administração com perfis e permissões, pagamentos Stripe e emails Resend. Tudo sobre Supabase (Postgres, Auth, Storage, RLS, Edge Functions).

## Stack
React 18, TypeScript, Vite, Tailwind, React Router, GSAP + Lenis, Supabase.

## Arrancar
```
npm install
copy .env.example .env      (já traz o URL e a chave pública do projeto)
npm run dev
```
Abre http://localhost:5173. Build de produção: `npm run build`.

## Variáveis (frontend, apenas valores públicos)
`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`. Nunca colocar `service_role`, chaves Stripe ou Resend no frontend.

## Base de dados
`supabase/migrations/` tem todo o SQL por ordem (esquema, funções, RLS, storage, dados de demonstração, relatórios, lembretes, índices). Regras importantes:
- **Sem reservas duplicadas**: restrição `EXCLUDE USING gist` em `reservation_rooms` (quarto + intervalo de datas) e `create_reservation` atómica. Garantido na base de dados, não no frontend.
- **Preços e totais** calculados no servidor (`quote_stay`, `create_reservation`); o cliente não escolhe valores.
- **Pagamentos**: só ficam concluídos via webhook Stripe (`confirm_card_payment`, só `service_role`). Valores financeiros protegidos por trigger.
- **RLS** em todas as tabelas; perfis `super_admin`, `admin`, `receptionist`, `finance`. Quem tem 2FA ativo precisa de AAL2 para operar como staff.
- **Auditoria** de alterações sensíveis (`audit_logs`), RGPD: exportar e eliminar dados na conta.

## Edge Functions (`supabase/functions`)
| Função | Para quê | Segredos (definir no painel do Supabase) |
|---|---|---|
| `criar-pagamento` | Cria Stripe Checkout do sinal/total | `STRIPE_SECRET_KEY`, `SITE_URL` (ex.: `https://o-teu-site.vercel.app`) |
| `stripe-webhook` | Valida a assinatura e regista o pagamento | `STRIPE_WEBHOOK_SECRET` |
| `processar-notificacoes` | Envia emails pendentes via Resend (cron de 2 em 2 minutos) | `RESEND_API_KEY`, `RESEND_FROM` (opcional) |

No Stripe: webhook para `https://<projeto>.supabase.co/functions/v1/stripe-webhook`, eventos `checkout.session.completed` e `checkout.session.async_payment_succeeded`.
No Resend: sem domínio verificado só envia para o email da conta; para enviar a clientes, verifica um domínio e define `RESEND_FROM`.

## Primeiro superadministrador
1. Regista-te no site (`/registar`) e confirma o email.
2. No SQL Editor do Supabase: `insert into public.user_roles(user_id, role) select id, 'super_admin' from auth.users where email = 'o-teu-email';`
3. Entra em `/admin` e ativa a verificação em dois passos em `/conta`.

## Deploy (Vercel)
Importar o repositório, definir as duas variáveis `VITE_*`. Em Supabase > Authentication > URL Configuration, adicionar o domínio como Site URL e Redirect URL.

## Testes realizados
Ver o resumo no final da entrega: anónimo sem acesso a dados sensíveis, reservas duplicadas/concorrentes recusadas, pagamento confirmado só por webhook (idempotente), datas passadas e falta de consentimento recusados, bloqueios de manutenção sobre reservas recusados.
