'use client'

import { useCallback, useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import BackButton from '@/components/navigation/BackButton'
import type { PromptDetail } from '@/lib/prompts/types'
import type { ExportSource } from '@/lib/prompts/export-types'
import { promptApi } from '@/lib/prompts/api-client'
import CarouselExport from '@/components/features/prompts/CarouselExport'
import WrapAnswerExport from '@/components/features/prompts/WrapAnswerExport'
import { WRAP_GOLD, WRAP_PAGE_BACKGROUND, WrapPanel } from '@/components/features/prompts/WrapFestive'
import { buildPromptPath } from '@/lib/prompts/prompt-url'
import { getPromptSeries, resolveSeriesTotal } from '@/lib/prompts/series'

export default function PromptExportPage() {
  const params = useParams<{ id: string }>()
  const searchParams = useSearchParams()
  const [prompt, setPrompt] = useState<PromptDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const load = useCallback(async () => { try { const result = await promptApi<{ prompt: PromptDetail }>(`/api/prompts/${params.id}`); setPrompt(result.prompt) } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load this ask.') } finally { setLoading(false) } }, [params.id])
  useEffect(() => { load() }, [load])
  if (loading) return <div className="min-h-screen bg-[#0A0A10] text-center text-[#8F8FA3]"><Loader2 className="mx-auto mt-28 h-6 w-6 animate-spin" /></div>
  if (!prompt) return <div className="min-h-screen bg-[#0A0A10] p-8 text-center text-[#F2F2F6]">{error || 'Ask not found.'}</div>

  const series = getPromptSeries(prompt.series_key)
  if (series && prompt.series_step) {
    return (
      <main className="min-h-screen bg-[#0A0A10] px-4 py-8 text-[#F2F2F6]" style={{ background: WRAP_PAGE_BACKGROUND }}>
        <div className="mx-auto max-w-2xl">
          <BackButton fallbackHref={`/curiosity-ask/${prompt.id}/manage`} className="mb-6 inline-flex items-center gap-1 text-sm text-[#8F8FA3] hover:text-white" iconClassName="h-4 w-4" />
          <WrapPanel confetti className="p-5 md:p-7" scale={0.55} watermark density="full">
            <p className="text-xs font-semibold uppercase tracking-[0.17em]" style={{ color: WRAP_GOLD }}>{series.name} · Day {prompt.series_step} of {resolveSeriesTotal(series, prompt.series_total)}</p>
            <h1 className="mt-2 text-2xl font-medium leading-snug">{prompt.question}</h1>
            <p className="mt-2 text-sm text-[#C8C8D2]">Turn an answer into an image for your status in three steps.</p>
          </WrapPanel>
          <div className="mt-6">
            <WrapAnswerExport prompt={prompt} series={series} initialResponseId={searchParams.get('response')} />
          </div>
        </div>
      </main>
    )
  }

  const source: ExportSource = {
    id: prompt.id,
    kind: 'prompt',
    question: prompt.question,
    responseCount: prompt.response_count,
    isPremium: prompt.is_premium,
    responses: prompt.responses,
    url: typeof window === 'undefined' ? '' : `${window.location.origin}${buildPromptPath({ id: prompt.id, question: prompt.question })}`,
    finalCta: 'Answer this',
    responseFormat: prompt.response_format,
    choice: prompt.response_format === 'choice' && prompt.options ? { options: prompt.options, correctOptionIndex: prompt.correct_option_index } : undefined,
  }
  return <main className="min-h-screen bg-[#0A0A10] px-4 py-8 text-[#F2F2F6]"><div className="mx-auto max-w-2xl"><BackButton fallbackHref={`/curiosity-ask/${prompt.id}/manage`} className="mb-6 inline-flex items-center gap-1 text-sm text-[#8F8FA3] hover:text-white" iconClassName="h-4 w-4" /><p className="text-xs font-medium uppercase tracking-[0.17em] text-[#C4B5FD]">Export</p><h1 className="mt-2 text-2xl font-medium leading-snug">{prompt.question}</h1><p className="mt-2 text-sm text-[#8F8FA3]">Build a finished shareable asset from your selected anonymous answers.</p><div className="mt-7"><CarouselExport source={source} /></div></div></main>
}
