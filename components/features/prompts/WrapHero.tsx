import type { ReactNode } from 'react'
import { WRAP_BACKGROUND, WRAP_GOLD, WrapFestiveBackdrop, WrapRibbon } from './WrapFestive'

interface WrapHeroProps {
  title: string
  subtitle?: string
  total: number
  current?: number | null
  done?: number[]
  progressLabel?: string
  children?: ReactNode
}

export default function WrapHero({ title, subtitle, total, current = null, done = [], progressLabel, children }: WrapHeroProps) {
  return (
    <div className="relative mb-6 overflow-hidden rounded-2xl border border-[#F5C451]/25 p-5 md:p-7" style={{ background: WRAP_BACKGROUND }}>
      <div aria-hidden className="pointer-events-none">
        <WrapFestiveBackdrop scale={0.55} animated />
      </div>
      <WrapRibbon />
      <div className="relative">
        <h1 className="text-3xl font-semibold tracking-tight text-white">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-xl text-sm text-[#C8C8D2]">{subtitle}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="flex items-center gap-1.5" aria-hidden>
            {Array.from({ length: total }, (_, index) => {
              const step = index + 1
              const isCurrent = current === step
              const isDone = done.includes(step)
              return (
                <span
                  key={step}
                  className={`h-2 rounded-full transition-all ${isCurrent ? 'w-7' : 'w-2'}`}
                  style={{ background: isCurrent ? WRAP_GOLD : isDone ? '#5DCAA5' : 'rgba(255,255,255,0.18)' }}
                />
              )
            })}
          </div>
          {progressLabel && <span className="text-xs text-[#C8C8D2]">{progressLabel}</span>}
        </div>
        {children && <div className="mt-5">{children}</div>}
      </div>
    </div>
  )
}
