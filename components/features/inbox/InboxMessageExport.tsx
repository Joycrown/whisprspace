'use client'

import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Download, Loader2, Share2 } from 'lucide-react'
import type { AspectRatio } from '@/lib/prompts/carousel-layout'
import { buildInboxPath } from '@/lib/inbox/inbox-url'
import { siteConfig } from '@/lib/seo'
import { track } from '@/lib/analytics/track'
import { useUserStore } from '@/store/userStore'
import InboxMessageCard, { MESSAGE_CARD_DIMENSIONS } from './InboxMessageCard'

const REPLY_MAX = 280
const PREVIEW_MAX_WIDTH = 300
const PREVIEW_MAX_HEIGHT = 420

const ratioOptions: Array<{ value: AspectRatio; label: string; detail: string }> = [
  { value: 'story', label: '9:16', detail: 'Story / Status' },
  { value: 'portrait', label: '4:5', detail: 'Post' },
  { value: 'square', label: '1:1', detail: 'Square' },
]

async function renderCard(node: HTMLDivElement | null): Promise<Blob> {
  if (!node) throw new Error('The image isn’t ready yet. Please try again.')
  const { toBlob } = await import('html-to-image')
  const blob = await toBlob(node, { pixelRatio: 2, cacheBust: true, backgroundColor: '#0A0A10' })
  if (!blob) throw new Error('Couldn’t create the image. Please try again.')
  return blob
}

interface InboxMessageExportProps {
  message: string
  onBack: () => void
}

export default function InboxMessageExport({ message, onBack }: InboxMessageExportProps) {
  const session = useUserStore((state) => state.session)
  const handle = session.user?.username || session.user?.anonymousId || ''
  const inboxUrl = handle ? `${siteConfig.appUrl}${buildInboxPath(handle)}` : siteConfig.appUrl

  const [ratio, setRatio] = useState<AspectRatio>('story')
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState<'share' | 'download' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [canShareFiles, setCanShareFiles] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const preparedRef = useRef<{ key: string; blob: Blob } | null>(null)
  const trimmedReply = reply.trim()
  const renderKey = `${ratio}|${trimmedReply}`

  const { width, height } = MESSAGE_CARD_DIMENSIONS[ratio]
  const scale = Math.min(PREVIEW_MAX_WIDTH / width, PREVIEW_MAX_HEIGHT / height)

  useEffect(() => {
    try {
      const probe = new File([new Blob(['x'], { type: 'image/png' })], 'probe.png', { type: 'image/png' })
      setCanShareFiles(typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] }))
    } catch {
      setCanShareFiles(false)
    }
  }, [])

  const renderImage = () => renderCard(cardRef.current)

  useEffect(() => {
    if (!canShareFiles) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      renderCard(cardRef.current)
        .then((blob) => {
          if (!cancelled) preparedRef.current = { key: renderKey, blob }
        })
        .catch(() => {})
    }, 700)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [canShareFiles, renderKey])

  const fileName = `whisprspace-message-${ratio}.png`

  const download = async () => {
    if (busy) return
    setBusy('download')
    setError(null)
    try {
      const blob = await renderImage()
      const objectUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objectUrl
      link.download = fileName
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000)
      track('inbox_message_exported', { feature: 'inbox', method: 'download', ratio, has_reply: Boolean(trimmedReply) })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Couldn’t create the image.')
    } finally {
      setBusy(null)
    }
  }

  const share = async () => {
    if (busy) return
    setBusy('share')
    setError(null)
    try {
      const prepared = preparedRef.current?.key === renderKey ? preparedRef.current.blob : null
      const blob = prepared ?? (await renderImage())
      if (!prepared) preparedRef.current = { key: renderKey, blob }
      const file = new File([blob], fileName, { type: 'image/png' })
      await navigator.share({ files: [file] })
      track('inbox_message_exported', { feature: 'inbox', method: 'share', ratio, has_reply: Boolean(trimmedReply) })
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') return
      if (cause instanceof DOMException && cause.name === 'NotAllowedError') {
        setError('Your phone needs one more tap. Press Share again.')
        return
      }
      setError(cause instanceof Error ? cause.message : 'Couldn’t share the image.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 text-sm text-gray-400 hover:text-white">
        <ArrowLeft className="h-4 w-4" />
        Back to message
      </button>

      <div className="flex justify-center">
        <div className="overflow-hidden rounded-xl border border-gray-800" style={{ width: width * scale, height: height * scale }}>
          <div style={{ width, height, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
            <InboxMessageCard ref={cardRef} ratio={ratio} message={message} reply={trimmedReply} inboxUrl={inboxUrl} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {ratioOptions.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setRatio(option.value)}
            disabled={Boolean(busy)}
            className={`rounded-xl border py-2 text-center transition-colors ${ratio === option.value ? 'border-purple-500/70 bg-purple-500/15 text-white' : 'border-gray-700 text-gray-400 hover:border-purple-500/40'}`}
          >
            <span className="block text-sm font-medium">{option.label}</span>
            <span className="mt-0.5 block text-[11px]">{option.detail}</span>
          </button>
        ))}
      </div>

      <div>
        <textarea
          value={reply}
          onChange={(event) => setReply(event.target.value.slice(0, REPLY_MAX))}
          rows={2}
          placeholder="Add your comment (optional)"
          className="w-full resize-none rounded-xl border border-gray-700 bg-gray-800/60 px-3 py-2.5 text-sm text-white placeholder:text-gray-500 focus:border-purple-500/70 focus:outline-none"
        />
        <p className="mt-1 text-right text-[11px] text-gray-500">{reply.length}/{REPLY_MAX}</p>
      </div>

      <div className={`grid gap-2 ${canShareFiles ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {canShareFiles && (
          <button
            type="button"
            onClick={share}
            disabled={Boolean(busy)}
            className="flex h-11 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-orange-500 text-sm font-medium text-white disabled:opacity-50"
          >
            {busy === 'share' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Share2 className="h-4 w-4" />}
            Share
          </button>
        )}
        <button
          type="button"
          onClick={download}
          disabled={Boolean(busy)}
          className={`flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium disabled:opacity-50 ${canShareFiles ? 'border border-gray-700 text-gray-200 hover:bg-gray-800' : 'bg-gradient-to-r from-purple-600 to-orange-500 text-white'}`}
        >
          {busy === 'download' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          Download
        </button>
      </div>
      {error && <p className="text-center text-xs text-red-300">{error}</p>}
      <p className="text-center text-[11px] text-gray-500">The image never shows who sent the message.</p>
    </div>
  )
}
