import { useState } from 'react'

type Pt = { label: string; value: number }
const nice = (max: number) => { if (max <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(max))); const n = max / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p }

export function BarChart({ data, format = (n: number) => String(n), height = 220, color = '#1C4CAE' }: { data: Pt[]; format?: (n: number) => string; height?: number; color?: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640, H = height, pl = 44, pb = 26, pt = 10
  const max = nice(Math.max(...data.map((d) => d.value), 0))
  const bw = (W - pl) / Math.max(data.length, 1)
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Gráfico de barras">
        {[0, 0.25, 0.5, 0.75, 1].map((t) => { const y = pt + (H - pb - pt) * (1 - t); return <g key={t}><line x1={pl} x2={W} y1={y} y2={y} stroke="#0E242C" strokeOpacity=".1" /><text x={pl - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#6B777C">{format(max * t)}</text></g> })}
        {data.map((d, i) => { const h = ((H - pb - pt) * d.value) / max; const x = pl + i * bw + bw * 0.18; return (
          <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <rect x={x} y={H - pb - h} width={bw * 0.64} height={Math.max(h, 0)} fill={color} opacity={hover == null || hover === i ? 1 : 0.45} />
            <text x={x + bw * 0.32} y={H - 8} textAnchor="middle" fontSize="10" fill="#6B777C">{d.label}</text>
            {hover === i && <text x={x + bw * 0.32} y={H - pb - h - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="#0E242C">{format(d.value)}</text>}
          </g>) })}
      </svg>
    </figure>
  )
}

export function LineChart({ data, format = (n: number) => String(n), height = 220, max: fixedMax, color = '#1C4CAE' }: { data: Pt[]; format?: (n: number) => string; height?: number; max?: number; color?: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640, H = height, pl = 44, pb = 26, pt = 12
  const max = fixedMax ?? nice(Math.max(...data.map((d) => d.value), 0))
  const step = (W - pl - 8) / Math.max(data.length - 1, 1)
  const xy = (i: number, v: number): [number, number] => [pl + i * step, pt + (H - pb - pt) * (1 - v / max)]
  const path = data.map((d, i) => `${i ? 'L' : 'M'}${xy(i, d.value).join(',')}`).join(' ')
  const area = data.length ? `${path} L${xy(data.length - 1, 0).join(',')} L${xy(0, 0).join(',')} Z` : ''
  const every = Math.ceil(data.length / 8)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Gráfico de linha" onMouseLeave={() => setHover(null)}>
      {[0, 0.5, 1].map((t) => { const y = pt + (H - pb - pt) * (1 - t); return <g key={t}><line x1={pl} x2={W} y1={y} y2={y} stroke="#0E242C" strokeOpacity=".1" /><text x={pl - 6} y={y + 4} textAnchor="end" fontSize="10" fill="#6B777C">{format(max * t)}</text></g> })}
      <path d={area} fill={color} opacity=".12" /><path d={path} fill="none" stroke={color} strokeWidth="2" />
      {data.map((d, i) => <g key={i}>{i % every === 0 && <text x={xy(i, 0)[0]} y={H - 8} textAnchor="middle" fontSize="10" fill="#6B777C">{d.label}</text>}
        <rect x={xy(i, 0)[0] - step / 2} y={0} width={step} height={H - pb} fill="transparent" onMouseEnter={() => setHover(i)} />
        {hover === i && <><circle cx={xy(i, d.value)[0]} cy={xy(i, d.value)[1]} r="4" fill={color} /><text x={Math.min(Math.max(xy(i, d.value)[0], 60), W - 60)} y={xy(i, d.value)[1] - 10} textAnchor="middle" fontSize="11" fontWeight="600" fill="#0E242C">{d.label}: {format(d.value)}</text></>}</g>)}
    </svg>
  )
}

export function HBars({ data, format = (n: number) => String(n) }: { data: Pt[]; format?: (n: number) => string }) {
  const max = Math.max(...data.map((d) => d.value), 1)
  return (
    <ul className="space-y-3">{data.map((d) => (
      <li key={d.label}><div className="mb-1 flex justify-between text-sm"><span>{d.label}</span><span className="font-semibold">{format(d.value)}</span></div><div className="h-2.5 bg-ink/10"><div className="h-full bg-azulejo transition-all duration-700" style={{ width: `${(d.value / max) * 100}%` }} /></div></li>
    ))}</ul>
  )
}
