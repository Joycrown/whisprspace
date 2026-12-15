'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Copy, Loader2, Plus, Share2, Shuffle, Star, Trash2, X } from 'lucide-react'
import posthog from 'posthog-js'
import { PROMPT_LIBRARY } from '@/lib/prompts/library'
import { promptApi } from '@/lib/prompts/api-client'
import { PROMPT_DURATIONS, type Prompt, type PromptDuration, type PromptResponseFormat } from '@/lib/prompts/types'
import { getSeriesLibrary, getSeriesStep, getSeriesStepPrompt, type PromptSeries, type PromptSeriesDay } from '@/lib/prompts/series'
import { buildPromptPath } from '@/lib/prompts/prompt-url'
import { draftFromDay, type WrapDayDraft } from '@/lib/prompts/wrap-plan'
import { useShareLink } from '@/lib/hooks/useShareLink'
import { useUserStore } from '@/store/userStore'
import { ShareDropdown } from '@/components/features/inbox/ShareDropdown'
import PromptShareCard from './PromptShareCard'
import { WRAP_BUTTON_GRADIENT, WRAP_GOLD, WrapConfettiBurst } from './WrapFestive'

const durationLabels: Record<PromptDuration, string> = { '24h': '24 hours', '48h': '48 hours', '7d': '7 days' }
const MIN_OPTIONS = 2
const MAX_OPTIONS = 5
const SWAP_PAGE_SIZE = 5

interface WrapDayComposerProps {
  series: PromptSeries
  step: number
  total: number
  isLast: boolean
  draft?: WrapDayDraft | null
  existing?: PromptSeriesDay | null
  onSaveDraft: (draft: WrapDayDraft | null) => void
  onPublished: () => void
  onRemoved?: () => void
  onClose: () => void
}

type PublishedDay = Pick<Prompt, 'id' | 'question' | 'expires_at'>

const snapshot = (value: WrapDayDraft) => {
  const isChoice = value.responseFormat === 'choice'
  return JSON.stringify([value.question.trim(), value.libraryKey, value.responseFormat, isChoice ? value.options.map((option) => option.trim()) : [], isChoice ? value.correctOptionIndex : 0])
}

export default function WrapDayComposer({ series, step, total, isLast, draft, existing, onSaveDraft, onPublished, onRemoved, onClose }: WrapDayComposerProps) {
  const isPremium = Boolean(useUserStore((state) => state.session.user?.isPremium))
  const stepInfo = getSeriesStep(series, step)
  const suggested = getSeriesStepPrompt(series, step)
  const isEditing = Boolean(existing)
  const initial: WrapDayDraft | null = existing ? draftFromDay(existing) : draft ?? (suggested
    ? {
        question: suggested.question,
        libraryKey: suggested.key,
        responseFormat: suggested.responseFormat === 'choice' ? 'choice' : 'text',
        options: suggested.options ? [...suggested.options] : ['', ''],
        correctOptionIndex: suggested.correctOptionIndex ?? 0,
      }
    : null)
  const [question, setQuestion] = useState(initial?.question ?? '')
  const [libraryKey, setLibraryKey] = useState<string | null>(initial?.libraryKey ?? null)
  const [responseFormat, setResponseFormat] = useState<PromptResponseFormat>(initial?.responseFormat ?? 'text')
  const [options, setOptions] = useState<string[]>(initial?.options.length ? [...initial.options] : ['', ''])
  const [correctOptionIndex, setCorrectOptionIndex] = useState(initial?.correctOptionIndex ?? 0)
  const [mode, setMode] = useState<'private' | 'open'>('private')
  const [duration, setDuration] = useState<PromptDuration>('48h')
  const [showSwap, setShowSwap] = useState(!initial)
  const [swapPage, setSwapPage] = useState(0)
  const [showSettings, setShowSettings] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<PublishedDay | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [isRemoving, setIsRemoving] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const questionRef = useRef<HTMLTextAreaElement>(null)
  const shareButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const swapItems = useMemo(() => {
    const items = getSeriesLibrary(series)
    return suggested ? [suggested, ...items.filter((item) => item.key !== suggested.key)] : items
  }, [series, suggested])
  const swapPageCount = Math.max(1, Math.ceil(swapItems.length / SWAP_PAGE_SIZE))
  const visibleSwapItems = swapItems.slice(swapPage * SWAP_PAGE_SIZE, (swapPage + 1) * SWAP_PAGE_SIZE)

  const promptUrl = created && typeof window !== 'undefined'
    ? `${window.location.origin}${buildPromptPath({ id: created.id, question: created.question })}`
    : ''
  const share = useShareLink({
    link: promptUrl,
    shareText: created ? `Day ${step} of my 2026 Wrap. Answer anonymously: "${created.question}"` : 'Answer this anonymously on WhisprSpace.',
    downloadName: `my-2026-wrap-day-${step}`,
  })

  const choose = (key: string) => {
    const item = PROMPT_LIBRARY.find((entry) => entry.key === key)
    if (!item) return
    setLibraryKey(item.key)
    setQuestion(item.question)
    setResponseFormat(item.responseFormat === 'choice' ? 'choice' : 'text')
    if (item.responseFormat === 'choice') {
      setOptions(item.options && item.options.length >= MIN_OPTIONS ? [...item.options] : ['', ''])
      setCorrectOptionIndex(item.correctOptionIndex ?? 0)
    }
    setShowSwap(false)
  }

  const writeOwn = () => {
    setQuestion('')
    setLibraryKey(null)
    setResponseFormat('text')
    setShowSwap(false)
    questionRef.current?.focus()
  }

  const updateOption = (index: number, value: string) => {
    setLibraryKey(null)
    setOptions((current) => current.map((option, i) => (i === index ? value.slice(0, 80) : option)))
  }

  const removeOption = (index: number) => {
    if (options.length <= MIN_OPTIONS) return
    setLibraryKey(null)
    setOptions((current) => current.filter((_, i) => i !== index))
    setCorrectOptionIndex((current) => (index === current ? 0 : index < current ? current - 1 : current))
  }

  const isChoice = responseFormat === 'choice'
  const isChoiceValid = !isChoice || (options.length >= MIN_OPTIONS && options.length <= MAX_OPTIONS && options.every((option) => option.trim().length > 0))
  const isUnchanged = Boolean(isEditing && initial && snapshot(initial) === snapshot({ question, libraryKey, responseFormat, options, correctOptionIndex }))
  const canPublish = Boolean(question.trim()) && isChoiceValid && !isSubmitting && !isRemoving && !isUnchanged

  const saveChanges = async () => {
    if (!existing || !canPublish) return
    setError(null)
    setIsSubmitting(true)
    try {
      const { prompt } = await promptApi<{ prompt: PublishedDay }>(`/api/prompts/${existing.id}/series-day`, {
        method: 'PATCH',
        body: JSON.stringify({
          question,
          libraryKey,
          responseFormat,
          options: isChoice ? options.map((option) => option.trim()) : undefined,
          correctOptionIndex: isChoice ? correctOptionIndex : undefined,
        }),
      })
      setCreated(prompt)
      onPublished()
      try { posthog.capture('wrap_day_edited', { series_key: series.key, series_step: step, response_format: responseFormat }) } catch {}
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save your changes.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const removeDay = async () => {
    if (!existing || isRemoving) return
    setError(null)
    setIsRemoving(true)
    try {
      await promptApi(`/api/prompts/${existing.id}/series-day`, { method: 'DELETE' })
      try { posthog.capture('wrap_day_removed', { series_key: series.key, series_step: step }) } catch {}
      onRemoved?.()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to remove this day.')
      setConfirmRemove(false)
      setIsRemoving(false)
    }
  }

  const publish = async () => {
    if (!canPublish) return
    if (isEditing) return saveChanges()
    setError(null)
    setIsSubmitting(true)
    try {
      const { prompt } = await promptApi<{ prompt: Prompt }>('/api/prompts', {
        method: 'POST',
        body: JSON.stringify({
          question,
          category: series.category,
          duration,
          mode,
          libraryKey,
          responseFormat,
          options: isChoice ? options.map((option) => option.trim()) : undefined,
          correctOptionIndex: isChoice ? correctOptionIndex : undefined,
          seriesKey: series.key,
          seriesStep: step,
          seriesTotal: total,
        }),
      })
      setCreated(prompt)
      onSaveDraft(null)
      onPublished()
      try { posthog.capture('prompt_created', { category: prompt.category, duration, mode: prompt.mode, library_key: prompt.library_key, response_format: prompt.response_format, series_key: series.key, series_step: step }) } catch {}
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to publish this day.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const saveForLater = () => {
    const trimmed = question.trim()
    onSaveDraft(trimmed ? { question: trimmed, libraryKey, responseFormat, options, correctOptionIndex } : null)
    onClose()
  }

  const showTitle = Boolean(stepInfo?.libraryKey) && libraryKey === stepInfo?.libraryKey

  const settingsSummary =`${mode === 'private' ? 'Only you see the answers' : 'Public answers'} · ${mode === 'open' ? 'Open while people answer' : `Open ${durationLabels[duration]}`}`

  return (
    <div ref={rootRef} className="relative scroll-mt-4 overflow-hidden rounded-2xl border border-[#F5C451]/40 bg-[#1A1524] p-5 md:p-6">
      {created && !isEditing && <WrapConfettiBurst />}

      <div className="relative">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em]" style={{ color: WRAP_GOLD }}>
            {isEditing ? `Editing Day ${step}` : `Day ${step} of ${total}${showTitle && stepInfo ? ` · ${stepInfo.title}` : ''}`}
          </p>
          {!created && (
            <button type="button" onClick={onClose} aria-label="Close" className="-mr-1 -mt-1 rounded-full p-1 text-[#8F8FA3] hover:bg-white/5 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {created ? (
          <div className="pt-4 text-center">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full border border-[#5DCAA5]/30 bg-[#5DCAA5]/10"><Check className="h-7 w-7 text-[#5DCAA5]" /></div>
            <p className="text-xl font-semibold text-white">{isEditing ? `Day ${step} is updated` : `Day ${step} is live!`}</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-[#C8C8D2]">
              {isEditing
                ? 'Your link stays the same. If it’s already on your status, post it again so the preview shows the new question.'
                : isLast ? `That's all ${total} days. Post it on your status, then build your wrap once the answers come in.` : 'Post it on your status now so people can answer. We’ll remind you when it’s time for the next day.'}
            </p>
            <p className="mt-4 rounded-xl border border-white/10 bg-black/20 p-3 text-left text-sm text-[#E9E1FF]">{created.question}</p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button
                ref={shareButtonRef}
                type="button"
                onClick={() => shareButtonRef.current && share.openDropdown(shareButtonRef.current.getBoundingClientRect())}
                className={`flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r text-sm font-medium text-white ${WRAP_BUTTON_GRADIENT}`}
              >
                <Share2 className="h-4 w-4" /> Share Day {step}
              </button>
              <button type="button" onClick={share.copyLink} className="flex h-12 items-center justify-center gap-2 rounded-xl border border-white/15 text-sm text-[#F2F2F6] hover:bg-white/5">
                <Copy className="h-4 w-4" /> {share.copied ? 'Copied' : 'Copy link'}
              </button>
            </div>
            <button type="button" onClick={onClose} className="mt-3 h-10 w-full text-sm text-[#8F8FA3] hover:text-white">Done</button>
          </div>
        ) : (
          <>
            {isEditing && <p className="mt-2 text-xs text-[#8F8FA3]">No one has answered yet, so you can still change it. Your link stays the same.</p>}
            <textarea
              ref={questionRef}
              value={question}
              onChange={(event) => { setQuestion(event.target.value.slice(0, 280)); setLibraryKey(null) }}
              rows={3}
              placeholder="Type your own question…"
              aria-label={`Day ${step} question`}
              className="mt-3 w-full resize-none rounded-xl border border-transparent bg-black/20 px-3 py-3 text-lg font-semibold leading-snug text-white placeholder:text-[#5C5C6E] hover:border-white/10 focus:border-[#F5C451]/50 focus:outline-none md:text-xl"
            />
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#8F8FA3]">{libraryKey ? 'Suggested question. Tap it to edit.' : question ? 'Your question.' : 'Pick a question below or write your own.'} {question.length}/280</span>
              <span className="flex items-center gap-3">
                <button type="button" onClick={() => setShowSwap((value) => !value)} className="inline-flex items-center gap-1 font-medium hover:text-white" style={{ color: WRAP_GOLD }}>
                  <Shuffle className="h-3.5 w-3.5" /> Swap question
                </button>
                <button type="button" onClick={writeOwn} className="inline-flex items-center gap-1 font-medium text-[#C4B5FD] hover:text-white">
                  <X className="h-3.5 w-3.5" /> Write my own
                </button>
              </span>
            </div>

            {showSwap && (
              <div className="mt-3 space-y-2 rounded-xl border border-white/10 bg-black/25 p-3">
                {visibleSwapItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => choose(item.key)}
                    className={`w-full rounded-lg border p-2.5 text-left text-sm transition-colors ${libraryKey === item.key ? 'border-[#F5C451]/60 bg-[#F5C451]/10 text-white' : 'border-white/10 text-[#C8C8D2] hover:border-[#F5C451]/35'}`}
                  >
                    {item.question}
                    {item.key === suggested?.key && <span className="ml-2 rounded-full bg-[#F5C451]/15 px-2 py-0.5 text-[10px] font-medium" style={{ color: WRAP_GOLD }}>Suggested</span>}
                    {item.responseFormat === 'choice' && <span className="ml-2 rounded-full bg-[#8B5CF6]/15 px-2 py-0.5 text-[10px] font-medium text-[#C4B5FD]">Guessing game</span>}
                  </button>
                ))}
                {swapPageCount > 1 && (
                  <button type="button" onClick={() => setSwapPage((page) => (page + 1) % swapPageCount)} className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C4B5FD] hover:text-white">
                    <Shuffle className="h-3.5 w-3.5" /> More questions
                  </button>
                )}
              </div>
            )}

            {isChoice && (
              <div className="mt-4">
                <div className="mb-2 flex items-baseline justify-between text-xs">
                  <span className="font-medium text-[#F2F2F6]">Options</span>
                  <span className="text-[#8F8FA3]">Star the true one</span>
                </div>
                <div className="space-y-2">
                  {options.map((option, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setCorrectOptionIndex(index)}
                        aria-label={correctOptionIndex === index ? 'This is the true option' : 'Mark as the true option'}
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors ${correctOptionIndex === index ? 'border-[#F5C451]/60 bg-[#F5C451]/15 text-[#F5C451]' : 'border-white/10 text-[#5C5C6E] hover:text-[#F5C451]'}`}
                      >
                        <Star className="h-4 w-4" fill={correctOptionIndex === index ? 'currentColor' : 'none'} />
                      </button>
                      <input value={option} onChange={(event) => updateOption(index, event.target.value)} placeholder={`Option ${index + 1}`} className="w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white placeholder:text-[#5C5C6E] focus:border-[#F5C451]/50 focus:outline-none" />
                      {options.length > MIN_OPTIONS && (
                        <button type="button" onClick={() => removeOption(index)} aria-label="Remove option" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 text-[#5C5C6E] hover:text-red-300">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {options.length < MAX_OPTIONS && (
                  <button type="button" onClick={() => { setLibraryKey(null); setOptions((current) => [...current, '']) }} className="mt-2 inline-flex items-center gap-1.5 text-xs text-[#C4B5FD] hover:text-white">
                    <Plus className="h-3.5 w-3.5" /> Add option
                  </button>
                )}
              </div>
            )}

            {!isEditing && <div className="mt-4 rounded-xl border border-white/10 bg-black/20">
              <button type="button" onClick={() => setShowSettings((value) => !value)} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-xs text-[#C8C8D2]">
                <span>{settingsSummary}</span>
                <span className="inline-flex shrink-0 items-center gap-1 text-[#8F8FA3]">Change <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showSettings ? 'rotate-180' : ''}`} /></span>
              </button>
              {showSettings && (
                <div className="space-y-3 border-t border-white/10 p-3">
                  <div className="grid grid-cols-2 gap-2">
                    {(['private', 'open'] as const).map((value) => (
                      <button key={value} type="button" onClick={() => setMode(value)} className={`rounded-lg border p-2.5 text-left transition-colors ${mode === value ? 'border-[#F5C451]/60 bg-[#F5C451]/10' : 'border-white/10 hover:border-[#F5C451]/30'}`}>
                        <span className="block text-sm font-medium text-white">{value === 'private' ? 'Private' : 'Public'}</span>
                        <span className="mt-0.5 block text-[11px] text-[#8F8FA3]">{value === 'private' ? 'Only you see the answers.' : 'Everyone sees all answers.'}</span>
                      </button>
                    ))}
                  </div>
                  {mode === 'private' ? (
                    <div className="grid grid-cols-3 gap-2">
                      {PROMPT_DURATIONS.map((value) => {
                        const locked = value === '7d' && !isPremium
                        return (
                          <button key={value} type="button" disabled={locked} onClick={() => setDuration(value)} className={`rounded-lg border py-2 text-xs transition-colors ${locked ? 'cursor-not-allowed border-white/10 text-[#5C5C6E] opacity-60' : duration === value ? 'border-[#F5C451]/60 bg-[#F5C451]/10 text-white' : 'border-white/10 text-[#8F8FA3] hover:border-[#F5C451]/30'}`}>
                            {durationLabels[value]}{locked && <span className="ml-1 text-[10px] text-[#F97316]">Premium</span>}
                          </button>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="text-[11px] text-[#8F8FA3]">Stays open while people keep answering, and closes after a stretch with no new answers.</p>
                  )}
                  <p className="text-[11px] text-[#5C5C6E]">You can’t change who sees the answers after you publish.</p>
                </div>
              )}
            </div>}

            {error && <p className="mt-3 rounded-xl border border-red-400/25 bg-red-400/10 px-3 py-2 text-sm text-red-200">{error}</p>}

            <button
              type="button"
              disabled={!canPublish}
              onClick={publish}
              className={`mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r text-sm font-semibold text-white shadow-[0_0_24px_rgba(245,196,81,0.25)] disabled:cursor-not-allowed disabled:opacity-40 ${WRAP_BUTTON_GRADIENT}`}
            >
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEditing ? (isSubmitting ? 'Saving…' : 'Save changes') : isSubmitting ? 'Publishing…' : `Publish Day ${step}`}
            </button>
            {isEditing ? (
              <>
                <button type="button" onClick={onClose} disabled={isSubmitting || isRemoving} className="mt-2 h-10 w-full text-sm text-[#C8C8D2] hover:text-white disabled:opacity-40">Cancel</button>
                {confirmRemove ? (
                  <div className="mt-3 rounded-xl border border-red-400/25 bg-red-400/[0.06] p-3">
                    <p className="text-sm font-medium text-white">Remove Day {step}?</p>
                    <p className="mt-1 text-xs leading-5 text-[#C8C8D2]">The link you shared will stop working. You can post Day {step} again after.</p>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button type="button" onClick={removeDay} disabled={isRemoving} className="flex h-9 items-center justify-center gap-2 rounded-lg bg-red-500/80 text-sm font-medium text-white hover:bg-red-500 disabled:opacity-50">
                        {isRemoving && <Loader2 className="h-4 w-4 animate-spin" />} Remove
                      </button>
                      <button type="button" onClick={() => setConfirmRemove(false)} disabled={isRemoving} className="h-9 rounded-lg border border-white/15 text-sm text-[#E6E6EC] hover:bg-white/5 disabled:opacity-50">Keep it</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmRemove(true)} disabled={isSubmitting} className="mt-1 inline-flex h-9 w-full items-center justify-center gap-1.5 text-xs text-red-300/80 hover:text-red-200 disabled:opacity-40">
                    <Trash2 className="h-3.5 w-3.5" /> Remove Day {step}
                  </button>
                )}
              </>
            ) : (
              <button type="button" onClick={saveForLater} disabled={isSubmitting} className="mt-2 h-10 w-full text-sm text-[#C8C8D2] hover:text-white disabled:opacity-40">
                {question.trim() ? 'Save for later' : draft ? 'Clear my plan' : 'Not now'}
              </button>
            )}
          </>
        )}
      </div>

      {share.showDropdown && (
        <ShareDropdown
          position={share.dropdownPos}
          onClose={share.closeDropdown}
          onCopyLink={share.copyLink}
          onTwitter={share.shareOnTwitter}
          onFacebook={share.shareOnFacebook}
          onWhatsApp={share.shareOnWhatsApp}
          onLinkedIn={share.shareOnLinkedIn}
          onInstagram={share.shareOnInstagram}
          onEmail={() => share.shareViaEmail('Answer this anonymously')}
          qrLink={promptUrl}
          qrTitle="Scan to answer"
          onDownloadCard={share.downloadShareCard}
          isGeneratingCard={share.isGeneratingCard}
        />
      )}

      {created && (
        <div className="pointer-events-none fixed -left-[2000px] top-0">
          <PromptShareCard ref={share.shareCardRef} question={created.question} expiresAt={created.expires_at} promptUrl={promptUrl} series={{ name: series.name, step, total }} />
        </div>
      )}
    </div>
  )
}
