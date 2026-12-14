'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, Gift, Loader2, MessageSquarePlus, Sparkles } from 'lucide-react'
import { useUserStore } from '@/store/userStore'
import { promptApi } from '@/lib/prompts/api-client'
import type { Prompt } from '@/lib/prompts/types'
import { describePromptStatus as getStatus } from '@/lib/prompts/status'
import { WRAP_2026, getSeriesPlan, getSeriesTotal, isSeriesAvailable, isSeriesLaunchOpen } from '@/lib/prompts/series'
import { WRAP_BACKGROUND, WRAP_BUTTON_GRADIENT, WRAP_GOLD, WrapConfettiLayer, WrapPanel } from '@/components/features/prompts/WrapFestive'

export default function CuriosityAskPage() {
  const router = useRouter()
  const { session, sessionValidated } = useUserStore()
  const [prompts, setPrompts] = useState<Prompt[]>([])
  const [loading, setLoading] = useState(true)

  const needsSignup = sessionValidated && (!session.user?.id || session.user.isAnonymous)

  useEffect(() => {
    if (needsSignup) {
      router.replace('/auth?force=1&view=signup&reason=prompt&redirect=%2Fcuriosity-ask')
    }
  }, [needsSignup, router])

  useEffect(() => {
    if (needsSignup) return
    let active = true
    promptApi<{ prompts: Prompt[] }>('/api/prompts')
      .then((result) => { if (active) setPrompts(result.prompts) })
      .catch(() => { if (active) setPrompts([]) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [needsSignup])

  if (!sessionValidated || needsSignup) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0A0A10]">
        <Loader2 className="h-6 w-6 animate-spin text-[#8F8FA3]" />
      </div>
    )
  }

  const visible = prompts
  const wrapPrompts = prompts.filter((prompt) => prompt.series_key === WRAP_2026.key)
  const wrapSteps = wrapPrompts.map((prompt) => prompt.series_step)
  const wrapPosted = wrapSteps.length
  const wrapTotal = getSeriesTotal(WRAP_2026, wrapPrompts)
  const wrapNext = getSeriesPlan(WRAP_2026, wrapTotal).find((step) => !wrapSteps.includes(step.step)) ?? null
  const showWrap = !loading && isSeriesAvailable(WRAP_2026) && (wrapPosted > 0 || isSeriesLaunchOpen(WRAP_2026))
  const wrapAction = wrapPosted === 0 ? 'Start my wrap' : wrapNext && isSeriesLaunchOpen(WRAP_2026) ? `Post Day ${wrapNext.step}` : 'Build my wrap'

  return (
    <div className="min-h-screen bg-[#0A0A10] px-4 py-8 text-[#F2F2F6] md:py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 shrink-0 text-[#FCA46A]" />
              <h1 className="text-2xl font-semibold tracking-tight">Curiosity Ask</h1>
            </div>
            <p className="mt-2 text-sm text-[#8F8FA3]">Ask one good question. Curate the answers. Share the story.</p>
          </div>
          <Link
            href="/curiosity-ask/create"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-orange-500 px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90"
          >
            <MessageSquarePlus className="h-4 w-4" />
            New Ask
          </Link>
        </div>

        {showWrap && (
          <Link
            href={wrapNext && isSeriesLaunchOpen(WRAP_2026) ? `${WRAP_2026.path}?post=${wrapNext.step}` : WRAP_2026.path}
            className="group mb-6 block transition-transform hover:-translate-y-0.5"
          >
            <WrapPanel className="p-4 md:p-5" scale={0.5} watermark density="full">
              <div className="flex items-center gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#F5C451]/40 bg-[#F5C451]/15"><Gift className="h-5 w-5" style={{ color: WRAP_GOLD }} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">{WRAP_2026.name}</p>
                  <p className="mt-0.5 text-xs text-[#C8C8D2]">
                    {wrapPosted === 0 ? 'One question a day, for as many days as you like. Get your year, according to your people.' : `${wrapPosted} of ${wrapTotal} posted`}
                  </p>
                </div>
                <span className={`shrink-0 rounded-lg bg-gradient-to-r px-3 py-2 text-xs font-semibold text-white ${WRAP_BUTTON_GRADIENT}`}>{wrapAction}</span>
              </div>
            </WrapPanel>
          </Link>
        )}

        {loading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-[#8F8FA3]" />
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#4B4267] bg-black/10 p-8 text-center text-sm text-gray-300">
            No asks yet. Start with a question your people will want to answer.
          </div>
        ) : (
          <div className="grid gap-2">
            {visible.map((prompt) => {
              const isWrap = prompt.series_key === WRAP_2026.key && Boolean(prompt.series_step)
              return (
                <Link
                  key={prompt.id}
                  href={`/curiosity-ask/${prompt.id}/manage`}
                  className={`group relative flex min-w-0 items-center justify-between gap-4 rounded-xl border p-4 transition-colors ${isWrap ? 'isolate overflow-hidden border-[#F5C451]/35 hover:border-[#F5C451]/60' : 'border-[#3B354E] bg-[#111019]/70 hover:border-purple-500/60'}`}
                  style={isWrap ? { background: WRAP_BACKGROUND } : undefined}
                >
                  {isWrap && <WrapConfettiLayer />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#F2F2F6]">{prompt.question}</p>
                    <p className="mt-1 truncate text-xs text-[#8F8FA3]">{isWrap && <span className="font-semibold" style={{ color: WRAP_GOLD }}>2026 Wrap · Day {prompt.series_step} · </span>}{prompt.response_count} answers · {getStatus(prompt)}</p>
                  </div>
                  <ArrowUpRight className={`h-4 w-4 shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 ${isWrap ? 'text-[#F5C451]' : 'text-[#8F8FA3]'}`} />
                </Link>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
