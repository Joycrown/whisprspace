'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, Check, Loader2 } from 'lucide-react'
import BackButton from '@/components/navigation/BackButton'
import WrapDayComposer from '@/components/features/prompts/WrapDayComposer'
import WrapFinale from '@/components/features/prompts/WrapFinale'
import WrapHero from '@/components/features/prompts/WrapHero'
import { WRAP_BUTTON_GRADIENT, WRAP_GOLD, WRAP_PAGE_BACKGROUND, WRAP_ROW, WRAP_ROW_ACTIVE, WrapPanel } from '@/components/features/prompts/WrapFestive'
import { useUserStore } from '@/store/userStore'
import { promptApi } from '@/lib/prompts/api-client'
import { WRAP_2026, formatSeriesDate, getSeriesStepPrompt, isSeriesAvailable, isSeriesLaunchOpen, type PromptSeriesDay } from '@/lib/prompts/series'

const series = WRAP_2026

export default function WrapPage() {
  const router = useRouter()
  const { session, sessionValidated } = useUserStore()
  const [days, setDays] = useState<PromptSeriesDay[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeStep, setActiveStep] = useState<number | null>(null)

  const needsSignup = sessionValidated && (!session.user?.id || session.user.isAnonymous)

  useEffect(() => {
    if (needsSignup) router.replace(`/auth?force=1&view=signup&reason=prompt&redirect=${encodeURIComponent(`${series.path}${window.location.search}`)}`)
  }, [needsSignup, router])

  const loadDays = useCallback(async () => {
    try {
      const result = await promptApi<{ prompts: PromptSeriesDay[] }>(`/api/prompts/series/${series.key}`)
      setDays(result.prompts)
      return result.prompts
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load your wrap.')
      return null
    }
  }, [])

  useEffect(() => {
    if (!sessionValidated || needsSignup) return
    let active = true
    loadDays().then((loaded) => {
      if (!active) return
      setLoading(false)
      const requested = Number(new URLSearchParams(window.location.search).get('post'))
      if (!requested) return
      window.history.replaceState(null, '', series.path)
      if (loaded && isSeriesLaunchOpen(series) && series.steps.some((step) => step.step === requested) && !loaded.some((day) => day.series_step === requested)) {
        setActiveStep(requested)
      }
    })
    return () => { active = false }
  }, [sessionValidated, needsSignup, loadDays])

  if (!sessionValidated || needsSignup || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0A0A10]" style={{ background: WRAP_PAGE_BACKGROUND }}>
        <Loader2 className="h-6 w-6 animate-spin" style={{ color: WRAP_GOLD }} />
      </div>
    )
  }

  const launchOpen = isSeriesLaunchOpen(series)
  const nextStep = series.steps.find((step) => !days.some((day) => day.series_step === step.step)) ?? null

  return (
    <main className="min-h-screen bg-[#0A0A10] px-4 py-8 text-[#F2F2F6] md:py-12" style={{ background: WRAP_PAGE_BACKGROUND }}>
      <div className="mx-auto max-w-2xl">
        <BackButton fallbackHref="/curiosity-ask" className="mb-6 inline-flex items-center gap-1 text-sm text-[#8F8FA3] hover:text-white" iconClassName="h-4 w-4" />

        <WrapHero
          eyebrow="Curiosity Ask"
          badge={`${days.length} of ${series.steps.length} posted`}
          title={series.name}
          subtitle={`${series.steps.length} questions, one a day. Your people answer anonymously. At the end, you get your year, according to them.`}
          total={series.steps.length}
          current={launchOpen ? nextStep?.step ?? null : null}
          done={days.map((day) => day.series_step)}
        />

        {!isSeriesAvailable(series) ? (
          <WrapPanel className="p-6 text-sm text-[#C8C8D2]">The 2026 Wrap has ended. See you at the end of 2027.</WrapPanel>
        ) : (
          <>
            {error && <p className="mb-4 rounded-xl border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</p>}

            <WrapPanel className="p-5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">Your {series.steps.length} days</span>
                {nextStep && launchOpen && <span className="text-xs text-[#F5C451]">Up next: Day {nextStep.step}</span>}
              </div>

              <div className="mt-4 space-y-2">
                {series.steps.map((step) => {
                  const day = days.find((item) => item.series_step === step.step)
                  const question = day?.question ?? getSeriesStepPrompt(series, step.step)?.question ?? ''
                  const isLive = Boolean(day) && (!day!.expires_at || new Date(day!.expires_at).getTime() > Date.now())
                  const isNext = nextStep?.step === step.step
                  if (activeStep === step.step) {
                    return (
                      <WrapDayComposer
                        key={step.step}
                        series={series}
                        step={step.step}
                        isLast={series.steps.every((item) => item.step === step.step || days.some((posted) => posted.series_step === item.step))}
                        onPublished={() => { loadDays() }}
                        onClose={() => setActiveStep(null)}
                      />
                    )
                  }
                  return (
                    <div key={step.step} className={`flex items-center gap-3 rounded-xl border p-3 ${isNext && launchOpen ? WRAP_ROW_ACTIVE : WRAP_ROW}`}>
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${day ? 'bg-[#5DCAA5]/15 text-[#5DCAA5]' : 'border border-white/15 text-[#C8C8D2]'}`}>
                        {day ? <Check className="h-4 w-4" /> : step.step}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">Day {step.step} · {step.title}</p>
                        <p className="mt-0.5 truncate text-xs text-[#8F8FA3]">{day ? `${isLive ? 'Live' : 'Closed'} · ${day.response_count} answers · ${question}` : question}</p>
                      </div>
                      {day ? (
                        <Link href={`/curiosity-ask/${day.id}/manage`} className="inline-flex shrink-0 items-center gap-1 text-xs text-[#C4B5FD] hover:text-white">
                          View <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      ) : launchOpen ? (
                        <button
                          type="button"
                          onClick={() => setActiveStep(step.step)}
                          className={`shrink-0 rounded-lg px-3 py-2 text-xs font-medium ${isNext ? `bg-gradient-to-r text-white ${WRAP_BUTTON_GRADIENT}` : 'border border-white/15 text-[#E6E6EC] hover:border-[#F5C451]/40'}`}
                        >
                          Post Day {step.step}
                        </button>
                      ) : null}
                    </div>
                  )
                })}
              </div>

              <p className="mt-4 text-xs text-[#8F8FA3]">
                {launchOpen ? 'One a day works best: post it on your status and give people a day to answer. ' : 'Posting new days has closed. '}
                Your wrap answers are kept until {formatSeriesDate(series.keepUntil)}.
              </p>
            </WrapPanel>

            <div className="mt-6">
              {days.length ? (
                <WrapFinale series={series} days={days} />
              ) : (
                <WrapPanel className="p-6 text-center text-sm text-[#C8C8D2]">
                  Your wrap shows up here once you post Day 1 and star a few answers.
                </WrapPanel>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  )
}
