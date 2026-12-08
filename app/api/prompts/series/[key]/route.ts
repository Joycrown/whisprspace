import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/core/supabase/admin-client'
import { resolveUserFromRequest } from '@/lib/security/request-auth'
import { getPromptSeries } from '@/lib/prompts/series'

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ key: string }> }
) {
  const { key } = await context.params
  const series = getPromptSeries(key)
  if (!series) return NextResponse.json({ error: 'Series not found.' }, { status: 404 })

  const user = await resolveUserFromRequest(request)
  if (!user) return NextResponse.json({ error: 'Sign in to see your wrap.' }, { status: 401 })

  if (request.nextUrl.searchParams.get('summary') === '1') {
    const { count, error } = await supabaseAdmin
      .from('prompts')
      .select('id', { count: 'exact', head: true })
      .eq('creator_id', user.id)
      .eq('series_key', series.key)
      .is('deleted_at', null)
    if (error) {
      console.error('[PromptSeries] Failed to count series:', error.message)
      return NextResponse.json({ error: 'Unable to load your wrap.' }, { status: 500 })
    }
    return NextResponse.json({ posted: count ?? 0 }, { headers: { 'Cache-Control': 'private, no-store' } })
  }

  const { data: prompts, error } = await supabaseAdmin
    .from('prompts')
    .select('id, question, mode, response_count, expires_at, response_format, options, correct_option_index, series_step, created_at')
    .eq('creator_id', user.id)
    .eq('series_key', series.key)
    .is('deleted_at', null)
    .order('series_step', { ascending: true })

  if (error) {
    console.error('[PromptSeries] Failed to load series:', error.message)
    return NextResponse.json({ error: 'Unable to load your wrap.' }, { status: 500 })
  }

  const rows = prompts ?? []
  const ids = rows.map((prompt) => prompt.id)
  const choiceIds = rows.filter((prompt) => prompt.response_format === 'choice').map((prompt) => prompt.id)

  const [starredResult, choiceResult] = await Promise.all([
    ids.length
      ? supabaseAdmin
          .from('prompt_responses')
          .select('id, prompt_id, content, option_index, starred_at')
          .in('prompt_id', ids)
          .eq('is_starred', true)
          .eq('moderation_status', 'passed')
          .order('starred_at', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    choiceIds.length
      ? supabaseAdmin
          .from('prompt_responses')
          .select('prompt_id, option_index')
          .in('prompt_id', choiceIds)
          .eq('moderation_status', 'passed')
          .not('option_index', 'is', null)
      : Promise.resolve({ data: [], error: null }),
  ])

  if (starredResult.error || choiceResult.error) {
    console.error('[PromptSeries] Failed to load answers:', starredResult.error?.message ?? choiceResult.error?.message)
    return NextResponse.json({ error: 'Unable to load your wrap.' }, { status: 500 })
  }

  const starred = starredResult.data ?? []
  const choices = choiceResult.data ?? []

  return NextResponse.json({
    prompts: rows.map((prompt) => {
      const options = Array.isArray(prompt.options) ? (prompt.options as string[]) : null
      return {
        ...prompt,
        options,
        starred: starred
          .filter((response) => response.prompt_id === prompt.id && response.content)
          .map((response) => ({ id: response.id, content: response.content as string, option_index: response.option_index })),
        option_counts: options
          ? options.map((_, index) => choices.filter((row) => row.prompt_id === prompt.id && row.option_index === index).length)
          : null,
      }
    }),
  })
}
