import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const configured = Boolean(url && key)
// Só a chave pública (publishable) é usada no frontend. As chaves secretas ficam apenas nas Edge Functions.
export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
})

export function errorMessage(e: unknown): string {
  if (!e) return 'Ocorreu um erro. Tente novamente.'
  const m = (e as { message?: string }).message ?? String(e)
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem ligação ao servidor. Verifique a internet e tente novamente.'
  if (/Invalid login credentials/i.test(m)) return 'Email ou palavra-passe incorretos.'
  if (/Email not confirmed/i.test(m)) return 'Confirme o seu email antes de iniciar sessão. Verifique a caixa de correio.'
  if (/User already registered/i.test(m)) return 'Já existe uma conta com este email.'
  if (/Password should be at least/i.test(m)) return 'A palavra-passe tem de ter pelo menos 8 caracteres.'
  if (/row-level security|permission denied/i.test(m)) return 'Não tem permissão para esta operação.'
  if (/duplicate key/i.test(m)) return 'Já existe um registo com estes dados.'
  if (/violates foreign key/i.test(m)) return 'Este registo está a ser utilizado noutro local e não pode ser removido. Pode desativá-lo.'
  return m
}
