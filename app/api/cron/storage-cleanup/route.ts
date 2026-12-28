import { NextRequest, NextResponse } from 'next/server'
import { createClient as createSupabaseAdminClient } from '@supabase/supabase-js'

export const runtime = 'nodejs'
export const maxDuration = 60

const BUCKET = 'thread-attachments'
const PAGE_SIZE = 1000
const LOOKUP_CHUNK = 100
const DELETE_CHUNK = 100
const TIME_BUDGET_MS = 45_000
const MIN_FILE_AGE_MS = 24 * 60 * 60 * 1000
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const supabaseAdmin = createSupabaseAdminClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  { auth: { persistSession: false, autoRefreshToken: false } }
)

const listEntries = async (prefix: string) => {
  const entries: { id: string | null; name: string; created_at: string | null }[] = []

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabaseAdmin.storage
      .from(BUCKET)
      .list(prefix, { limit: PAGE_SIZE, offset, sortBy: { column: 'name', order: 'asc' } })

    if (error) throw new Error(`Failed to list ${prefix}: ${error.message}`)
    entries.push(...(data || []))
    if (!data || data.length < PAGE_SIZE) return entries
  }
}

const listParentIds = async (prefix: string) =>
  (await listEntries(prefix))
    .filter((entry) => entry.id === null && UUID_PATTERN.test(entry.name))
    .map((entry) => entry.name)

const listOldFiles = async (folder: string) =>
  (await listEntries(folder)).filter(
    (entry) =>
      entry.id !== null &&
      entry.created_at !== null &&
      Date.now() - new Date(entry.created_at).getTime() > MIN_FILE_AGE_MS
  )

const findLiveIds = async (table: 'threads' | 'conversations', ids: string[]) => {
  const live = new Set<string>()

  for (let i = 0; i < ids.length; i += LOOKUP_CHUNK) {
    const { data, error } = await supabaseAdmin
      .from(table)
      .select('id')
      .in('id', ids.slice(i, i + LOOKUP_CHUNK))

    if (error || !data) throw new Error(`Failed to look up ${table}: ${error?.message}`)
    data.forEach((row) => live.add(row.id))
  }

  return live
}

const isAttachmentInUse = async (conversationId: string, fileName: string) => {
  const { count, error } = await supabaseAdmin
    .from('direct_messages')
    .select('id', { count: 'exact', head: true })
    .eq('conversation_id', conversationId)
    .like('attachment_url', `%${fileName}%`)

  if (error || count === null) {
    throw new Error(`Failed to look up attachment: ${error?.message}`)
  }

  return count > 0
}

const removeFiles = async (paths: string[]) => {
  let removed = 0

  for (let i = 0; i < paths.length; i += DELETE_CHUNK) {
    const { data, error } = await supabaseAdmin.storage
      .from(BUCKET)
      .remove(paths.slice(i, i + DELETE_CHUNK))

    if (error) throw new Error(`Failed to remove files: ${error.message}`)
    removed += data?.length ?? 0
  }

  return removed
}

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET
  if (cronSecret) {
    const authHeader = request.headers.get('authorization')
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  }

  const startedAt = Date.now()
  const isOutOfTime = () => Date.now() - startedAt > TIME_BUDGET_MS

  let threadIds: string[]
  let conversationIds: string[]
  let liveThreadIds: Set<string>
  let liveConversationIds: Set<string>

  try {
    ;[threadIds, conversationIds] = await Promise.all([
      listParentIds('messages'),
      listParentIds('direct-messages'),
    ])
    ;[liveThreadIds, liveConversationIds] = await Promise.all([
      findLiveIds('threads', threadIds),
      findLiveIds('conversations', conversationIds),
    ])
  } catch (error) {
    console.error('Storage cleanup aborted:', error)
    return NextResponse.json({ error: 'Lookup failed' }, { status: 500 })
  }

  const orphanFolders = [
    ...threadIds.filter((id) => !liveThreadIds.has(id)).map((id) => `messages/${id}`),
    ...conversationIds
      .filter((id) => !liveConversationIds.has(id))
      .map((id) => `direct-messages/${id}`),
  ]

  let filesRemoved = 0
  let failures = 0
  let timedOut = false

  for (const folder of orphanFolders) {
    if (isOutOfTime()) {
      timedOut = true
      break
    }

    try {
      const files = await listOldFiles(folder)
      filesRemoved += await removeFiles(files.map((file) => `${folder}/${file.name}`))
    } catch (error) {
      failures += 1
      console.error(`Storage cleanup failed for ${folder}:`, error)
    }
  }

  for (const conversationId of conversationIds) {
    if (!liveConversationIds.has(conversationId)) continue
    if (isOutOfTime()) {
      timedOut = true
      break
    }

    const folder = `direct-messages/${conversationId}`
    try {
      const unused: string[] = []
      for (const file of await listOldFiles(folder)) {
        if (isOutOfTime()) {
          timedOut = true
          break
        }
        if (!(await isAttachmentInUse(conversationId, file.name))) {
          unused.push(`${folder}/${file.name}`)
        }
      }
      filesRemoved += await removeFiles(unused)
    } catch (error) {
      failures += 1
      console.error(`Storage cleanup failed for ${folder}:`, error)
    }
  }

  return NextResponse.json(
    {
      scannedFolders: threadIds.length + conversationIds.length,
      orphanFolders: orphanFolders.length,
      filesRemoved,
      failures,
      timedOut,
    },
    { status: failures > 0 ? 500 : 200 }
  )
}
