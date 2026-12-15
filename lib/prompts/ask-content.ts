import { containsBlockedContent } from '@/lib/moderation/blocklist'
import { getLibraryPrompt } from '@/lib/prompts/library'
import { hasThirdPartyPromptFraming } from '@/lib/prompts/safety'
import { PROMPT_RESPONSE_FORMATS, type PromptResponseFormat } from '@/lib/prompts/types'
import { sanitizeEnumValue, sanitizeSingleLineInput } from '@/lib/security/input-sanitization'

const MIN_OPTIONS = 2
const MAX_OPTIONS = 5
const MAX_OPTION_LENGTH = 80
const MAX_QUESTION_LENGTH = 280

type ParsedChoice =
  | { ok: true; options: string[]; correctOptionIndex: number }
  | { ok: false; error: string }

function parseChoicePayload(raw: Record<string, unknown>): ParsedChoice {
  const rawOptions = Array.isArray(raw.options) ? raw.options : []
  const options = rawOptions
    .map((option) => sanitizeSingleLineInput(option, { maxLength: MAX_OPTION_LENGTH }))
    .filter(Boolean)

  if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) {
    return { ok: false, error: `Choose between ${MIN_OPTIONS} and ${MAX_OPTIONS} options.` }
  }

  const correctOptionIndex = Number(raw.correctOptionIndex)
  if (!Number.isInteger(correctOptionIndex) || correctOptionIndex < 0 || correctOptionIndex >= options.length) {
    return { ok: false, error: 'Mark which option is the true one.' }
  }

  return { ok: true, options, correctOptionIndex }
}

export interface AskContent {
  question: string
  library: ReturnType<typeof getLibraryPrompt>
  responseFormat: PromptResponseFormat
  options: string[] | null
  correctOptionIndex: number | null
}

export type ParsedAskContent =
  | { ok: true; content: AskContent }
  | { ok: false; error: string; status: 400 | 422 }

export function parseAskContent(raw: Record<string, unknown>): ParsedAskContent {
  const library = getLibraryPrompt(typeof raw.libraryKey === 'string' ? raw.libraryKey : null)
  if (!library && (typeof raw.question !== 'string' || raw.question.trim().length > MAX_QUESTION_LENGTH)) {
    return { ok: false, error: `Your question cannot exceed ${MAX_QUESTION_LENGTH} characters.`, status: 400 }
  }

  const question = library ? library.question : sanitizeSingleLineInput(raw.question, { maxLength: MAX_QUESTION_LENGTH })
  if (question.length < 3) {
    return { ok: false, error: 'Your question needs at least 3 characters.', status: 400 }
  }
  if (containsBlockedContent(question).blocked || hasThirdPartyPromptFraming(question)) {
    return { ok: false, error: 'Asks need to invite people to share their own experience.', status: 422 }
  }

  const hasOwnChoicePayload = Array.isArray(raw.options)
  const responseFormat = sanitizeEnumValue(
    raw.responseFormat,
    PROMPT_RESPONSE_FORMATS,
    hasOwnChoicePayload ? 'choice' : (library?.responseFormat ?? 'text')
  ) as PromptResponseFormat

  if (responseFormat !== 'choice') {
    return { ok: true, content: { question, library, responseFormat, options: null, correctOptionIndex: null } }
  }

  let options: string[]
  let correctOptionIndex: number
  if (hasOwnChoicePayload) {
    const parsed = parseChoicePayload(raw)
    if (!parsed.ok) return { ok: false, error: parsed.error, status: 400 }
    options = parsed.options
    correctOptionIndex = parsed.correctOptionIndex
  } else if (library?.options && library.correctOptionIndex !== undefined) {
    options = library.options
    correctOptionIndex = library.correctOptionIndex
  } else {
    return { ok: false, error: `Choose between ${MIN_OPTIONS} and ${MAX_OPTIONS} options.`, status: 400 }
  }

  if (options.some((option) => containsBlockedContent(option).blocked)) {
    return { ok: false, error: 'One of your options isn\'t allowed. Please rephrase it.', status: 422 }
  }

  return { ok: true, content: { question, library, responseFormat, options, correctOptionIndex } }
}
