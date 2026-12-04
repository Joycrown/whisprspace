import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/core/supabase/admin-client'
import { resolveUserFromRequest } from '@/lib/security/request-auth'
import { getTrustedAppBaseUrl } from '@/lib/security/app-url'
import { buildInboxMessageContent, buildWelcomeEmailHtml } from '@/lib/welcome/templates'
import { buildInboxPath } from '@/lib/inbox/inbox-url'
import { isEmailConfigured, sendEmail } from '@/lib/email/send-email'

const SYSTEM_USER_ID = 'ffffffff-ffff-ffff-ffff-ffffffffffff'

async function isAdmin(userId: string): Promise<boolean> {
  const [{ data: u }, { data: a }] = await Promise.all([
    supabaseAdmin.from('users').select('is_admin').eq('id', userId).single(),
    supabaseAdmin.from('admin_users').select('role').eq('user_id', userId).maybeSingle(),
  ])
  return u?.is_admin === true || !!a
}

export async function POST(request: NextRequest) {
  try {
    const caller = await resolveUserFromRequest(request)
    if (!caller) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (!(await isAdmin(caller.id))) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const baseUrl = getTrustedAppBaseUrl(request)
    const gettingStartedUrl = `${baseUrl}/getting-started`
    const emailConfigured = isEmailConfigured()

    // Fetch all users except the system bot itself
    const { data: users, error: usersError } = await supabaseAdmin
      .from('users')
      .select('id, anonymous_id, username, email')
      .neq('id', SYSTEM_USER_ID)

    if (usersError || !users) {
      return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 })
    }

    // Welcome conversations are one-time and have no bot participant, so find
    // them by message sender rather than by participation.
    const { data: alreadySentRows } = await supabaseAdmin
      .from('direct_messages')
      .select('conversation_id')
      .eq('sender_id', SYSTEM_USER_ID)

    const alreadySentConvIds = new Set((alreadySentRows ?? []).map((r) => r.conversation_id))

    const { data: alreadyWelcomedParticipants } = alreadySentConvIds.size
      ? await supabaseAdmin
          .from('conversation_participants')
          .select('conversation_id, user_id')
          .in('conversation_id', [...alreadySentConvIds])
          .neq('user_id', SYSTEM_USER_ID)
      : { data: [] }

    const alreadyWelcomedUserIds = new Set(
      (alreadyWelcomedParticipants ?? []).map((r) => r.user_id)
    )

    let messaged = 0
    let emailed = 0
    let skipped = 0
    const errors: string[] = []

    if (!emailConfigured) {
      console.error('[BackfillWelcome] RESEND_API_KEY not configured — emails will be skipped.')
      errors.push('RESEND_API_KEY is not set — inbox messages will send but emails are skipped.')
    }

    for (const user of users) {
      const handle = user.username || user.anonymous_id
      const inboxUrl = `${baseUrl}${buildInboxPath(handle)}`
      const alreadyGotInbox = alreadyWelcomedUserIds.has(user.id)

      if (!alreadyGotInbox) {
        // First time — create conversation and send inbox message
        const { data: conversationId, error: convError } = await supabaseAdmin.rpc(
          'create_one_time_conversation',
          { sender_id: null, recipient_id: user.id }
        )

        if (convError || !conversationId) {
          errors.push(`Failed to create conversation for user ${user.id}: ${convError?.message}`)
          continue
        }

        const { error: msgError } = await supabaseAdmin.from('direct_messages').insert({
          conversation_id: conversationId,
          sender_id: SYSTEM_USER_ID,
          content: buildInboxMessageContent(inboxUrl, gettingStartedUrl),
          message_type: 'text',
        })

        if (msgError) {
          errors.push(`Failed to send inbox message to user ${user.id}: ${msgError.message}`)
          continue
        }

        messaged++
      } else if (!user.email) {
        // Already got inbox, no email — nothing left to do
        skipped++
        continue
      }

      if (user.email && emailConfigured) {
        const emailResult = await sendEmail({
          to: user.email,
          subject: "You're in. Here's what to do first on WhisprSpace.",
          html: buildWelcomeEmailHtml(inboxUrl, gettingStartedUrl),
        })

        if (emailResult.ok) {
          emailed++
        } else {
          errors.push(`Email failed for ${user.email} (${emailResult.status} ${emailResult.code}): ${emailResult.message}`)
          if (emailResult.code === 'daily_quota_exceeded' || emailResult.code === 'monthly_quota_exceeded') {
            errors.push('Stopped early: the Resend sending quota is used up. Run the backfill again after it resets.')
            break
          }
        }
      } else if (alreadyGotInbox) {
        // Got inbox, no email address — count as skipped
        skipped++
      }
    }

    return NextResponse.json({
      success: true,
      total: users.length,
      messaged,
      emailed,
      skipped,
      errors: errors.length ? errors : undefined,
    })
  } catch (error) {
    console.error('[BackfillWelcome] Unexpected error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
