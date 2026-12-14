'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { Check, Download, Loader2, Share2 } from 'lucide-react'
import type { AspectRatio } from '@/lib/prompts/carousel-layout'
import { buildIcebreakerResults } from '@/lib/prompts/icebreaker-results'
import { getSeriesTotal, type PromptSeries, type PromptSeriesDay } from '@/lib/prompts/series'
import { track } from '@/lib/analytics/track'
import WrapSlide, { WRAP_SLIDE_DIMENSIONS, type WrapDayBody, type WrapSlideData } from './WrapSlide'
import { WRAP_BUTTON_GRADIENT, WRAP_GOLD, WRAP_ROW, WRAP_ROW_ACTIVE, WrapPanel } from './WrapFestive'

const COMMENT_MAX = 280
const THUMB_WIDTH = 180
const SKIP = 'skip'
const RESULTS = 'results'

const ratioOptions: Array<{ value: AspectRatio; label: string; detail: string }> = [
  { value: 'story', label: '9:16', detail: 'Story / Status' },
  { value: 'portrait', label: '4:5', detail: 'Post' },
  { value: 'square', label: '1:1', detail: 'Square' },
]

interface FinaleDraft {
  picks: Record<number, string>
  comments: Record<number, string>
}

const EMPTY_DRAFT: FinaleDraft = { picks: {}, comments: {} }

const draftStorageKey = (series: PromptSeries) => `whisprspace:wrap-finale:${series.key}`

const isChoiceDay = (day: PromptSeriesDay) => day.response_format === 'choice' && Array.isArray(day.options)

function defaultPick(day: PromptSeriesDay) {
  if (day.starred.length) return day.starred[0].id
  if (isChoiceDay(day)) return RESULTS
  return SKIP
}

function resolvePick(day: PromptSeriesDay, picks: Record<number, string>) {
  const pick = picks[day.series_step]
  if (pick === SKIP) return SKIP
  if (pick === RESULTS && isChoiceDay(day)) return RESULTS
  if (pick && day.starred.some((response) => response.id === pick)) return pick
  return defaultPick(day)
}

function dayResults(day: PromptSeriesDay) {
  return buildIcebreakerResults(day.options ?? [], day.correct_option_index, day.option_counts ?? [])
}

function pickedLabel(day: PromptSeriesDay, optionIndex: number | null) {
  return day.options && optionIndex !== null ? day.options[optionIndex] ?? null : null
}

function buildDayBody(day: PromptSeriesDay, pick: string): WrapDayBody {
  if (pick === RESULTS) {
    const results = dayResults(day)
    return { type: 'results', entries: results.entries, headline: results.headline }
  }
  const response = day.starred.find((item) => item.id === pick)
  return { type: 'answer', text: response?.content ?? '', pickedLabel: pickedLabel(day, response?.option_index ?? null) }
}

async function renderSlide(node: HTMLDivElement | null, index: number): Promise<Blob> {
  if (!node) throw new Error('Your slides aren’t ready yet. Please try again.')
  const { toBlob } = await import('html-to-image')
  const blob = await toBlob(node, { pixelRatio: 2, cacheBust: true, backgroundColor: '#0A0A10' })
  if (!blob) throw new Error(`Slide ${index + 1} couldn’t be created. Please try again.`)
  return blob
}

const slideFileName = (index: number) => `whisprspace-2026-wrap-${index + 1}.png`

async function renderSlideFiles(nodes: Array<HTMLDivElement | null>, count: number): Promise<File[]> {
  const files: File[] = []
  for (let index = 0; index < count; index += 1) {
    const blob = await renderSlide(nodes[index] ?? null, index)
    files.push(new File([blob], slideFileName(index), { type: 'image/png' }))
  }
  return files
}

interface WrapFinaleProps {
  series: PromptSeries
  days: PromptSeriesDay[]
}

export default function WrapFinale({ series, days }: WrapFinaleProps) {
  const total = getSeriesTotal(series, days)
  const [ratio, setRatio] = useState<AspectRatio>('story')
  const [draft, setDraft] = useState<FinaleDraft>(EMPTY_DRAFT)
  const [draftLoaded, setDraftLoaded] = useState(false)
  const [busy, setBusy] = useState<'share' | 'download' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [canShareFiles, setCanShareFiles] = useState(false)
  const slideRefs = useRef<Array<HTMLDivElement | null>>([])
  const preparedRef = useRef<{ key: string; files: File[] } | null>(null)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(draftStorageKey(series))
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<FinaleDraft>
        setDraft({ picks: parsed.picks ?? {}, comments: parsed.comments ?? {} })
      }
    } catch {
      setDraft(EMPTY_DRAFT)
    }
    setDraftLoaded(true)
  }, [series])

  useEffect(() => {
    if (!draftLoaded) return
    try { localStorage.setItem(draftStorageKey(series), JSON.stringify(draft)) } catch {}
  }, [draft, draftLoaded, series])

  useEffect(() => {
    try {
      const probe = new File([new Blob(['x'], { type: 'image/png' })], 'probe.png', { type: 'image/png' })
      setCanShareFiles(typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] }))
    } catch {
      setCanShareFiles(false)
    }
  }, [])

  const included = useMemo(
    () => days.map((day) => ({ day, pick: resolvePick(day, draft.picks) })).filter((entry) => entry.pick !== SKIP),
    [days, draft.picks]
  )

  const slides = useMemo<WrapSlideData[]>(() => {
    if (!included.length) return []
    return [
      { kind: 'cover', seriesName: series.name, title: series.finaleTitle, questions: included.map(({ day }) => day.question) },
      ...included.map(({ day, pick }): WrapSlideData => ({
        kind: 'day',
        seriesName: series.name,
        step: day.series_step,
        total,
        question: day.question,
        body: buildDayBody(day, pick),
        comment: (draft.comments[day.series_step] ?? '').trim(),
      })),
      { kind: 'outro', seriesName: series.name },
    ]
  }, [included, draft.comments, series, total])

  const renderKey = `${ratio}|${JSON.stringify(slides)}`
  const commentCount = included.filter(({ day }) => (draft.comments[day.series_step] ?? '').trim()).length
  const slideCount = slides.length

  useEffect(() => {
    if (!canShareFiles || !slideCount) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      renderSlideFiles(slideRefs.current, slideCount)
        .then((files) => { if (!cancelled) preparedRef.current = { key: renderKey, files } })
        .catch(() => {})
    }, 1200)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [canShareFiles, renderKey, slideCount])

  const setPick = (step: number, value: string | null) => {
    setDraft((current) => {
      const picks = { ...current.picks }
      if (value === null) delete picks[step]
      else picks[step] = value
      return { ...current, picks }
    })
  }

  const setComment = (step: number, value: string) => {
    setDraft((current) => ({ ...current, comments: { ...current.comments, [step]: value.slice(0, COMMENT_MAX) } }))
  }

  const download = async () => {
    if (busy || !slides.length) return
    setBusy('download')
    setError(null)
    try {
      for (let index = 0; index < slides.length; index += 1) {
        const blob = await renderSlide(slideRefs.current[index] ?? null, index)
        const objectUrl = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = objectUrl
        link.download = slideFileName(index)
        document.body.appendChild(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000)
        if (index < slides.length - 1) await new Promise((resolve) => setTimeout(resolve, 350))
      }
      track('wrap_finale_exported', { feature: 'curiosity_ask', series_key: series.key, method: 'download', ratio, days: included.length, comments: commentCount })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Couldn’t create your slides.')
    } finally {
      setBusy(null)
    }
  }

  const share = async () => {
    if (busy || !slides.length) return
    setBusy('share')
    setError(null)
    try {
      const prepared = preparedRef.current?.key === renderKey ? preparedRef.current.files : null
      const files = prepared ?? (await renderSlideFiles(slideRefs.current, slideCount))
      if (!prepared) preparedRef.current = { key: renderKey, files }
      if (!navigator.canShare({ files })) {
        setError('Your phone can’t share all the slides at once. Use Download instead.')
        return
      }
      await navigator.share({ files })
      track('wrap_finale_exported', { feature: 'curiosity_ask', series_key: series.key, method: 'share', ratio, days: included.length, comments: commentCount })
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return
      if (cause instanceof DOMException && cause.name === 'NotAllowedError') {
        setError('Your phone needs one more tap. Press Share again.')
        return
      }
      setError(cause instanceof Error ? cause.message : 'Couldn’t share your slides.')
    } finally {
      setBusy(null)
    }
  }

  const { width, height } = WRAP_SLIDE_DIMENSIONS[ratio]
  const scale = THUMB_WIDTH / width

  return (
    <div className="space-y-5">
      <WrapPanel className="p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.17em]" style={{ color: WRAP_GOLD }}>Your finale</p>
        <h2 className="mt-1 text-lg font-medium">{series.finaleTitle}</h2>
        <p className="mt-1 text-sm text-[#C8C8D2]">Pick one answer for each day and add your comment. Your slides update as you go.</p>
        {slides.length ? (
          <div className="-mx-1 mt-4 flex gap-3 overflow-x-auto px-1 pb-2">
            {slides.map((slide, index) => (
              <div key={`${slide.kind}-${index}`} className="shrink-0 overflow-hidden rounded-xl border border-[#F5C451]/25" style={{ width: width * scale, height: height * scale }}>
                <div style={{ width, height, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                  <WrapSlide ref={(node) => { slideRefs.current[index] = node }} slide={slide} ratio={ratio} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className={`mt-4 rounded-xl border border-dashed p-4 text-sm text-[#C8C8D2] ${WRAP_ROW}`}>Star at least one answer on any day to start building your wrap.</p>
        )}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {ratioOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setRatio(option.value)}
              disabled={Boolean(busy)}
              className={`rounded-xl border py-2 text-center transition-colors ${ratio === option.value ? `${WRAP_ROW_ACTIVE} text-white` : `${WRAP_ROW} text-[#8F8FA3] hover:border-[#F5C451]/30`}`}
            >
              <span className="block text-sm font-medium">{option.label}</span>
              <span className="mt-0.5 block text-[11px]">{option.detail}</span>
            </button>
          ))}
        </div>
      </WrapPanel>

      {days.map((day) => {
        const pick = resolvePick(day, draft.picks)
        const isChoice = isChoiceDay(day)
        const canInclude = day.starred.length > 0 || isChoice
        const comment = draft.comments[day.series_step] ?? ''
        return (
          <WrapPanel key={day.id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.17em]" style={{ color: WRAP_GOLD }}>Day {day.series_step}</p>
                <h3 className="mt-1 text-base font-medium leading-snug">{day.question}</h3>
              </div>
              <Link href={`/curiosity-ask/${day.id}/manage`} className="shrink-0 text-xs text-[#C4B5FD] hover:text-white">Star answers</Link>
            </div>

            {canInclude ? (
              <div className="mt-4 space-y-2">
                {day.starred.map((response) => {
                  const label = pickedLabel(day, response.option_index)
                  return (
                    <button key={response.id} type="button" onClick={() => setPick(day.series_step, response.id)} className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${pick === response.id ? WRAP_ROW_ACTIVE : `${WRAP_ROW} hover:border-[#F5C451]/30`}`}>
                      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${pick === response.id ? 'border-[#F5C451] bg-[#F5C451] text-[#0A0A10]' : 'border-[#5C5C6E]'}`}>{pick === response.id && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                      <span className="min-w-0 text-sm leading-5 text-[#DFDFE7]">{label && <span className="mb-1 block text-[11px] uppercase tracking-wider text-[#C4B5FD]">Guessed: {label}</span>}{response.content}</span>
                    </button>
                  )
                })}
                {isChoice && (
                  <button type="button" onClick={() => setPick(day.series_step, RESULTS)} className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${pick === RESULTS ? WRAP_ROW_ACTIVE : `${WRAP_ROW} hover:border-[#F5C451]/30`}`}>
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${pick === RESULTS ? 'border-[#F5C451] bg-[#F5C451] text-[#0A0A10]' : 'border-[#5C5C6E]'}`}>{pick === RESULTS && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                    <span className="min-w-0 text-sm leading-5 text-[#DFDFE7]">Show how people guessed<span className="mt-0.5 block text-xs text-[#8F8FA3]">{dayResults(day).headline}</span></span>
                  </button>
                )}
                <button type="button" onClick={() => setPick(day.series_step, pick === SKIP ? null : SKIP)} className="text-xs text-[#8F8FA3] hover:text-white">
                  {pick === SKIP ? 'Add this day back' : 'Leave this day out'}
                </button>
              </div>
            ) : (
              <p className="mt-4 text-sm text-[#C8C8D2]">No starred answers yet. <Link href={`/curiosity-ask/${day.id}/manage`} className="text-[#C4B5FD] hover:text-white">Star your favourites</Link> to feature one here.</p>
            )}

            {canInclude && pick !== SKIP && (
              <div className="mt-4">
                <textarea
                  value={comment}
                  onChange={(event) => setComment(day.series_step, event.target.value)}
                  rows={2}
                  placeholder="Add your comment (optional)"
                  className="w-full resize-none rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-white placeholder:text-[#5C5C6E] focus:border-[#F5C451]/60 focus:outline-none"
                />
                <p className="mt-1 text-right text-[11px] text-[#8F8FA3]">{comment.length}/{COMMENT_MAX}</p>
              </div>
            )}
          </WrapPanel>
        )
      })}

      {slides.length > 0 && (
        <WrapPanel className="p-5">
          <p className="text-sm text-[#C8C8D2]">{slides.length} slides: a cover, {included.length} {included.length === 1 ? 'day' : 'days'}, and a closing slide.</p>
          <div className={`mt-4 grid gap-2 ${canShareFiles ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {canShareFiles && (
              <button type="button" onClick={share} disabled={Boolean(busy)} className={`flex h-12 items-center justify-center gap-2 rounded-xl bg-gradient-to-r text-sm font-medium text-white disabled:opacity-50 ${WRAP_BUTTON_GRADIENT}`}>
                {busy === 'share' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
                Share
              </button>
            )}
            <button type="button" onClick={download} disabled={Boolean(busy)} className={`flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-medium disabled:opacity-50 ${canShareFiles ? 'border border-white/15 text-[#E6E6EC] hover:bg-white/[0.06]' : `bg-gradient-to-r text-white ${WRAP_BUTTON_GRADIENT}`}`}>
              {busy === 'download' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {busy === 'download' ? 'Preparing slides…' : 'Download'}
            </button>
          </div>
          {error ? <p className="mt-2 text-center text-xs text-red-300">{error}</p> : <p className="mt-2 text-center text-[11px] text-[#8F8FA3]">The slides never show who answered.</p>}
        </WrapPanel>
      )}
    </div>
  )
}
