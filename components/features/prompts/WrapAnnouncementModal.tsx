'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight, Gift, MessageCircleHeart, Send, X } from 'lucide-react'
import { WRAP_BACKGROUND, WRAP_BUTTON_GRADIENT, WRAP_GOLD, WrapConfettiBurst, WrapFestiveBackdrop, WrapRibbon } from './WrapFestive'
import { useUserStore } from '@/store/userStore'
import { promptApi } from '@/lib/prompts/api-client'
import { track } from '@/lib/analytics/track'
import { WRAP_2026, formatSeriesDate, isSeriesLaunchOpen } from '@/lib/prompts/series'
import { storiesIsHome } from '@/lib/stories/config'

const series = WRAP_2026
const STORAGE_KEY = `whispr_${series.key}_announcement`
const SESSION_KEY = `${STORAGE_KEY}:session`
const PROMO_ROUTES = new Set([...(storiesIsHome ? ['/'] : []), '/discussions', '/inbox', '/curiosity-ask', '/my-discussions'])
const SHOW_DELAY_MS = 2000
const SNOOZE_MS = 2 * 24 * 60 * 60 * 1000
const MAX_DISMISSALS = 2
const SIGNUP_HREF = `/auth?force=1&view=signup&reason=prompt&redirect=${encodeURIComponent(series.path)}`

interface AnnouncementState {
  done?: boolean
  dismissals?: number
  snoozeUntil?: number
}

const readState = (): AnnouncementState => {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '{}') as AnnouncementState
  } catch {
    return {}
  }
}

const writeState = (next: AnnouncementState) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {}
}

const shownThisSession = () => {
  try {
    return window.sessionStorage.getItem(SESSION_KEY) === '1'
  } catch {
    return false
  }
}

const markShownThisSession = () => {
  try {
    window.sessionStorage.setItem(SESSION_KEY, '1')
  } catch {}
}

export const markWrapAnnouncementDone = () => {
  if (typeof window === 'undefined') return
  writeState({ ...readState(), done: true })
}

const snooze = () => {
  const state = readState()
  const dismissals = (state.dismissals ?? 0) + 1
  writeState({ ...state, dismissals, snoozeUntil: Date.now() + SNOOZE_MS, done: state.done || dismissals >= MAX_DISMISSALS })
  return dismissals
}

const otherOverlayOpen = () => Boolean(document.querySelector('[data-app-overlay]'))

const POINTS = [
  { icon: Send, text: 'A fun question about you each day on your status. 5 days, or as many as you want' },
  { icon: MessageCircleHeart, text: 'Your people answer anonymously. Only you see the answers' },
  { icon: Gift, text: 'Turn the best answers into your wrap and share it' },
]

export default function WrapAnnouncementModal() {
  const pathname = usePathname()
  const session = useUserStore((state) => state.session)
  const sessionValidated = useUserStore((state) => state.sessionValidated)
  const isRegistered = Boolean(sessionValidated && session.isAuthenticated && session.user && !session.user.isAnonymous)
  const [open, setOpen] = useState(false)
  const ctaRef = useRef<HTMLAnchorElement>(null)

  const dismiss = useCallback(() => {
    const dismissals = snooze()
    setOpen(false)
    track('wrap_announcement_dismissed', { feature: 'curiosity_ask', registered: isRegistered, dismissals })
  }, [isRegistered])

  useEffect(() => {
    if (!sessionValidated || !pathname || !PROMO_ROUTES.has(pathname) || !isSeriesLaunchOpen(series)) return
    const state = readState()
    if (state.done || (state.snoozeUntil ?? 0) > Date.now() || shownThisSession()) return

    let cancelled = false
    const timer = window.setTimeout(async () => {
      if (cancelled || document.visibilityState !== 'visible' || otherOverlayOpen()) return
      if (isRegistered) {
        try {
          const { posted } = await promptApi<{ posted: number }>(`/api/prompts/series/${series.key}?summary=1`)
          if (posted > 0) {
            markWrapAnnouncementDone()
            return
          }
        } catch {
          return
        }
        if (cancelled || otherOverlayOpen()) return
      }
      markShownThisSession()
      setOpen(true)
      track('wrap_announcement_shown', { feature: 'curiosity_ask', registered: isRegistered, path: pathname })
    }, SHOW_DELAY_MS)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [sessionValidated, pathname, isRegistered])

  useEffect(() => {
    if (!open) return
    ctaRef.current?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [open, dismiss])

  if (!open) return null

  const onCta = () => {
    if (isRegistered) markWrapAnnouncementDone()
    else snooze()
    setOpen(false)
    track('wrap_announcement_clicked', { feature: 'curiosity_ask', registered: isRegistered })
  }

  return (
    <div
      data-app-overlay
      className="fixed inset-0 z-[1350] flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wrap-announcement-title"
        className="relative isolate w-full max-w-sm overflow-hidden rounded-3xl border border-[#F5C451]/30 text-white shadow-2xl"
        style={{ background: WRAP_BACKGROUND }}
      >
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
          <WrapFestiveBackdrop scale={0.5} animated />
        </div>
        <WrapConfettiBurst pieces={28} />
        <WrapRibbon />

        <button
          type="button"
          onClick={dismiss}
          aria-label="Close"
          className="absolute right-3 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 text-[#C8C8D2] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="p-6 pt-7">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em]" style={{ color: WRAP_GOLD }}>New · December only</p>
          <h2 id="wrap-announcement-title" className="mt-2 text-3xl font-semibold tracking-tight">{series.name}</h2>
          <p className="mt-1.5 text-sm text-[#E6E6EC]">Your year, told by the people who watch your status.</p>

          <ul className="mt-5 space-y-3">
            {POINTS.map((point) => (
              <li key={point.text} className="flex items-start gap-3 text-sm text-[#E6E6EC]">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5C451]/15" style={{ color: WRAP_GOLD }}>
                  <point.icon className="h-3.5 w-3.5" />
                </span>
                <span className="pt-1">{point.text}</span>
              </li>
            ))}
          </ul>

          <Link
            ref={ctaRef}
            href={isRegistered ? series.path : SIGNUP_HREF}
            onClick={onCta}
            className={`mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r text-sm font-semibold text-white ${WRAP_BUTTON_GRADIENT}`}
          >
            {isRegistered ? 'Start my 2026 Wrap' : 'Sign up to start my wrap'} <ArrowRight className="h-4 w-4" />
          </Link>
          <button type="button" onClick={dismiss} className="mt-2 h-10 w-full text-sm text-[#C8C8D2] hover:text-white">
            Maybe later
          </button>
          <p className="mt-1 text-center text-[11px] text-[#8F8FA3]">Free · Open until {formatSeriesDate(series.lastLaunchAt)}</p>
        </div>
      </div>
    </div>
  )
}
