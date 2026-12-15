import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/core/supabase/admin-client'
import { parseAskContent } from '@/lib/prompts/ask-content'
import { revalidatePublicAsk } from '@/lib/prompts/public'
import { getPromptSeries, isSeriesLaunchOpen } from '@/lib/prompts/series'
import { resolveUserFromRequest } from '@/lib/security/request-auth'
import { sanitizeUuid } from '@/lib/security/input-sanitization'

const LOCKED_ERROR = 'Someone has already answered this day, so it can’t be changed.'
const DAY_COLUMNS = 'id, question, library_key, mode, response_count, expires_at, response_format, options, correct_option_index, series_step, series_total, created_at'

type Resolved =
  | { ok: true; userId: string; promptId: string; step: number; expiresAt: string | null }
  | { ok: false; response: NextResponse }

const fail = (error: string, status: number): Resolved => ({ ok: false, response: NextResponse.json({ error }, { status }) })

async function resolveEditableDay(request: NextRequest, id: string): Promise<Resolved> {
  const promptId = sanitizeUuid(id)
  if (!promptId) return fail('Invalid ask ID.', 400)

  const user = await resolveUserFromRequest(request)
  if (!user) return fail('Sign in to change your wrap.', 401)

  const { data: prompt, error } = await supabaseAdmin
    .from('prompts')
    .select('id, creator_id, series_key, series_step, response_count, expires_at')
    .eq('id', promptId)
    .is('deleted_at', null)
    .maybeSingle()

  if (error) {
    console.error('[PromptSeriesDay] Failed to load day:', error.message)
    return fail('Unable to change this day.', 500)
  }
  if (!prompt || prompt.creator_id !== user.id) return fail('Ask not found.', 404)

  const series = getPromptSeries(prompt.series_key)
  if (!series || !prompt.series_step) return fail('Only wrap days can be changed.', 400)
  if (!isSeriesLaunchOpen(series)) return fail(`${series.name} has ended.`, 410)
  if (prompt.response_count > 0) return fail(LOCKED_ERROR, 409)

  return { ok: true, userId: user.id, promptId, step: prompt.series_step, expiresAt: prompt.expires_at }
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const day = await resolveEditableDay(request, id)
  if (!day.ok) return day.response

  if (day.expiresAt && new Date(day.expiresAt).getTime() <= Date.now()) {
    return NextResponse.json({ error: 'This day has closed. Remove it and post it again instead.' }, { status: 409 })
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  const parsed = parseAskContent(body as Record<string, unknown>)
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: parsed.status })
  const { question, library, responseFormat, options, correctOptionIndex } = parsed.content

  const { data: prompt, error } = await supabaseAdmin
    .from('prompts')
    .update({
      question,
      library_key: library?.key ?? null,
      response_format: responseFormat,
      options,
      correct_option_index: correctOptionIndex,
    })
    .eq('id', day.promptId)
    .eq('creator_id', day.userId)
    .eq('response_count', 0)
    .is('deleted_at', null)
    .select(DAY_COLUMNS)
    .maybeSingle()

  if (error) {
    console.error('[PromptSeriesDay] Failed to edit day:', error.message)
    return NextResponse.json({ error: 'Unable to change this day.' }, { status: 500 })
  }
  if (!prompt) return NextResponse.json({ error: LOCKED_ERROR }, { status: 409 })

  revalidatePublicAsk(day.promptId)
  return NextResponse.json({ prompt })
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const day = await resolveEditableDay(request, id)
  if (!day.ok) return day.response

  const { data: removed, error } = await supabaseAdmin
    .from('prompts')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', day.promptId)
    .eq('creator_id', day.userId)
    .eq('response_count', 0)
    .is('deleted_at', null)
    .select('id')
    .maybeSingle()

  if (error) {
    console.error('[PromptSeriesDay] Failed to remove day:', error.message)
    return NextResponse.json({ error: 'Unable to remove this day.' }, { status: 500 })
  }
  if (!removed) return NextResponse.json({ error: LOCKED_ERROR }, { status: 409 })

  revalidatePublicAsk(day.promptId)
  return NextResponse.json({ removed: true, step: day.step })
}
