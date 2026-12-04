'use client'

import { forwardRef } from 'react'
import type { AspectRatio } from '@/lib/prompts/carousel-layout'
import { useShrinkToFit } from '@/lib/hooks/useShrinkToFit'
import { displayInboxUrl } from '@/lib/inbox/inbox-url'

export const MESSAGE_CARD_DIMENSIONS: Record<AspectRatio, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  portrait: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
}

const MIN_MESSAGE_SIZE = 26
const MIN_REPLY_SIZE = 22
const FIT_STEP = 2

interface InboxMessageCardProps {
  ratio: AspectRatio
  message: string
  reply: string
  inboxUrl: string
}

function baseSizes(ratio: AspectRatio, message: string, reply: string) {
  const scale = ratio === 'story' ? 1.12 : ratio === 'square' ? 0.88 : 1
  const messageSize = message.length > 300 ? 38 : message.length > 160 ? 46 : message.length > 70 ? 56 : 66
  const replySize = reply.length > 160 ? 30 : reply.length > 70 ? 36 : 42
  return { message: Math.round(messageSize * scale), reply: Math.round(replySize * scale) }
}

function MessageBody({ ratio, message, reply }: { ratio: AspectRatio; message: string; reply: string }) {
  const base = baseSizes(ratio, message, reply)
  const maxSteps = Math.ceil(Math.max(base.message - MIN_MESSAGE_SIZE, base.reply - MIN_REPLY_SIZE, 0) / FIT_STEP)
  const { frameRef, contentRef, step } = useShrinkToFit(maxSteps)
  const messageSize = Math.max(MIN_MESSAGE_SIZE, base.message - step * FIT_STEP)
  const replySize = Math.max(MIN_REPLY_SIZE, base.reply - step * FIT_STEP)
  const isStory = ratio === 'story'

  return (
    <div ref={frameRef} style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', overflow: 'hidden' }}>
      <div ref={contentRef}>
        <div style={{ borderRadius: 36, overflow: 'hidden', background: '#FFFFFF', boxShadow: '0 30px 80px rgba(0,0,0,0.45)' }}>
          <div style={{ background: 'linear-gradient(100deg, #8B5CF6, #F97316)', padding: isStory ? '30px 40px' : '26px 36px', color: '#FFFFFF', fontSize: isStory ? 30 : 27, fontWeight: 800, letterSpacing: '-0.3px' }}>
            Someone sent me this anonymously 👀
          </div>
          <div style={{ padding: isStory ? '48px 44px 54px' : '40px 40px 46px', color: '#14111F', fontSize: messageSize, lineHeight: 1.3, fontWeight: 700, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {message}
          </div>
        </div>
        {reply && (
          <div style={{ marginTop: isStory ? 40 : 30, marginLeft: isStory ? 80 : 64, borderRadius: 32, border: '2px solid rgba(196,181,253,0.35)', background: 'rgba(139,92,246,0.14)', padding: isStory ? '34px 38px' : '28px 34px' }}>
            <div style={{ color: '#C4B5FD', fontSize: 18, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: 14 }}>My comment</div>
            <div style={{ color: '#F2F2F6', fontSize: replySize, lineHeight: 1.35, fontWeight: 600, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{reply}</div>
          </div>
        )}
      </div>
    </div>
  )
}

const InboxMessageCard = forwardRef<HTMLDivElement, InboxMessageCardProps>(({ ratio, message, reply, inboxUrl }, ref) => {
  const { width, height } = MESSAGE_CARD_DIMENSIONS[ratio]
  const isStory = ratio === 'story'
  const shortUrl = displayInboxUrl(inboxUrl)

  return (
    <div
      ref={ref}
      style={{
        width,
        height,
        boxSizing: 'border-box',
        padding: isStory ? '96px 76px 90px' : '64px 72px',
        background: 'radial-gradient(120% 80% at 0% 0%, #2A1947 0%, #0A0A10 58%)',
        color: '#F2F2F6',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 7, background: 'linear-gradient(90deg, #8B5CF6, #F97316, #8B5CF6)' }} />
      <div style={{ position: 'absolute', right: -200, bottom: -160, width: 620, height: 620, borderRadius: '50%', background: 'radial-gradient(circle, rgba(249,115,22,0.18), transparent 68%)' }} />
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: isStory ? 56 : 40 }}>
        <span style={{ color: '#C4B5FD', fontSize: 28, fontWeight: 800 }}>WhisprSpace</span>
        <span style={{ color: '#5C5C6E', fontSize: 17, letterSpacing: '0.12em', textTransform: 'uppercase' }}>Anonymous inbox</span>
      </div>

      <MessageBody key={`${ratio}:${message}:${reply}`} ratio={ratio} message={message} reply={reply} />

      <div style={{ position: 'relative', marginTop: isStory ? 56 : 40, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
        <div style={{ color: '#F2F2F6', fontSize: isStory ? 34 : 30, fontWeight: 800, letterSpacing: '-0.5px' }}>Send me yours, anonymously</div>
        <div style={{ marginTop: 18, borderRadius: 999, padding: isStory ? '18px 34px' : '16px 30px', background: 'linear-gradient(100deg, #8B5CF6, #F97316)', color: '#FFFFFF', fontSize: isStory ? 26 : 23, fontWeight: 700, maxWidth: '100%', overflowWrap: 'anywhere' }}>{shortUrl}</div>
        <div style={{ marginTop: 14, color: '#8F8FA3', fontSize: 19 }}>No name. No trace.</div>
      </div>
    </div>
  )
})

InboxMessageCard.displayName = 'InboxMessageCard'

export default InboxMessageCard
