const RESEND_ENDPOINT = 'https://api.resend.com/emails'
const MAX_ATTEMPTS = 3
const MAX_RETRY_DELAY_MS = 5_000

export interface EmailAttachment {
  filename: string
  content: string
  contentType?: string
}

export interface SendEmailInput {
  to: string
  subject: string
  html: string
  fromName?: string
  fromEmail?: string
  replyTo?: string
  attachments?: EmailAttachment[]
}

export type SendEmailFailure = { ok: false; status: number; code: string; message: string }
export type SendEmailResult = { ok: true; id: string } | SendEmailFailure

export function isEmailConfigured() {
  return Boolean(process.env.RESEND_API_KEY)
}

function formatSender(name: string, email: string) {
  const cleanName = name.replace(/[<>"\r\n]/g, '').trim()
  return cleanName ? `${cleanName} <${email}>` : email
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function retryDelayMs(response: Response | null, attempt: number) {
  const retryAfterSeconds = Number(response?.headers.get('retry-after'))
  const fromHeader = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0 ? retryAfterSeconds * 1000 : 0
  return Math.min(MAX_RETRY_DELAY_MS, Math.max(fromHeader, 400 * 2 ** (attempt - 1)))
}

function parseErrorBody(raw: string): { name?: string; message?: string } {
  try {
    const value: unknown = JSON.parse(raw)
    return value && typeof value === 'object' ? (value as { name?: string; message?: string }) : {}
  } catch {
    return {}
  }
}

async function readFailure(response: Response): Promise<SendEmailFailure> {
  const raw = await response.text().catch(() => '')
  const parsed = parseErrorBody(raw)
  return {
    ok: false,
    status: response.status,
    code: parsed.name || `http_${response.status}`,
    message: parsed.message || raw || response.statusText,
  }
}

function isRetryable(failure: SendEmailFailure) {
  return (
    failure.code === 'rate_limit_exceeded' ||
    failure.code === 'concurrent_idempotent_requests' ||
    failure.status === 0 ||
    failure.status >= 500
  )
}

export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) {
    console.error(`[email] RESEND_API_KEY is not set — skipped "${input.subject}"`)
    return { ok: false, status: 0, code: 'not_configured', message: 'RESEND_API_KEY is not set' }
  }

  const body = JSON.stringify({
    from: formatSender(
      input.fromName || process.env.EMAIL_SENDER_NAME || 'WhisprSpace',
      input.fromEmail || process.env.EMAIL_SENDER || 'admin@whisprspace.com',
    ),
    to: [input.to],
    subject: input.subject,
    html: input.html,
    reply_to: input.replyTo || undefined,
    attachments: input.attachments?.length
      ? input.attachments.map((attachment) => ({
          filename: attachment.filename,
          content: attachment.content,
          content_type: attachment.contentType,
        }))
      : undefined,
  })

  const headers = {
    Authorization: `Bearer ${apiKey}`,
    'Content-Type': 'application/json',
    'Idempotency-Key': crypto.randomUUID(),
  }

  let failure: SendEmailFailure = { ok: false, status: 0, code: 'not_sent', message: 'Email was not sent' }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let response: Response | null = null
    try {
      response = await fetch(RESEND_ENDPOINT, { method: 'POST', headers, body })
    } catch (cause) {
      failure = { ok: false, status: 0, code: 'network_error', message: cause instanceof Error ? cause.message : String(cause) }
    }

    if (response?.ok) {
      const data = (await response.json().catch(() => ({}))) as { id?: string }
      return { ok: true, id: data.id ?? '' }
    }
    if (response) failure = await readFailure(response)

    if (!isRetryable(failure) || attempt === MAX_ATTEMPTS) break
    await wait(retryDelayMs(response, attempt))
  }

  console.error(`[email] Resend failed for "${input.subject}": ${failure.status} ${failure.code} — ${failure.message}`)
  return failure
}
