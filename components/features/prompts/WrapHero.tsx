import { WRAP_BACKGROUND, WRAP_GOLD, WrapFestiveBackdrop, WrapRibbon } from './WrapFestive'

interface WrapHeroProps {
  eyebrow: string
  title: string
  subtitle?: string
  badge?: string
  total: number
  current?: number | null
  done?: number[]
  note?: string
}

export default function WrapHero({ eyebrow, title, subtitle, badge, total, current = null, done = [], note }: WrapHeroProps) {
  return (
    <div className="relative mb-8 overflow-hidden rounded-2xl border border-[#F5C451]/25 p-5 md:p-7" style={{ background: WRAP_BACKGROUND }}>
      <div aria-hidden className="pointer-events-none">
        <WrapFestiveBackdrop scale={0.55} animated />
      </div>
      <WrapRibbon />
      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: WRAP_GOLD }}>{eyebrow}</p>
          {badge && (
            <span className="rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-wider" style={{ borderColor: WRAP_GOLD, color: WRAP_GOLD, background: 'rgba(245,196,81,0.1)' }}>
              {badge}
            </span>
          )}
        </div>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight text-white">{title}</h1>
        {subtitle && <p className="mt-2 max-w-xl text-sm text-[#C8C8D2]">{subtitle}</p>}
        <div className="mt-5 flex items-center gap-2" aria-hidden>
          {Array.from({ length: total }, (_, index) => {
            const step = index + 1
            const isCurrent = current === step
            const isDone = done.includes(step)
            return (
              <span
                key={step}
                className={`h-2 rounded-full transition-all ${isCurrent ? 'w-8' : 'w-2'}`}
                style={{ background: isCurrent ? WRAP_GOLD : isDone ? '#5DCAA5' : 'rgba(255,255,255,0.18)' }}
              />
            )
          })}
        </div>
        {note && <p className="mt-3 text-xs text-[#C8C8D2]">{note}</p>}
      </div>
    </div>
  )
}
