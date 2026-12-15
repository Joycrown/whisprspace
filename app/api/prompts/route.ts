import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/core/supabase/admin-client'
import { parseAskContent } from '@/lib/prompts/ask-content'
import { getPublicAskWindowHours } from '@/lib/prompts/config'
import { getPromptSeries, getSeriesStep, isSeriesLaunchOpen, isValidSeriesTotal } from '@/lib/prompts/series'
import { PROMPT_CATEGORIES, PROMPT_DURATIONS, type PromptCategory, type PromptDuration } from '@/lib/prompts/types'
import { resolveUserFromRequest } from '@/lib/security/request-auth'
import { sanitizeEnumValue } from '@/lib/security/input-sanitization'

const ACTIVE_PROMPT_LIMIT = 10

const durationToHours: Record<PromptDuration, number> = {
  '24h': 24,
  '48h': 48,
  '7d': 7 * 24,
}

async function resolveRegisteredCreator(request: NextRequest) {
  const user = await resolveUserFromRequest(request)
  if (!user) return null

  const { data: profile } = await supabaseAdmin
    .from('users')
    .select('id, is_anonymous, is_premium, is_official')
    .eq('id', user.id)
    .maybeSingle()

  if (!profile || profile.is_anonymous) return null
  return { ...user, isPremium: profile.is_premium ?? false, isOfficial: profile.is_official === true }
}

const PROMPT_MODES = ['private', 'open'] as const

const PROMPT_LIST_COLUMNS = 'id, creator_id, question, mode, category, library_key, response_count, expires_at, is_saved, export_count, response_format, options, series_key, series_step, series_total, keep_until, created_at'

export async function GET(request: NextRequest) {
  try {
    const creator = await resolveRegisteredCreator(request)
    if (!creator) return NextResponse.json({ error: 'Sign in to manage your asks.' }, { status: 401 })

    const { data, error } = await supabaseAdmin
      .from('prompts')
      .select(PROMPT_LIST_COLUMNS)
      .eq('creator_id', creator.id)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('[Prompts] Failed to list prompts:', error.message)
      return NextResponse.json({ error: 'Unable to load your asks.' }, { status: 500 })
    }

    return NextResponse.json({ prompts: data ?? [] })
  } catch (error) {
    console.error('[Prompts] Unexpected list failure:', error)
    return NextResponse.json({ error: 'Unable to load your asks.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const creator = await resolveRegisteredCreator(request)
    if (!creator) return NextResponse.json({ error: 'Sign in to create an ask.' }, { status: 401 })

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
    }

    const raw = body as Record<string, unknown>
    const series = raw.seriesKey === undefined ? null : getPromptSeries(typeof raw.seriesKey === 'string' ? raw.seriesKey : null)
    const seriesStep = series ? getSeriesStep(series, Number(raw.seriesStep)) : null
    if (raw.seriesKey !== undefined && (!series || !seriesStep)) {
      return NextResponse.json({ error: 'That wrap question doesn’t exist.' }, { status: 400 })
    }
    if (series && !isSeriesLaunchOpen(series)) {
      return NextResponse.json({ error: `${series.name} has ended.` }, { status: 410 })
    }

    let seriesTotal: number | null = null
    if (series && seriesStep) {
      const { data: existing, error: existingError } = await supabaseAdmin
        .from('prompts')
        .select('series_total')
        .eq('creator_id', creator.id)
        .eq('series_key', series.key)
        .is('deleted_at', null)
        .not('series_total', 'is', null)
        .limit(1)
        .maybeSingle()
      if (existingError) {
        console.error('[Prompts] Failed to read series length:', existingError.message)
        return NextResponse.json({ error: 'Unable to create your ask.' }, { status: 500 })
      }
      const total: number = Number(existing?.series_total) || (raw.seriesTotal === undefined ? series.defaultDays : Number(raw.seriesTotal))
      if (!isValidSeriesTotal(series, total)) {
        return NextResponse.json({ error: `Your wrap can be ${series.minDays} to ${series.maxDays} days.` }, { status: 400 })
      }
      if (seriesStep.step > total) {
        return NextResponse.json({ error: `Your wrap is ${total} days long. Make it longer to add Day ${seriesStep.step}.` }, { status: 400 })
      }
      seriesTotal = total
    }

    const parsed = parseAskContent(raw)
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status })
    }
    const { question, library: libraryPrompt, responseFormat, options, correctOptionIndex } = parsed.content
    const category = series
      ? series.category
      : libraryPrompt
        ? libraryPrompt.category
        : sanitizeEnumValue(raw.category, PROMPT_CATEGORIES, 'general') as PromptCategory
    const duration = sanitizeEnumValue(raw.duration, PROMPT_DURATIONS, '48h') as PromptDuration
    const mode = sanitizeEnumValue(raw.mode, PROMPT_MODES, 'private') as (typeof PROMPT_MODES)[number]

    if (mode === 'private' && duration === '7d' && !creator.isPremium && !creator.isOfficial) {
      return NextResponse.json(
        { error: 'The 7-day duration is a premium feature. Upgrade to keep an ask open for a full week.' },
        { status: 403 }
      )
    }

    const { count, error: countError } = await supabaseAdmin
      .from('prompts')
      .select('id', { count: 'exact', head: true })
      .eq('creator_id', creator.id)
      .is('deleted_at', null)
      .gt('expires_at', new Date().toISOString())

    if (countError) {
      console.error('[Prompts] Failed to check active cap:', countError.message)
      return NextResponse.json({ error: 'Unable to create an ask right now.' }, { status: 500 })
    }

    if ((count ?? 0) >= ACTIVE_PROMPT_LIMIT) {
      return NextResponse.json(
        { error: `You can run up to ${ACTIVE_PROMPT_LIMIT} active asks at once.` },
        { status: 429 }
      )
    }

    const lifetimeHours = mode === 'open' ? await getPublicAskWindowHours() : durationToHours[duration]
    const expiresAt = creator.isOfficial
      ? null
      : new Date(Date.now() + lifetimeHours * 60 * 60 * 1000).toISOString()
    const { data: prompt, error } = await supabaseAdmin
      .from('prompts')
      .insert({
        creator_id: creator.id,
        question,
        mode,
        category,
        library_key: libraryPrompt?.key ?? null,
        expires_at: expiresAt,
        response_format: responseFormat,
        options,
        correct_option_index: correctOptionIndex,
        series_key: series?.key ?? null,
        series_step: seriesStep?.step ?? null,
        series_total: seriesTotal,
        keep_until: series ? new Date(series.keepUntil).toISOString() : null,
      })
      .select(PROMPT_LIST_COLUMNS)
      .single()

    if (error?.code === '23505' && series && seriesStep) {
      return NextResponse.json({ error: `You’ve already posted Day ${seriesStep.step} of your wrap.` }, { status: 409 })
    }

    if (error || !prompt) {
      console.error('[Prompts] Failed to create prompt:', error?.message)
      return NextResponse.json({ error: 'Unable to create your ask.' }, { status: 500 })
    }

    return NextResponse.json({ prompt }, { status: 201 })
  } catch (error) {
    console.error('[Prompts] Unexpected create failure:', error)
    return NextResponse.json({ error: 'Unable to create your ask.' }, { status: 500 })
  }
}
