'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, ChevronDown, Gift, Loader2, Minus, PenLine, Plus, Send, Share2, Star } from 'lucide-react'
import BackButton from '@/components/navigation/BackButton'
import WrapDayComposer, { type WrapDayDraft } from '@/components/features/prompts/WrapDayComposer'
import WrapFinale from '@/components/features/prompts/WrapFinale'
import WrapHero from '@/components/features/prompts/WrapHero'
import { markWrapAnnouncementDone } from '@/components/features/prompts/WrapAnnouncementModal'
import { WRAP_BUTTON_GRADIENT, WRAP_GOLD, WRAP_PAGE_BACKGROUND, WRAP_ROW, WRAP_ROW_ACTIVE, WrapPanel } from '@/components/features/prompts/WrapFestive'
import { useUserStore } from '@/store/userStore'
import { promptApi } from '@/lib/prompts/api-client'
import { buildPromptPath } from '@/lib/prompts/prompt-url'
import { WRAP_2026, formatSeriesDate, getSeriesPlan, getSeriesStepPrompt, getSeriesTotal, isSeriesAvailable, isSeriesLaunchOpen, type PromptSeriesDay, type PromptSeriesStep } from '@/lib/prompts/series'

const series = WRAP_2026
const storageKey = (userId: string, name: 'days' | 'plan') => `whispr_${series.key}_${name}:${userId}`

const readStorage = <T,>(key: string, fallback: T): T => {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

const writeStorage = (key: string, value: unknown) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

function LengthStepper({ value, min, disabled, onChange }: { value: number; min: number; disabled?: boolean; onChange: (total: number) => void }) {
  const stepClass = 'flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 text-white transition-colors hover:border-[#F5C451]/50 disabled:cursor-not-allowed disabled:opacity-30'
  return (
    <div className="flex items-center gap-3">
      <button type="button" aria-label="Fewer days" disabled={disabled || value <= min} onClick={() => onChange(value - 1)} className={stepClass}>
        <Minus className="h-4 w-4" />
      </button>
      <div className="min-w-[92px] text-center" aria-live="polite">
        <span className="text-2xl font-semibold text-white">{value}</span>
        <span className="ml-1.5 text-sm text-[#C8C8D2]">days</span>
      </div>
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
  return { text: hours <= 48 ? `Open · ${hours}h left` : `Open · ${Math.ceil(hours / 24)} days left`, live: true }
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

interface NextAction {
  title: string
  body: string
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
  const [finaleOpen, setFinaleOpen] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [chosenTotal, setChosenTotal] = useState<number | null>(null)
  const [drafts, setDrafts] = useState<Record<number, WrapDayDraft>>({})
  const [lengthOpen, setLengthOpen] = useState(false)
  const [pendingTotal, setPendingTotal] = useState<number | null>(null)
  const [savingLength, setSavingLength] = useState(false)
  const [lengthError, setLengthError] = useState<string | null>(null)
  const userId = session.user?.id ?? null
  const daysRef = useRef<HTMLDivElement>(null)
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
    const stored = readStorage<number | null>(storageKey(userId, 'days'), null)
    setChosenTotal(stored)
    setDrafts(readStorage<Record<number, WrapDayDraft>>(storageKey(userId, 'plan'), {}))
    let active = true
    loadDays().then((loaded) => {
      if (!active) return
      setLoading(false)
      const requested = Number(new URLSearchParams(window.location.search).get('post'))
      if (!requested) return
      window.history.replaceState(null, '', series.path)
      const loadedTotal = getSeriesTotal(series, loaded ?? [], stored)
      if (loaded && isSeriesLaunchOpen(series) && requested >= 1 && requested <= loadedTotal && !loaded.some((day) => day.series_step === requested)) {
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
  const answersTotal = days.reduce((total, day) => total + day.response_count, 0)
  const starredTotal = days.reduce((total, day) => total + day.starred.length, 0)
  const finaleReady = days.some((day) => day.starred.length > 0 || isChoiceDay(day))
  const needsStars = days.filter((day) => day.response_count > 0 && day.starred.length === 0 && !isChoiceDay(day))
  const latest = [...days].sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null

  const scrollTo = (ref: React.RefObject<HTMLDivElement | null>) => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  const openFinale = () => {
    setFinaleOpen(true)
    window.setTimeout(() => scrollTo(finaleRef), 50)
  }

  const minTotal = Math.max(series.minDays, lastPosted)
  const suggestionFor = (step: number) => getSeriesStepPrompt(series, step)?.question ?? null
  const titleFor = (step: PromptSeriesStep, question?: string | null) =>
    !question || question === suggestionFor(step.step) ? step.title : null

  const changeTotal = async (next: number) => {
    setLengthError(null)
    if (next === total) {
      setLengthOpen(false)
      return
    }
    if (activeStep && activeStep > next) setActiveStep(null)
    if (!days.length) {
      setChosenTotal(next)
      if (userId) writeStorage(storageKey(userId, 'days'), next)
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
    writeStorage(storageKey(userId, 'plan'), next)
  }

  const shareDay = async (day: PromptSeriesDay) => {
    const url = `${window.location.origin}${buildPromptPath({ id: day.id, question: day.question })}`
    const text = `Day ${day.series_step} of my 2026 Wrap. Answer anonymously: "${day.question}"`
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ text, url })
        return
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
      }
    }
    await navigator.clipboard.writeText(`${text} ${url}`).catch(() => {})
    setCopiedId(day.id)
    window.setTimeout(() => setCopiedId(null), 1800)
  }

  const nextAction: NextAction = (() => {
    if (launchOpen && nextStep) {
      const nextTitle = titleFor(nextStep, drafts[nextStep.step]?.question)
      if (!days.length) {
        return {
          title: `Start with Day 1${nextTitle ? `: ${nextTitle}` : ''}`,
          body: 'Set how many days your wrap runs, then post Day 1 on your status. Your people answer anonymously, and only you see the answers.',
          label: 'Post Day 1',
          onClick: () => setActiveStep(nextStep.step),
        }
      }
      const progress = latest ? `Day ${latest.series_step} has ${plural(latest.response_count, 'answer')} so far. ` : ''
      return {
        title: `Post Day ${nextStep.step}${nextTitle ? `: ${nextTitle}` : ''}`,
        body: `${progress}${needsStars.length ? 'Star your favourite answers as they come in. ' : ''}One a day works best.`,
        label: `Post Day ${nextStep.step}`,
        onClick: () => setActiveStep(nextStep.step),
      }
    }
    if (!finaleReady) {
      if (!answersTotal) {
        return {
          title: 'Waiting for answers',
          body: 'Share your days on your status again so more people can answer.',
          label: 'Share my days',
          onClick: () => scrollTo(daysRef),
        }
      }
      const first = needsStars[0]
      return {
        title: 'Star your favourite answers',
        body: `You have ${plural(answersTotal, 'answer')}. Star the ones you want in your wrap.`,
        label: first ? `Star Day ${first.series_step} answers` : 'See my days',
        ...(first ? { href: `/curiosity-ask/${first.id}/manage` } : { onClick: () => scrollTo(daysRef) }),
      }
    }
    return {
      title: 'Build your wrap',
      body: `${plural(starredTotal, 'starred answer')} ready. Pick one for each day, add your comment, then share it.`,
      label: 'Build my wrap',
      onClick: openFinale,
    }
  })()

  const flowSteps = [
    { icon: Send, label: 'Post your days', detail: `${days.length} of ${total} posted`, done: days.length >= total, onClick: () => scrollTo(daysRef) },
    { icon: Star, label: 'Star answers', detail: `${plural(starredTotal, 'starred')}`.replace('starreds', 'starred'), done: starredTotal > 0, onClick: () => scrollTo(daysRef) },
    { icon: Gift, label: 'Share your wrap', detail: finaleReady ? 'Ready to build' : 'Unlocks with stars', done: false, onClick: () => (finaleReady ? openFinale() : scrollTo(finaleRef)) },
  ]

  const actionClass = `inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r px-5 text-sm font-semibold text-white ${WRAP_BUTTON_GRADIENT}`

  return (
    <main className="min-h-screen bg-[#0A0A10] px-4 py-8 text-[#F2F2F6] md:py-12" style={{ background: WRAP_PAGE_BACKGROUND }}>
      <div className="mx-auto max-w-2xl">
        <BackButton fallbackHref="/curiosity-ask" className="mb-6 inline-flex items-center gap-1 text-sm text-[#8F8FA3] hover:text-white" iconClassName="h-4 w-4" />

        <WrapHero
          eyebrow="Curiosity Ask · December only"
          badge={`${days.length} of ${total} posted`}
          title={series.name}
          subtitle={`Your year, told by your people. One question a day for ${total} days, answered anonymously.`}
          total={total}
          current={launchOpen ? nextStep?.step ?? null : null}
          done={days.map((day) => day.series_step)}
          note={launchOpen ? `Free · Post your days by ${formatSeriesDate(series.lastLaunchAt)} · Answers kept until ${formatSeriesDate(series.keepUntil)}` : `Posting has closed · Answers kept until ${formatSeriesDate(series.keepUntil)}`}
        />

        {!isSeriesAvailable(series) ? (
          <WrapPanel className="p-6 text-sm text-[#C8C8D2]">The 2026 Wrap has ended. See you at the end of 2027.</WrapPanel>
        ) : (
          <div className="space-y-5">
            {error && <p className="rounded-xl border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</p>}

            <WrapPanel className="p-5 md:p-6" scale={0.5} density="full">
              <p className="text-xs font-semibold uppercase tracking-[0.17em]" style={{ color: WRAP_GOLD }}>What to do now</p>
              <h2 className="mt-1.5 text-xl font-semibold text-white">{nextAction.title}</h2>
              <p className="mt-1 text-sm text-[#C8C8D2]">{nextAction.body}</p>
              {launchOpen && !days.length && (
                <div className="mt-5 rounded-xl border border-white/10 bg-black/20 p-4">
                  <p className="mb-3 text-sm font-medium text-white">How many days will your wrap run?</p>
                  <LengthStepper value={total} min={series.minDays} onChange={changeTotal} />
                  <p className="mt-3 text-xs text-[#8F8FA3]">
                    {total === series.defaultDays ? '5 is the default. ' : ''}Add days if you want more. Below, you can pick or write the question for each day.
                  </p>
                </div>
              )}
              <div className="mt-5">
                {nextAction.href ? (
                  <Link href={nextAction.href} className={actionClass}>{nextAction.label} <ArrowRight className="h-4 w-4" /></Link>
                ) : (
                  <button type="button" onClick={nextAction.onClick} className={actionClass}>{nextAction.label} <ArrowRight className="h-4 w-4" /></button>
                )}
              </div>
            </WrapPanel>

            <div className="grid grid-cols-3 gap-2">
              {flowSteps.map((step, index) => (
                <button
                  key={step.label}
                  type="button"
                  onClick={step.onClick}
                  className={`rounded-xl border p-3 text-left transition-colors hover:border-[#F5C451]/40 ${step.done ? 'border-[#5DCAA5]/30 bg-[#5DCAA5]/[0.06]' : WRAP_ROW}`}
                >
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: step.done ? '#5DCAA5' : WRAP_GOLD }}>
                    {step.done ? <Check className="h-3.5 w-3.5" /> : <step.icon className="h-3.5 w-3.5" />} Step {index + 1}
                  </span>
                  <span className="mt-1 block text-sm font-medium text-white">{step.label}</span>
                  <span className="mt-0.5 block text-[11px] text-[#C8C8D2]">{step.detail}</span>
                </button>
              ))}
            </div>

            <div ref={daysRef} className="scroll-mt-4">
              <WrapPanel className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-semibold">Your {total} days</h2>
                  <span className="flex items-center gap-3 text-xs">
                    <span className="text-[#C8C8D2]">{days.length} of {total} posted</span>
                    {launchOpen && days.length > 0 && (
                      <button
                        type="button"
                        onClick={() => { setLengthOpen((open) => !open); setPendingTotal(total); setLengthError(null) }}
                        className="font-medium hover:text-white"
                        style={{ color: WRAP_GOLD }}
                      >
                        {lengthOpen ? 'Cancel' : 'Change length'}
                      </button>
                    )}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#8F8FA3]">Pick or write each day’s question, post it on your status, then star the answers you love.</p>

                {lengthOpen && (
                  <div className="mt-4 rounded-xl border border-white/10 bg-black/20 p-4">
                    <p className="mb-3 text-sm font-medium text-white">How many days will your wrap run?</p>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <LengthStepper value={pendingTotal ?? total} min={minTotal} disabled={savingLength} onChange={setPendingTotal} />
                      <button
                        type="button"
                        disabled={savingLength || (pendingTotal ?? total) === total}
                        onClick={() => changeTotal(pendingTotal ?? total)}
                        className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r px-5 text-sm font-semibold text-white disabled:opacity-40 ${WRAP_BUTTON_GRADIENT}`}
                      >
                        {savingLength && <Loader2 className="h-4 w-4 animate-spin" />} Save
                      </button>
                    </div>
                    <p className="mt-3 text-xs text-[#8F8FA3]">
                      {lastPosted > series.minDays ? `You’ve posted up to Day ${lastPosted}, so your wrap can’t be shorter than that. ` : ''}Up to {series.maxDays} days.
                    </p>
                    {lengthError && <p className="mt-2 text-xs text-red-300">{lengthError}</p>}
                  </div>
                )}

                <div className="mt-4 space-y-2">
                  {plan.map((step) => {
                    if (activeStep === step.step) {
                      return (
                        <WrapDayComposer
                          key={step.step}
                          series={series}
                          step={step.step}
                          total={total}
                          isLast={plan.every((item) => item.step === step.step || days.some((posted) => posted.series_step === item.step))}
                          draft={drafts[step.step] ?? null}
                          onSaveDraft={(draft) => saveDraft(step.step, draft)}
                          onPublished={() => { loadDays() }}
                          onClose={() => setActiveStep(null)}
                        />
                      )
                    }

                    const day = days.find((item) => item.series_step === step.step)
                    const isNext = nextStep?.step === step.step && launchOpen

                    if (!day) {
                      const draft = drafts[step.step]
                      const question = draft?.question ?? suggestionFor(step.step)
                      const title = titleFor(step, draft?.question)
                      return (
                        <div key={step.step} className={`flex items-center gap-3 rounded-xl border p-3 ${isNext ? WRAP_ROW_ACTIVE : WRAP_ROW}`}>
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 text-xs font-semibold text-[#C8C8D2]">{step.step}</span>
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                              Day {step.step}{title ? ` · ${title}` : ''}
                              {draft && <span className="rounded-full bg-[#F5C451]/15 px-2 py-0.5 text-[10px] font-medium" style={{ color: WRAP_GOLD }}>Your question</span>}
                            </p>
                            <p className={`mt-0.5 line-clamp-2 text-xs ${draft ? 'text-[#C8C8D2]' : 'text-[#8F8FA3]'}`}>
                              {question ?? 'No question yet. Pick one or write your own.'}
                            </p>
                          </div>
                          {launchOpen ? (
                            <button
                              type="button"
                              onClick={() => setActiveStep(step.step)}
                              className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium ${isNext ? `bg-gradient-to-r text-white ${WRAP_BUTTON_GRADIENT}` : 'border border-white/15 text-[#E6E6EC] hover:border-[#F5C451]/40'}`}
                            >
                              {isNext ? `Post Day ${step.step}` : <><PenLine className="h-3.5 w-3.5" /> {question ? 'Edit' : 'Pick question'}</>}
                            </button>
                          ) : (
                            <span className="shrink-0 text-xs text-[#5C5C6E]">Closed</span>
                          )}
                        </div>
                      )
                    }

                    const status = openLabel(day.expires_at)
                    const starred = day.starred.length
                    const postedTitle = titleFor(step, day.question)
                    return (
                      <div key={step.step} className={`rounded-xl border p-3 ${WRAP_ROW}`}>
                        <div className="flex items-start gap-3">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#5DCAA5]/15 text-[#5DCAA5]"><Check className="h-4 w-4" /></span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium">Day {step.step}{postedTitle ? ` · ${postedTitle}` : ''}</p>
                            <p className="mt-0.5 line-clamp-2 text-xs text-[#C8C8D2]">{day.question}</p>
                            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                              <span className={`rounded-full px-2 py-0.5 ${status.live ? 'bg-[#5DCAA5]/15 text-[#5DCAA5]' : 'bg-white/10 text-[#C8C8D2]'}`}>{status.text}</span>
                              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[#E6E6EC]">{plural(day.response_count, 'answer')}</span>
                              {starred > 0 ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C451]/15 px-2 py-0.5" style={{ color: WRAP_GOLD }}><Star className="h-3 w-3" fill="currentColor" /> {starred} starred</span>
                              ) : day.response_count > 0 && !isChoiceDay(day) ? (
                                <span className="rounded-full bg-[#F97316]/15 px-2 py-0.5 text-[#FCA46A]">Star your favourites</span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <button type="button" onClick={() => shareDay(day)} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-white/15 text-xs font-medium text-[#E6E6EC] hover:border-[#F5C451]/40">
                            <Share2 className="h-3.5 w-3.5" /> {copiedId === day.id ? 'Link copied' : 'Share again'}
                          </button>
                          <Link href={`/curiosity-ask/${day.id}/manage`} className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[#F5C451]/30 text-xs font-medium hover:border-[#F5C451]/60" style={{ color: WRAP_GOLD }}>
                            <Star className="h-3.5 w-3.5" /> Answers &amp; stars
                          </Link>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {launchOpen && total < series.maxDays && (
                  <button
                    type="button"
                    disabled={savingLength}
                    onClick={() => changeTotal(total + 1)}
                    className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#F5C451]/40 text-sm font-medium hover:border-[#F5C451]/70 hover:bg-[#F5C451]/[0.05] disabled:opacity-50"
                    style={{ color: WRAP_GOLD }}
                  >
                    {savingLength ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add a day
                  </button>
                )}
                {lengthError && !lengthOpen && <p className="mt-2 text-center text-xs text-red-300">{lengthError}</p>}
              </WrapPanel>
            </div>

            <div ref={finaleRef} className="scroll-mt-4">
              <WrapPanel className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold">Your wrap</h2>
                    <p className="mt-1 text-sm text-[#C8C8D2]">
                      {finaleReady
                        ? `A carousel of your year: one answer per day, your comment on each, ready for your status. ${plural(starredTotal, 'starred answer')} so far.`
                        : 'Unlocks when you star your first answer. Open a posted day, tap the star on the answers you love, and they’ll show up here.'}
                    </p>
                  </div>
                  <Gift className="h-5 w-5 shrink-0" style={{ color: WRAP_GOLD }} />
                </div>
                {finaleReady && (
                  <button type="button" onClick={() => (finaleOpen ? setFinaleOpen(false) : openFinale())} className={`mt-4 ${actionClass}`}>
                    {finaleOpen ? 'Hide the builder' : 'Build my wrap'} <ChevronDown className={`h-4 w-4 transition-transform ${finaleOpen ? 'rotate-180' : ''}`} />
                  </button>
                )}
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
