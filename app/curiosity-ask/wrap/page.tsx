'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, ChevronRight, Gift, Loader2, Minus, PenLine, Plus, RotateCcw } from 'lucide-react'
import BackButton from '@/components/navigation/BackButton'
import WrapDayComposer from '@/components/features/prompts/WrapDayComposer'
import WrapFinale from '@/components/features/prompts/WrapFinale'
import WrapHero from '@/components/features/prompts/WrapHero'
import { markWrapAnnouncementDone } from '@/components/features/prompts/WrapAnnouncementModal'
import { WRAP_BUTTON_GRADIENT, WRAP_GOLD, WRAP_PAGE_BACKGROUND, WRAP_ROW, WRAP_ROW_ACTIVE, WrapPanel } from '@/components/features/prompts/WrapFestive'
import { useUserStore } from '@/store/userStore'
import { promptApi } from '@/lib/prompts/api-client'
import { WRAP_2026, formatSeriesDate, getSeriesPlan, getSeriesStepPrompt, getSeriesTotal, isSeriesAvailable, isSeriesLaunchOpen, type PromptSeriesDay, type PromptSeriesStep } from '@/lib/prompts/series'
import { readWrapStorage, rememberRemovedDay, wrapStorageKey, writeWrapStorage, type WrapDayDraft } from '@/lib/prompts/wrap-plan'

const series = WRAP_2026
const storageKey = (userId: string, name: 'days' | 'plan') => wrapStorageKey(series, userId, name)

function LengthStepper({ value, min, disabled, onChange }: { value: number; min: number; disabled?: boolean; onChange: (total: number) => void }) {
  const stepClass = 'flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 text-white transition-colors hover:border-[#F5C451]/50 disabled:cursor-not-allowed disabled:opacity-30'
  return (
    <div className="flex items-center gap-2">
      <button type="button" aria-label="Fewer days" disabled={disabled || value <= min} onClick={() => onChange(value - 1)} className={stepClass}>
        <Minus className="h-4 w-4" />
      </button>
      <span className="min-w-[72px] text-center text-sm text-[#C8C8D2]" aria-live="polite">
        <span className="text-xl font-semibold text-white">{value}</span> days
      </span>
      <button type="button" aria-label="More days" disabled={disabled || value >= series.maxDays} onClick={() => onChange(value + 1)} className={stepClass}>
        <Plus className="h-4 w-4" />
      </button>
    </div>
  )
}

const isChoiceDay = (day: PromptSeriesDay) => day.response_format === 'choice' && Array.isArray(day.options)

const openLabel = (expiresAt: string | null) => {
  if (!expiresAt) return { text: 'Open', live: true }
  const ms = new Date(expiresAt).getTime() - Date.now()
  if (ms <= 0) return { text: 'Closed', live: false }
  const hours = Math.ceil(ms / 3_600_000)
  return { text: hours <= 48 ? `${hours}h left` : `${Math.ceil(hours / 24)} days left`, live: true }
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

interface HeroAction {
  label: string
  onClick?: () => void
  href?: string
}

export default function WrapPage() {
  const router = useRouter()
  const { session, sessionValidated } = useUserStore()
  const [days, setDays] = useState<PromptSeriesDay[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeStep, setActiveStep] = useState<number | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [repostingId, setRepostingId] = useState<string | null>(null)
  const [finaleOpen, setFinaleOpen] = useState(false)
  const [chosenTotal, setChosenTotal] = useState<number | null>(null)
  const [drafts, setDrafts] = useState<Record<number, WrapDayDraft>>({})
  const [lengthOpen, setLengthOpen] = useState(false)
  const [pendingTotal, setPendingTotal] = useState<number | null>(null)
  const [savingLength, setSavingLength] = useState(false)
  const [lengthError, setLengthError] = useState<string | null>(null)
  const userId = session.user?.id ?? null
  const finaleRef = useRef<HTMLDivElement>(null)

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
    if (!sessionValidated || needsSignup || !userId) return
    markWrapAnnouncementDone()
    const stored = readWrapStorage<number | null>(storageKey(userId, 'days'), null)
    setChosenTotal(stored)
    setDrafts(readWrapStorage<Record<number, WrapDayDraft>>(storageKey(userId, 'plan'), {}))
    let active = true
    loadDays().then((loaded) => {
      if (!active) return
      setLoading(false)
      const params = new URLSearchParams(window.location.search)
      const requested = Number(params.get('post'))
      const editStep = Number(params.get('edit'))
      if (!requested && !editStep) return
      window.history.replaceState(null, '', series.path)
      if (!loaded || !isSeriesLaunchOpen(series)) return
      if (editStep) {
        const day = loaded.find((item) => item.series_step === editStep)
        if (day && day.response_count === 0 && openLabel(day.expires_at).live) {
          setActiveStep(editStep)
          setEditingId(day.id)
        }
        return
      }
      const loadedTotal = getSeriesTotal(series, loaded, stored)
      if (requested >= 1 && requested <= loadedTotal && !loaded.some((day) => day.series_step === requested)) {
        setActiveStep(requested)
      }
    })
    return () => { active = false }
  }, [sessionValidated, needsSignup, userId, loadDays])

  if (!sessionValidated || needsSignup || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0A0A10]" style={{ background: WRAP_PAGE_BACKGROUND }}>
        <Loader2 className="h-6 w-6 animate-spin" style={{ color: WRAP_GOLD }} />
      </div>
    )
  }

  const launchOpen = isSeriesLaunchOpen(series)
  const total = getSeriesTotal(series, days, chosenTotal)
  const plan = getSeriesPlan(series, total)
  const lastPosted = days.reduce((max, day) => Math.max(max, day.series_step), 0)
  const nextStep = plan.find((step) => !days.some((day) => day.series_step === step.step)) ?? null
  const starredTotal = days.reduce((sum, day) => sum + day.starred.length, 0)
  const finaleReady = days.some((day) => day.starred.length > 0 || isChoiceDay(day))
  const firstToStar = days.find((day) => day.response_count > 0 && day.starred.length === 0 && !isChoiceDay(day)) ?? null
  const minTotal = Math.max(series.minDays, lastPosted)

  const suggestionFor = (step: number) => getSeriesStepPrompt(series, step)?.question ?? null
  const titleFor = (step: PromptSeriesStep, question?: string | null) =>
    !question || question === suggestionFor(step.step) ? step.title : null

  const openFinale = () => {
    setFinaleOpen(true)
    window.setTimeout(() => finaleRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  const changeTotal = async (next: number) => {
    setLengthError(null)
    if (next === total) {
      setLengthOpen(false)
      return
    }
    if (activeStep && activeStep > next) setActiveStep(null)
    if (!days.length) {
      setChosenTotal(next)
      if (userId) writeWrapStorage(storageKey(userId, 'days'), next)
      setLengthOpen(false)
      return
    }
    setSavingLength(true)
    try {
      await promptApi(`/api/prompts/series/${series.key}`, { method: 'PATCH', body: JSON.stringify({ total: next }) })
      setDays((current) => current.map((day) => ({ ...day, series_total: next })))
      setLengthOpen(false)
    } catch (cause) {
      setLengthError(cause instanceof Error ? cause.message : 'Unable to change your wrap.')
    } finally {
      setSavingLength(false)
    }
  }

  const saveDraft = (step: number, draft: WrapDayDraft | null) => {
    if (!userId) return
    const next = { ...drafts }
    if (draft) next[step] = draft
    else delete next[step]
    setDrafts(next)
    writeWrapStorage(storageKey(userId, 'plan'), next)
  }

  const openComposer = (step: number, dayId: string | null = null) => {
    setActiveStep(step)
    setEditingId(dayId)
  }

  const closeComposer = () => {
    setActiveStep(null)
    setEditingId(null)
  }

  const afterRemove = (day: PromptSeriesDay) => {
    if (userId) {
      rememberRemovedDay(series, userId, day)
      setChosenTotal(readWrapStorage<number | null>(storageKey(userId, 'days'), null))
      setDrafts(readWrapStorage<Record<number, WrapDayDraft>>(storageKey(userId, 'plan'), {}))
    }
    setDays((current) => current.filter((item) => item.id !== day.id))
    closeComposer()
    loadDays()
  }

  const repostDay = async (day: PromptSeriesDay) => {
    setError(null)
    setRepostingId(day.id)
    try {
      await promptApi(`/api/prompts/${day.id}/series-day`, { method: 'DELETE' })
      afterRemove(day)
      openComposer(day.series_step)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to post this day again.')
    } finally {
      setRepostingId(null)
    }
  }

  const starAction: HeroAction | null = firstToStar ? { label: `Star Day ${firstToStar.series_step} answers`, href: `/curiosity-ask/${firstToStar.id}/manage` } : null
  const buildAction: HeroAction = { label: 'Build my wrap', onClick: openFinale }
  const primary: HeroAction | null = launchOpen && nextStep
    ? { label: `Post Day ${nextStep.step}`, onClick: () => openComposer(nextStep.step) }
    : finaleReady ? buildAction : starAction
  const secondary: HeroAction | null = launchOpen && nextStep ? (finaleReady ? buildAction : starAction) : finaleReady ? starAction : null

  const renderAction = (action: HeroAction, className: string, icon = false) => {
    const content = <>{action.label}{icon && <ArrowRight className="h-4 w-4" />}</>
    return action.href
      ? <Link href={action.href} className={className}>{content}</Link>
      : <button type="button" onClick={action.onClick} className={className}>{content}</button>
  }

  const progressLabel = launchOpen
    ? `${days.length} of ${total} posted · Post by ${formatSeriesDate(series.lastLaunchAt)}`
    : `Posting closed · Kept until ${formatSeriesDate(series.keepUntil)}`

  return (
    <main className="min-h-screen bg-[#0A0A10] px-4 py-8 text-[#F2F2F6] md:py-12" style={{ background: WRAP_PAGE_BACKGROUND }}>
      <div className="mx-auto max-w-2xl">
        <BackButton fallbackHref="/curiosity-ask" className="mb-6 inline-flex items-center gap-1 text-sm text-[#8F8FA3] hover:text-white" iconClassName="h-4 w-4" />

        <WrapHero
          title={series.name}
          subtitle="Your year, told by your people. One question a day, answered anonymously."
          total={total}
          current={launchOpen ? nextStep?.step ?? null : null}
          done={days.map((day) => day.series_step)}
          progressLabel={progressLabel}
        >
          {isSeriesAvailable(series) && (
            <>
              {launchOpen && !days.length && (
                <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="text-sm font-medium text-white">How many days?</span>
                  <LengthStepper value={total} min={series.minDays} onChange={changeTotal} />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                {primary
                  ? renderAction(primary, `inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r px-5 text-sm font-semibold text-white ${WRAP_BUTTON_GRADIENT}`, true)
                  : <p className="text-sm text-[#C8C8D2]">Waiting for answers. Open a day below to share it again.</p>}
                {secondary && renderAction(secondary, 'text-sm font-medium hover:text-white text-[#F5C451]')}
              </div>
            </>
          )}
        </WrapHero>

        {!isSeriesAvailable(series) ? (
          <WrapPanel className="p-6 text-sm text-[#C8C8D2]">The 2026 Wrap has ended. See you at the end of 2027.</WrapPanel>
        ) : (
          <div className="space-y-5">
            {error && <p className="rounded-xl border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</p>}

            <WrapPanel className="p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold">Your days</h2>
                {launchOpen && days.length > 0 && (
                  <button
                    type="button"
                    onClick={() => { setLengthOpen((open) => !open); setPendingTotal(total); setLengthError(null) }}
                    className="text-xs font-medium hover:text-white"
                    style={{ color: WRAP_GOLD }}
                  >
                    {lengthOpen ? 'Cancel' : 'Change length'}
                  </button>
                )}
              </div>

              {lengthOpen && (
                <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <LengthStepper value={pendingTotal ?? total} min={minTotal} disabled={savingLength} onChange={setPendingTotal} />
                    <button
                      type="button"
                      disabled={savingLength || (pendingTotal ?? total) === total}
                      onClick={() => changeTotal(pendingTotal ?? total)}
                      className={`inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-gradient-to-r px-4 text-sm font-semibold text-white disabled:opacity-40 ${WRAP_BUTTON_GRADIENT}`}
                    >
                      {savingLength && <Loader2 className="h-4 w-4 animate-spin" />} Save
                    </button>
                  </div>
                  {lastPosted > series.minDays && <p className="mt-2 text-xs text-[#8F8FA3]">You’ve posted up to Day {lastPosted}, so it can’t be shorter than that.</p>}
                  {lengthError && <p className="mt-2 text-xs text-red-300">{lengthError}</p>}
                </div>
              )}

              <div className="mt-4 space-y-2">
                {plan.map((step) => {
                  if (activeStep === step.step) {
                    const editing = editingId ? days.find((item) => item.id === editingId) ?? null : null
                    return (
                      <WrapDayComposer
                        key={`${step.step}-${editingId ?? 'new'}`}
                        series={series}
                        step={step.step}
                        total={total}
                        isLast={plan.every((item) => item.step === step.step || days.some((posted) => posted.series_step === item.step))}
                        draft={drafts[step.step] ?? null}
                        existing={editing}
                        onSaveDraft={(draft) => saveDraft(step.step, draft)}
                        onPublished={() => { loadDays() }}
                        onRemoved={editing ? () => afterRemove(editing) : undefined}
                        onClose={closeComposer}
                      />
                    )
                  }

                  const day = days.find((item) => item.series_step === step.step)

                  if (day) {
                    const status = openLabel(day.expires_at)
                    const starred = day.starred.length
                    const needsStar = day.response_count > 0 && starred === 0 && !isChoiceDay(day)
                    const canChange = launchOpen && day.response_count === 0
                    const reposting = repostingId === day.id
                    return (
                      <div key={step.step} className={`flex items-center gap-3 rounded-xl border p-3 transition-colors hover:border-[#F5C451]/40 ${WRAP_ROW}`}>
                        <Link href={`/curiosity-ask/${day.id}/manage`} className="flex min-w-0 flex-1 items-center gap-3">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#5DCAA5]/15 text-[#5DCAA5]"><Check className="h-3.5 w-3.5" /></span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">Day {step.step} · {titleFor(step, day.question) ?? day.question}</p>
                            <p className="mt-0.5 text-xs text-[#8F8FA3]">
                              <span className={status.live ? 'text-[#5DCAA5]' : undefined}>{status.text}</span>
                              {' · '}{canChange && !status.live ? 'no answers' : plural(day.response_count, 'answer')}
                              {starred > 0 && <span style={{ color: WRAP_GOLD }}> · {starred} starred</span>}
                              {needsStar && <span className="text-[#FCA46A]"> · star your favourites</span>}
                            </p>
                          </div>
                          {!canChange && <ChevronRight className="h-4 w-4 shrink-0 text-[#5C5C6E]" />}
                        </Link>
                        {canChange && (
                          <button
                            type="button"
                            disabled={reposting}
                            onClick={() => (status.live ? openComposer(step.step, day.id) : repostDay(day))}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-[#E6E6EC] hover:border-[#F5C451]/40 disabled:opacity-50"
                          >
                            {reposting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : status.live ? <PenLine className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
                            {status.live ? 'Edit' : 'Post again'}
                          </button>
                        )}
                      </div>
                    )
                  }

                  const isNext = launchOpen && nextStep?.step === step.step
                  const draft = drafts[step.step]
                  const question = draft?.question ?? suggestionFor(step.step)
                  const title = titleFor(step, draft?.question)
                  return (
                    <div key={step.step} className={`flex items-center gap-3 rounded-xl border p-3 ${isNext ? WRAP_ROW_ACTIVE : WRAP_ROW}`}>
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 text-xs font-semibold text-[#C8C8D2]">{step.step}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          Day {step.step}{title ? ` · ${title}` : ''}
                          {draft && <span className="ml-2 text-[11px] font-normal" style={{ color: WRAP_GOLD }}>Your question</span>}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#8F8FA3]">{question ?? 'Pick or write a question'}</p>
                      </div>
                      {launchOpen ? (
                        <button
                          type="button"
                          onClick={() => openComposer(step.step)}
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium ${isNext ? `bg-gradient-to-r text-white ${WRAP_BUTTON_GRADIENT}` : 'border border-white/15 text-[#E6E6EC] hover:border-[#F5C451]/40'}`}
                        >
                          {isNext ? 'Post' : <><PenLine className="h-3.5 w-3.5" /> Edit</>}
                        </button>
                      ) : (
                        <span className="shrink-0 text-xs text-[#5C5C6E]">Closed</span>
                      )}
                    </div>
                  )
                })}
              </div>

              {launchOpen && total < series.maxDays && (
                <button
                  type="button"
                  disabled={savingLength}
                  onClick={() => changeTotal(total + 1)}
                  className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 text-sm text-[#C8C8D2] hover:border-[#F5C451]/50 hover:text-white disabled:opacity-50"
                >
                  {savingLength ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add a day
                </button>
              )}
              {lengthError && !lengthOpen && <p className="mt-2 text-center text-xs text-red-300">{lengthError}</p>}
            </WrapPanel>

            <div ref={finaleRef} className="scroll-mt-4">
              <WrapPanel className="p-5">
                <div className="flex items-center gap-3">
                  <Gift className="h-5 w-5 shrink-0" style={{ color: finaleReady ? WRAP_GOLD : '#5C5C6E' }} />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-semibold">Your wrap</h2>
                    <p className="mt-0.5 text-sm text-[#8F8FA3]">
                      {finaleReady
                        ? `${starredTotal ? `${plural(starredTotal, 'starred answer')} ready. ` : ''}Turn them into a carousel to share.`
                        : 'Star answers you love and they’ll show up here.'}
                    </p>
                  </div>
                  {finaleReady && (
                    <button type="button" onClick={() => (finaleOpen ? setFinaleOpen(false) : openFinale())} className="shrink-0 text-sm font-medium hover:text-white" style={{ color: WRAP_GOLD }}>
                      {finaleOpen ? 'Hide' : 'Build'}
                    </button>
                  )}
                </div>
              </WrapPanel>
              {finaleReady && finaleOpen && (
                <div className="mt-4">
                  <WrapFinale series={series} days={days} />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
