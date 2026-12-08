import { PROMPT_LIBRARY, getLibraryPrompt } from './library'
import type { PromptCategory, PromptLibraryItem, PromptMode, PromptResponseFormat } from './types'

export interface PromptSeriesDay {
  id: string
  question: string
  mode: PromptMode
  response_count: number
  expires_at: string | null
  response_format: PromptResponseFormat
  options: string[] | null
  correct_option_index: number | null
  series_step: number
  created_at: string
  starred: Array<{ id: string; content: string; option_index: number | null }>
  option_counts: number[] | null
}

export interface PromptSeriesStep {
  step: number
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
  steps: PromptSeriesStep[]
}

export const WRAP_2026: PromptSeries = {
  key: 'wrap2026',
  name: 'My 2026 Wrap',
  finaleTitle: 'My 2026, according to you',
  category: 'wrap2026',
  path: '/curiosity-ask/wrap',
  lastLaunchAt: '2027-01-07T23:59:59+01:00',
  keepUntil: '2027-01-15T23:59:59+01:00',
  steps: [
    { step: 1, title: 'My 2026, the movie', libraryKey: 'wrap2026-movie-title' },
    { step: 2, title: 'My 2026 report card', libraryKey: 'wrap2026-report-card' },
    { step: 3, title: 'What you never said', libraryKey: 'wrap2026-unsaid-compliment' },
    { step: 4, title: 'The mute button', libraryKey: 'wrap2026-almost-muted' },
    { step: 5, title: 'Your 2027 prophecy', libraryKey: 'wrap2026-unexpected-prediction' },
  ],
}

const SERIES = [WRAP_2026]

export const getPromptSeries = (key: string | null | undefined) =>
  SERIES.find((series) => series.key === key) ?? null

export const getSeriesStep = (series: PromptSeries, step: number) =>
  series.steps.find((item) => item.step === step) ?? null

export const getSeriesStepPrompt = (series: PromptSeries, step: number): PromptLibraryItem | null => {
  const item = getSeriesStep(series, step)
  return item ? getLibraryPrompt(item.libraryKey) : null
}

export const getSeriesLibrary = (series: PromptSeries) =>
  PROMPT_LIBRARY.filter((item) => item.category === series.category)

export const isSeriesLaunchOpen = (series: PromptSeries, now = Date.now()) =>
  now < Date.parse(series.lastLaunchAt)

export const isSeriesAvailable = (series: PromptSeries, now = Date.now()) =>
  now < Date.parse(series.keepUntil)

export const formatSeriesDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Africa/Lagos' })
