import { getSeriesStepPrompt, resolveSeriesTotal, type PromptSeries, type PromptSeriesDay } from './series'
import type { PromptResponseFormat } from './types'

export interface WrapDayDraft {
  question: string
  libraryKey: string | null
  responseFormat: PromptResponseFormat
  options: string[]
  correctOptionIndex: number
}

type DayContent = Pick<PromptSeriesDay, 'question' | 'library_key' | 'response_format' | 'options' | 'correct_option_index'>
type RemovedDay = DayContent & Pick<PromptSeriesDay, 'series_step' | 'series_total'>

export const wrapStorageKey = (series: PromptSeries, userId: string, name: 'days' | 'plan') => `whispr_${series.key}_${name}:${userId}`

export function readWrapStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeWrapStorage(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

export const draftFromDay = (day: DayContent): WrapDayDraft => ({
  question: day.question,
  libraryKey: day.library_key ?? null,
  responseFormat: day.response_format === 'choice' ? 'choice' : 'text',
  options: day.options?.length ? [...day.options] : ['', ''],
  correctOptionIndex: day.correct_option_index ?? 0,
})

export function rememberRemovedDay(series: PromptSeries, userId: string, day: RemovedDay) {
  writeWrapStorage(wrapStorageKey(series, userId, 'days'), resolveSeriesTotal(series, day.series_total))
  if (day.question === getSeriesStepPrompt(series, day.series_step)?.question) return
  const key = wrapStorageKey(series, userId, 'plan')
  const plan = readWrapStorage<Record<number, WrapDayDraft>>(key, {})
  writeWrapStorage(key, { ...plan, [day.series_step]: draftFromDay(day) })
}
