import { PROMPT_LIBRARY, getLibraryPrompt } from './library'
import type { PromptCategory, PromptLibraryItem, PromptMode, PromptResponseFormat } from './types'

export interface PromptSeriesDay {
  id: string
  question: string
  library_key: string | null
  mode: PromptMode
  response_count: number
  expires_at: string | null
  response_format: PromptResponseFormat
  options: string[] | null
  correct_option_index: number | null
  series_step: number
  series_total: number | null
  created_at: string
  starred: Array<{ id: string; content: string; option_index: number | null }>
  option_counts: number[] | null
}

export interface PromptSeriesStep {
  step: number
  title: string
  libraryKey: string | null
}

interface PromptSeriesTheme {
  title: string
  libraryKey: string
}

export interface PromptSeries {
  key: string
  name: string
  finaleTitle: string
  category: PromptCategory
  path: string
  lastLaunchAt: string
  keepUntil: string
  defaultDays: number
  minDays: number
  maxDays: number
  themes: PromptSeriesTheme[]
}

export const WRAP_2026: PromptSeries = {
  key: 'wrap2026',
  name: 'My 2026 Wrap',
  finaleTitle: 'My 2026, according to you',
  category: 'wrap2026',
  path: '/curiosity-ask/wrap',
  lastLaunchAt: '2027-01-07T23:59:59+01:00',
  keepUntil: '2027-01-15T23:59:59+01:00',
  defaultDays: 5,
  minDays: 5,
  maxDays: 15,
  themes: [
    { title: 'My 2026, the movie', libraryKey: 'wrap2026-movie-title' },
    { title: 'My 2026 report card', libraryKey: 'wrap2026-report-card' },
    { title: 'What you never said', libraryKey: 'wrap2026-unsaid-compliment' },
    { title: 'The mute button', libraryKey: 'wrap2026-almost-muted' },
    { title: 'Your 2027 prophecy', libraryKey: 'wrap2026-unexpected-prediction' },
    { title: 'The reality show', libraryKey: 'wrap2026-main-character' },
    { title: 'Leave it in 2026', libraryKey: 'wrap2026-leave-behind' },
    { title: 'My 2026 soundtrack', libraryKey: 'wrap2026-personal-soundtrack' },
    { title: 'The plot twist', libraryKey: 'wrap2026-character-development' },
    { title: 'Your 2027 bet', libraryKey: 'wrap2026-2027-energy' },
    { title: 'Standing ovation', libraryKey: 'wrap2026-underrated-quality' },
    { title: 'The status era', libraryKey: 'wrap2026-status-addiction' },
    { title: 'The vibe check', libraryKey: 'wrap2026-vibe-check' },
    { title: 'The excuse', libraryKey: 'wrap2026-excuse-catchphrase' },
    { title: 'Secret strength', libraryKey: 'wrap2026-secret-strength' },
    { title: 'The front page', libraryKey: 'wrap2026-headline' },
    { title: 'The ₦10k bet', libraryKey: 'wrap2026-december-behaviour' },
  ],
}

const SERIES = [WRAP_2026]

export const getPromptSeries = (key: string | null | undefined) =>
  SERIES.find((series) => series.key === key) ?? null

export const isValidSeriesTotal = (series: PromptSeries, value: unknown) => {
  const total = Number(value)
  return Number.isInteger(total) && total >= series.minDays && total <= series.maxDays
}

export const resolveSeriesTotal = (series: PromptSeries, value: unknown) =>
  isValidSeriesTotal(series, value) ? Number(value) : series.defaultDays

export const getSeriesTotal = (series: PromptSeries, days: Array<{ series_total?: number | null }>, fallback?: unknown) =>
  resolveSeriesTotal(series, days.find((day) => day.series_total)?.series_total ?? fallback)

const stepAt = (series: PromptSeries, step: number): PromptSeriesStep => {
  const theme = series.themes[step - 1]
  return { step, title: theme?.title ?? 'Your pick', libraryKey: theme?.libraryKey ?? null }
}

export const getSeriesPlan = (series: PromptSeries, total: number) =>
  Array.from({ length: resolveSeriesTotal(series, total) }, (_, index) => stepAt(series, index + 1))

export const getSeriesStep = (series: PromptSeries, step: number) =>
  Number.isInteger(step) && step >= 1 && step <= series.maxDays ? stepAt(series, step) : null

export const getSeriesStepPrompt = (series: PromptSeries, step: number): PromptLibraryItem | null => {
  const item = getSeriesStep(series, step)
  return item?.libraryKey ? getLibraryPrompt(item.libraryKey) : null
}

export const getSeriesLibrary = (series: PromptSeries) =>
  PROMPT_LIBRARY.filter((item) => item.category === series.category)

export const isSeriesLaunchOpen = (series: PromptSeries, now = Date.now()) =>
  now < Date.parse(series.lastLaunchAt)

export const isSeriesAvailable = (series: PromptSeries, now = Date.now()) =>
  now < Date.parse(series.keepUntil)

export const formatSeriesDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Africa/Lagos' })
