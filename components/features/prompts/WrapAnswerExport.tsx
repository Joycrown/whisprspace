'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { BarChart3, Download, Loader2, Share2, Star } from 'lucide-react'
import type { AspectRatio } from '@/lib/prompts/carousel-layout'
import type { PromptDetail, PromptResponse } from '@/lib/prompts/types'
import { resolveSeriesTotal, type PromptSeries } from '@/lib/prompts/series'
import { buildIcebreakerResults } from '@/lib/prompts/icebreaker-results'
import { track } from '@/lib/analytics/track'
import WrapSlide, { WRAP_SLIDE_DIMENSIONS, type WrapDayBody } from './WrapSlide'
import { WRAP_BUTTON_GRADIENT, WRAP_GOLD, WRAP_ROW, WRAP_ROW_ACTIVE, WrapPanel } from './WrapFestive'

const COMMENT_MAX = 280
const PREVIEW_MAX_WIDTH = 300
const PREVIEW_MAX_HEIGHT = 420
const RESULTS_KEY = 'results'

const ratioOptions: Array<{ value: AspectRatio; label: string; detail: string }> = [
  { value: 'story', label: '9:16', detail: 'Story / Status' },
  { value: 'portrait', label: '4:5', detail: 'Post' },
  { value: 'square', label: '1:1', detail: 'Square' },
]

async function renderCard(node: HTMLDivElement | null): Promise<Blob> {
  if (!node) throw new Error('The image isn’t ready yet. Please try again.')
  const { toBlob } = await import('html-to-image')
  const blob = await toBlob(node, { pixelRatio: 2, cacheBust: true, backgroundColor: '#0A0A10' })
  if (!blob) throw new Error('Couldn’t create the image. Please try again.')
  return blob
}

interface WrapAnswerExportProps {
  prompt: PromptDetail
  series: PromptSeries
  initialResponseId?: string | null
}

export default function WrapAnswerExport({ prompt, series, initialResponseId }: WrapAnswerExportProps) {
  const step = prompt.series_step ?? 1
  const total = resolveSeriesTotal(series, prompt.series_total)
  const isChoice = prompt.response_format === 'choice' && Array.isArray(prompt.options) && prompt.options.length >= 2
  const answers = useMemo(
    () => prompt.responses
      .filter((response) => response.content?.trim())
      .sort((a, b) => Number(b.is_starred) - Number(a.is_starred)),
    [prompt.responses]
  )
  const results = useMemo(() => {
    if (!isChoice) return null
    const counts = prompt.options!.map((_, index) => prompt.responses.filter((response) => response.option_index === index).length)
    return buildIcebreakerResults(prompt.options!, prompt.correct_option_index, counts)
  }, [isChoice, prompt.options, prompt.responses, prompt.correct_option_index])

  const [selected, setSelected] = useState<string | null>(() => {
    if (initialResponseId && answers.some((answer) => answer.id === initialResponseId)) return initialResponseId
    if (answers[0]) return answers[0].id
    return isChoice ? RESULTS_KEY : null
  })
  const [ratio, setRatio] = useState<AspectRatio>('story')
  const [comments, setComments] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<'share' | 'download' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [canShareFiles, setCanShareFiles] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const preparedRef = useRef<{ key: string; blob: Blob } | null>(null)

  const comment = selected ? comments[selected] ?? '' : ''
  const trimmedComment = comment.trim()
  const selectedAnswer = selected && selected !== RESULTS_KEY ? answers.find((answer) => answer.id === selected) ?? null : null
  const optionLabel = (response: PromptResponse) =>
    isChoice && response.option_index !== null ? prompt.options![response.option_index] ?? null : null

  const body: WrapDayBody | null = selected === RESULTS_KEY && results
    ? { type: 'results', entries: results.entries, headline: results.headline }
    : selectedAnswer
      ? { type: 'answer', text: selectedAnswer.content!.trim(), pickedLabel: optionLabel(selectedAnswer) }
      : null
  const hasBody = Boolean(body)
  const renderKey = `${ratio}|${selected}|${trimmedComment}`

  const { width, height } = WRAP_SLIDE_DIMENSIONS[ratio]
  const scale = Math.min(PREVIEW_MAX_WIDTH / width, PREVIEW_MAX_HEIGHT / height)

  useEffect(() => {
    try {
      const probe = new File([new Blob(['x'], { type: 'image/png' })], 'probe.png', { type: 'image/png' })
      setCanShareFiles(typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] }))
    } catch {
      setCanShareFiles(false)
    }
  }, [])

  useEffect(() => {
    if (!canShareFiles || !hasBody) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      renderCard(cardRef.current)
        .then((blob) => {
          if (!cancelled) preparedRef.current = { key: renderKey, blob }
        })
        .catch(() => {})
    }, 700)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [canShareFiles, renderKey, hasBody])

  const fileName = `whisprspace-2026-wrap-day-${step}-${ratio}.png`
  const trackExport = (method: 'share' | 'download') =>
    track('wrap_answer_exported', { feature: 'curiosity_ask', series_key: series.key, step, method, ratio, kind: selected === RESULTS_KEY ? 'results' : 'answer', has_comment: Boolean(trimmedComment) })

  const download = async () => {
    if (busy || !body) return
    setBusy('download')
    setError(null)
    try {
      const blob = await renderCard(cardRef.current)
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000)
      trackExport('download')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Couldn’t create the image.')
    } finally {
      setBusy(null)
    }
  }

  const share = async () => {
    if (busy || !body) return
    setBusy('share')
    setError(null)
    try {
      const prepared = preparedRef.current?.key === renderKey ? preparedRef.current.blob : null
      const blob = prepared ?? (await renderCard(cardRef.current))
      if (!prepared) preparedRef.current = { key: renderKey, blob }
      await navigator.share({ files: [new File([blob], fileName, { type: 'image/png' })] })
      trackExport('share')
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return
      if (cause instanceof DOMException && cause.name === 'NotAllowedError') {
        setError('Your phone needs one more tap. Press Share again.')
        return
      }
      setError(cause instanceof Error ? cause.message : 'Couldn’t share the image.')
    } finally {
      setBusy(null)
    }
  }

  if (!answers.length && !isChoice) {
    return (
      <WrapPanel className="p-6 text-center text-sm text-[#C8C8D2]">
        No answers yet. Share Day {step} on your status and come back when people have answered.
      </WrapPanel>
    )
  }

  return (
    <div className="space-y-5">
      <WrapPanel className="p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-medium"><span style={{ color: WRAP_GOLD }}>1.</span> Pick an answer</h2>
          <span className="text-xs text-[#C8C8D2]">{answers.length} {answers.length === 1 ? 'answer' : 'answers'}</span>
        </div>
        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
          {isChoice && results && (
            <button
              type="button"
              onClick={() => setSelected(RESULTS_KEY)}
              className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ${selected === RESULTS_KEY ? WRAP_ROW_ACTIVE : `${WRAP_ROW} hover:border-[#F5C451]/30`}`}
            >
              <BarChart3 className="h-4 w-4 shrink-0" style={{ color: WRAP_GOLD }} />
              <span className="min-w-0 flex-1 text-sm text-[#DFDFE7]">The results <span className="text-[#8F8FA3]">· {results.headline}</span></span>
            </button>
          )}
          {answers.map((answer) => {
            const label = optionLabel(answer)
            const active = selected === answer.id
            return (
              <button
                key={answer.id}
                type="button"
                onClick={() => setSelected(answer.id)}
                className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${active ? WRAP_ROW_ACTIVE : `${WRAP_ROW} hover:border-[#F5C451]/30`}`}
              >
                <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${active ? 'border-[#F5C451]' : 'border-[#5C5C6E]'}`}>
                  {active && <span className="h-2 w-2 rounded-full" style={{ background: WRAP_GOLD }} />}
                </span>
                <span className="min-w-0 flex-1">
                  {label && <span className="mb-1 block text-xs font-medium text-[#C4B5FD]">Guessed: {label}</span>}
                  <span className="line-clamp-3 whitespace-pre-wrap break-words text-sm leading-5 text-[#DFDFE7]">{answer.content}</span>
                </span>
                {answer.is_starred && <Star className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FCA46A]" fill="currentColor" />}
              </button>
            )
          })}
          {isChoice && !answers.length && (
            <p className="px-1 text-xs text-[#C8C8D2]">Nobody added a comment with their guess yet, so you can share the results.</p>
          )}
        </div>
      </WrapPanel>

      {body && (
        <WrapPanel className="p-5">
          <div className="space-y-5">
          <div className="flex justify-center">
            <div className="overflow-hidden rounded-xl border border-[#F5C451]/25" style={{ width: width * scale, height: height * scale }}>
              <div style={{ width, height, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
                <WrapSlide
                  ref={cardRef}
                  ratio={ratio}
                  slide={{ kind: 'day', seriesName: series.name, step, total, question: prompt.question, body, comment: trimmedComment }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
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

          <div className="border-t border-white/10 pt-5">
            <label htmlFor="wrap-answer-comment" className="mb-2 block text-base font-medium text-[#F2F2F6]">
              <span style={{ color: WRAP_GOLD }}>2.</span> Add your comment <span className="text-sm font-normal text-[#8F8FA3]">(optional)</span>
            </label>
            <textarea
              id="wrap-answer-comment"
              value={comment}
              onChange={(event) => {
                const value = event.target.value.slice(0, COMMENT_MAX)
                if (selected) setComments((current) => ({ ...current, [selected]: value }))
              }}
              rows={2}
              placeholder="Say something about this answer…"
              className="w-full resize-none rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-sm text-[#F2F2F6] placeholder:text-[#5C5C6E] focus:border-[#F5C451]/60 focus:outline-none"
            />
            <p className="mt-1.5 text-right text-[11px] text-[#8F8FA3]">{comment.length}/{COMMENT_MAX}</p>
          </div>

          <div className="border-t border-white/10 pt-5">
          <p className="mb-3 text-base font-medium text-[#F2F2F6]"><span style={{ color: WRAP_GOLD }}>3.</span> {canShareFiles ? 'Share or save the image' : 'Save the image'}</p>
          <div className={`grid gap-2 ${canShareFiles ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {canShareFiles && (
              <button
                type="button"
                onClick={share}
                disabled={Boolean(busy)}
                className={`flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r text-sm font-medium text-white disabled:opacity-50 ${WRAP_BUTTON_GRADIENT}`}
              >
                {busy === 'share' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
                Share image
              </button>
            )}
            <button
              type="button"
              onClick={download}
              disabled={Boolean(busy)}
              className={`flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium disabled:opacity-50 ${canShareFiles ? 'border border-white/15 text-[#E6E6EC] hover:bg-white/[0.06]' : `bg-gradient-to-r text-white ${WRAP_BUTTON_GRADIENT}`}`}
            >
              {busy === 'download' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Save image
            </button>
          </div>
          {error && <p className="mt-3 text-center text-xs text-red-300">{error}</p>}
          <p className="mt-3 text-center text-[11px] text-[#8F8FA3]">
            {canShareFiles ? 'Share image opens your apps, like WhatsApp status. ' : ''}The image never shows who answered.
          </p>
          </div>
          </div>
        </WrapPanel>
      )}

      <p className="text-center text-xs text-[#8F8FA3]">
        Want all {total} days in one carousel?{' '}
        <Link href={series.path} className="font-medium hover:text-white" style={{ color: WRAP_GOLD }}>Build your wrap</Link>
      </p>
    </div>
  )
}
