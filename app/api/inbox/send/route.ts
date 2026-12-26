import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/core/supabase/admin-client'
import { containsBlockedContent } from '@/lib/moderation/blocklist'
import { getClientIp, resolveSenderIdentity, setSenderTokenCookie } from '@/lib/security/anon-sender'
import { sanitizeUuid } from '@/lib/security/input-sanitization'

const MAX_CONTENT_LENGTH = 500
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000
const MAX_PER_DEVICE_PER_INBOX = 5
const MAX_PER_IP_PER_INBOX = 40
const MAX_PER_IP = 100

async function isRateLimited(recipientId: string, tokenHash: string, ipHash: string, ipKnown: boolean) {
  const windowStart = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString()
  const recentSends = () =>
    supabaseAdmin
      .from('inbox_send_log')
      .select('id', { count: 'exact', head: true })
      .gte('sent_at', windowStart)
  const noIp = Promise.resolve({ count: 0, error: null })

  const [device, ipInbox, ipTotal] = await Promise.all([
    recentSends().eq('inbox_owner_id', recipientId).eq('sender_token', tokenHash),
    ipKnown ? recentSends().eq('inbox_owner_id', recipientId).eq('ip_hash', ipHash) : noIp,
    ipKnown ? recentSends().eq('ip_hash', ipHash) : noIp,
  ])

  const error = device.error || ipInbox.error || ipTotal.error
  if (error) {
    console.error('[InboxSend] Rate limit check failed:', error.message)
    return false
  }

  return (
    (device.count ?? 0) >= MAX_PER_DEVICE_PER_INBOX ||
    (ipInbox.count ?? 0) >= MAX_PER_IP_PER_INBOX ||
    (ipTotal.count ?? 0) >= MAX_PER_IP
  )
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as { recipientId?: unknown; content?: unknown } | null
    if (!body) return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })

    const recipientId = typeof body.recipientId === 'string' ? sanitizeUuid(body.recipientId) : null
    if (!recipientId) return NextResponse.json({ error: 'Missing recipient' }, { status: 400 })

    const content = typeof body.content === 'string' ? body.content.trim() : ''
    if (!content) return NextResponse.json({ error: 'Message cannot be empty' }, { status: 400 })
    if (content.length > MAX_CONTENT_LENGTH) {
      return NextResponse.json({ error: `Message cannot exceed ${MAX_CONTENT_LENGTH} characters` }, { status: 400 })
    }

    if (containsBlockedContent(content).blocked) {
      return NextResponse.json({ error: "That message can't be sent here." }, { status: 422 })
    }

    const { data: recipient, error: recipientError } = await supabaseAdmin
      .from('users')
      .select('id, is_anonymous')
      .eq('id', recipientId)
      .single()

    if (recipientError || !recipient || recipient.is_anonymous) {
      return NextResponse.json({ error: 'Recipient not found' }, { status: 404 })
    }

    const { token, tokenHash, ipHash } = resolveSenderIdentity(request)
    if (await isRateLimited(recipientId, tokenHash, ipHash, getClientIp(request) !== 'unknown')) {
      return NextResponse.json({ error: 'Too many messages. Please try again in an hour.' }, { status: 429 })
    }

    const { error: logError } = await supabaseAdmin
      .from('inbox_send_log')
      .insert({ inbox_owner_id: recipientId, sender_token: tokenHash, ip_hash: ipHash })
    if (logError) console.error('[InboxSend] Send log failed:', logError.message)

    const { data: conversation, error: conversationError } = await supabaseAdmin.rpc('create_one_time_conversation', {
      sender_id: null,
      recipient_id: recipientId,
    })

    if (conversationError || !conversation) {
      console.error('[InboxSend] Conversation creation failed:', conversationError?.message)
      return NextResponse.json({ error: 'Failed to deliver message' }, { status: 500 })
    }

    const conversationId = conversation.id ?? conversation
    const { error: messageError } = await supabaseAdmin.from('direct_messages').insert({
      conversation_id: conversationId,
      sender_id: null,
      content,
      message_type: 'text',
    })

    if (messageError) {
      console.error('[InboxSend] Message insert failed:', messageError.message)
      await supabaseAdmin.from('conversations').delete().eq('id', conversationId)
      return NextResponse.json({ error: 'Failed to deliver message' }, { status: 500 })
    }

    const response = NextResponse.json({ success: true })
    setSenderTokenCookie(response, token)
    return response
  } catch (error) {
    console.error('[InboxSend] Unexpected error:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Internal error' }, { status: 500 })
  }
}
