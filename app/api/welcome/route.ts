import { NextRequest, NextResponse } from 'next/server'
import { getTrustedAppBaseUrl } from '@/lib/security/app-url'
import { sanitizeUuid, sanitizeEmailAddress } from '@/lib/security/input-sanitization'
import { buildWelcomeEmailHtml } from '@/lib/welcome/templates'
import { buildInboxPath } from '@/lib/inbox/inbox-url'
import { isEmailConfigured, sendEmail } from '@/lib/email/send-email'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const userId = sanitizeUuid((body as { userId?: unknown } | null)?.userId as string)
    const inboxHandle = String((body as { inboxHandle?: unknown } | null)?.inboxHandle || '').trim()
    const email = sanitizeEmailAddress((body as { email?: unknown } | null)?.email as string)

    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 })
    }

    const baseUrl = getTrustedAppBaseUrl(request)
    const inboxUrl = inboxHandle
      ? `${baseUrl}${buildInboxPath(inboxHandle)}`
      : `${baseUrl}/inbox`
    const gettingStartedUrl = `${baseUrl}/getting-started`

    if (!email) {
      return NextResponse.json({ success: true, emailSent: false })
    }

    if (!isEmailConfigured()) {
      console.warn('[Welcome] RESEND_API_KEY not configured, skipping welcome email')
      return NextResponse.json({ success: true, emailSent: false })
    }

    const result = await sendEmail({
      to: email,
      subject: "You're in. Here's what to do first on WhisprSpace.",
      html: buildWelcomeEmailHtml(inboxUrl, gettingStartedUrl),
    })

    return NextResponse.json({ success: true, emailSent: result.ok })
  } catch (error) {
    console.error('[Welcome] Unexpected error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
