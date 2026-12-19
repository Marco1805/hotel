import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { STATUS } from '../lib/format'
import type { ReservationStatus } from '../lib/types'

/* ---------- Toasts ---------- */
type Toast = { id: number; text: string; kind: 'ok' | 'erro' }
const ToastCtx = createContext<(text: string, kind?: 'ok' | 'erro') => void>(() => {})
export const useToast = () => useContext(ToastCtx)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([])
  const push = useCallback((text: string, kind: 'ok' | 'erro' = 'ok') => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x, { id, text, kind }])
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), kind === 'erro' ? 7000 : 4000)
  }, [])
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-5 right-5 z-[100] flex w-[min(92vw,380px)] flex-col gap-2 no-print" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`border-l-4 bg-white px-4 py-3 text-sm shadow-[0_10px_30px_-12px_rgba(14,36,44,.35)] ${t.kind === 'ok' ? 'border-ok' : 'border-erro'}`}>{t.text}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}

/* ---------- Pequenos componentes ---------- */
export function Spinner({ label = 'A carregar…' }: { label?: string }) {
  return <div className="flex items-center gap-3 py-10 text-granito" role="status"><span className="h-5 w-5 animate-spin rounded-full border-2 border-azulejo border-t-transparent" />{label}</div>
}
export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return <div className="border border-erro/30 bg-erro/5 p-4 text-sm text-erro" role="alert">{message}{onRetry && <button onClick={onRetry} className="ml-3 underline">Tentar novamente</button>}</div>
}
export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return <div className="border border-dashed border-ink/25 p-10 text-center"><p className="font-display text-2xl">{title}</p>{text && <p className="mx-auto mt-2 max-w-md text-granito">{text}</p>}{action && <div className="mt-5">{action}</div>}</div>
}
export function StatusChip({ status }: { status: ReservationStatus }) {
  const s = STATUS[status]
  return <span className={`chip ${s?.tone ?? ''}`}>{s?.label ?? status}</span>
}
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${value} em 5 estrelas`} role="img">
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" fill={i <= value ? '#1C4CAE' : 'none'} stroke="#1C4CAE" strokeWidth="1.6"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg>
      ))}
    </span>
  )
}
export function StarInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Classificação">
      {[1, 2, 3, 4, 5].map((i) => (
        <button type="button" key={i} role="radio" aria-checked={value === i} onClick={() => onChange(i)} aria-label={`${i} estrelas`}>
          <svg width="30" height="30" viewBox="0 0 24 24" fill={i <= value ? '#1C4CAE' : 'none'} stroke="#1C4CAE" strokeWidth="1.5"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /></svg>
        </button>
      ))}
    </div>
  )
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    ref.current?.focus()
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-ink/60 p-4 sm:p-8 no-print" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`relative my-auto w-full bg-nevoeiro p-6 sm:p-8 outline-none ${wide ? 'max-w-4xl' : 'max-w-xl'}`}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="text-2xl">{title}</h2>
          <button onClick={onClose} className="-mr-2 -mt-2 p-2 text-2xl leading-none text-granito hover:text-ink" aria-label="Fechar">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Confirm({ open, title, text, confirmLabel = 'Confirmar', danger, onConfirm, onClose }: { open: boolean; title: string; text: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void | Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <p className="mb-6 text-ink/80">{text}</p>
      <div className="flex justify-end gap-3">
        <button className="btn btn-ghost btn-sm" onClick={onClose}>Voltar</button>
        <button className={`btn btn-sm ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={async () => { setBusy(true); try { await onConfirm() } finally { setBusy(false) } }}>{confirmLabel}</button>
      </div>
    </Modal>
  )
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return <label className="block"><span className="field-label">{label}</span>{children}{hint && !error && <span className="note mt-1 block">{hint}</span>}{error && <span className="field-error block">{error}</span>}</label>
}

/* ---------- Revelação ao scroll (usada com moderação) ---------- */
export function Reveal({ children, kind = 'up', className = '', delay = 0 }: { children: ReactNode; kind?: 'up' | 'img'; className?: string; delay?: number }) {
  // O observador fica no contentor (visível); a animação (recorte/opacidade) fica no elemento interior.
  // Um elemento totalmente recortado nunca é considerado visível pelo browser, por isso não pode ser ele a ser observado.
  const ref = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = ref.current, el = inner.current
    if (!box || !el) return
    const show = () => setTimeout(() => el.classList.add('in'), delay)
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { show(); io.disconnect() } }, { threshold: 0.05, rootMargin: '0px 0px -4% 0px' })
    io.observe(box)
    // Salvaguarda: nunca deixar conteúdo escondido se o observador não responder.
    const safety = setTimeout(() => { if (box.getBoundingClientRect().top < window.innerHeight * 1.5) { el.classList.add('in'); io.disconnect() } }, 2500)
    const late = setTimeout(() => { el.classList.add('in'); io.disconnect() }, 9000)
    return () => { io.disconnect(); clearTimeout(safety); clearTimeout(late) }
  }, [delay])
  return <div ref={ref} className={className}><div ref={inner} className={kind === 'img' ? 'reveal-img' : 'reveal-up'}>{children}</div></div>
}

/* ---------- Lightbox ---------- */
export function Lightbox({ items, index, onClose, onIndex }: { items: { url: string; caption?: string | null; credit?: string | null }[]; index: number | null; onClose: () => void; onIndex: (i: number) => void }) {
  useEffect(() => {
    if (index == null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') onIndex((index + 1) % items.length)
      if (e.key === 'ArrowLeft') onIndex((index - 1 + items.length) % items.length)
    }
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = ''; window.removeEventListener('keydown', onKey) }
  }, [index, items.length, onClose, onIndex])
  if (index == null) return null
  const it = items[index]
  return (
    <div className="fixed inset-0 z-[95] flex flex-col bg-ink/95 text-nevoeiro" role="dialog" aria-modal="true" aria-label="Galeria de fotografias">
      <div className="flex items-center justify-between px-5 py-4 text-sm"><span>{index + 1} / {items.length}</span><button onClick={onClose} className="px-3 py-1 text-2xl leading-none" aria-label="Fechar">×</button></div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center px-4">
        <button className="absolute left-3 z-10 p-4 text-3xl" onClick={() => onIndex((index - 1 + items.length) % items.length)} aria-label="Anterior">‹</button>
        <img src={it.url} alt={it.caption ?? ''} className="max-h-full max-w-full object-contain" />
        <button className="absolute right-3 z-10 p-4 text-3xl" onClick={() => onIndex((index + 1) % items.length)} aria-label="Seguinte">›</button>
      </div>
      <div className="px-5 py-4 text-center text-sm text-nevoeiro/80">{it.caption}{it.credit && <span className="block text-xs text-nevoeiro/50">{it.credit}</span>}</div>
    </div>
  )
}

export function SectionTitle({ title, text, align = 'left', light }: { title: string; text?: string; align?: 'left' | 'center'; light?: boolean }) {
  return (
    <div className={`${align === 'center' ? 'mx-auto text-center' : ''} max-w-2xl`}>
      <h2 className={`display-l text-4xl sm:text-5xl ${light ? 'text-nevoeiro' : ''}`}>{title}</h2>
      {text && <p className={`mt-4 text-lg leading-relaxed ${light ? 'text-nevoeiro/75' : 'text-ink/70'}`}>{text}</p>}
    </div>
  )
}
