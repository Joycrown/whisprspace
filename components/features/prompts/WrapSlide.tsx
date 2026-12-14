'use client'

import { forwardRef } from 'react'
import { FaFacebook, FaInstagram, FaThreads, FaTiktok, FaXTwitter } from 'react-icons/fa6'
import type { AspectRatio } from '@/lib/prompts/carousel-layout'
import type { IcebreakerTallyEntry } from '@/lib/prompts/icebreaker-results'
import { useShrinkToFit } from '@/lib/hooks/useShrinkToFit'
import { WRAP_BACKGROUND, WRAP_GOLD, WRAP_HEADER_GRADIENT, WRAP_TOP_BAR, WrapFestiveBackdrop } from './WrapFestive'

export const WRAP_SLIDE_DIMENSIONS: Record<AspectRatio, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  portrait: { width: 1080, height: 1350 },
  story: { width: 1080, height: 1920 },
}

const WEB_DOMAIN = 'app.whisprspace.com'
const SOCIAL_HANDLE = '@whisprspace'
const SOCIAL_ICONS = [FaInstagram, FaTiktok, FaXTwitter, FaFacebook, FaThreads]
const FIT_STEP = 2
const MIN_QUESTION_SIZE = 22
const MIN_ANSWER_SIZE = 24
const MIN_COMMENT_SIZE = 22
const MAX_COVER_QUESTION = 120

export type WrapDayBody =
  | { type: 'answer'; text: string; pickedLabel: string | null }
  | { type: 'results'; entries: IcebreakerTallyEntry[]; headline: string }

export type WrapSlideData =
  | { kind: 'cover'; seriesName: string; title: string; questions: string[] }
  | { kind: 'day'; seriesName: string; step: number; total: number; question: string; body: WrapDayBody; comment: string }
  | { kind: 'outro'; seriesName: string }

const truncate = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)

function daySizes(ratio: AspectRatio, question: string, body: WrapDayBody, comment: string) {
  const scale = ratio === 'story' ? 1.12 : ratio === 'square' ? 0.88 : 1
  const questionSize = question.length > 160 ? 26 : question.length > 80 ? 30 : 34
  const answerLength = body.type === 'answer' ? body.text.length : 0
  const answerSize = answerLength > 300 ? 36 : answerLength > 160 ? 44 : answerLength > 40 ? 54 : 72
  const commentSize = comment.length > 160 ? 30 : comment.length > 70 ? 36 : 42
  return {
    question: Math.round(questionSize * scale),
    answer: Math.round(answerSize * scale),
    comment: Math.round(commentSize * scale),
  }
}

function DayBody({ ratio, question, body, comment }: { ratio: AspectRatio; question: string; body: WrapDayBody; comment: string }) {
  const base = daySizes(ratio, question, body, comment)
  const maxSteps = Math.ceil(Math.max(base.question - MIN_QUESTION_SIZE, base.answer - MIN_ANSWER_SIZE, base.comment - MIN_COMMENT_SIZE, 0) / FIT_STEP)
  const { frameRef, contentRef, step } = useShrinkToFit(maxSteps)
  const questionSize = Math.max(MIN_QUESTION_SIZE, base.question - step * FIT_STEP)
  const answerSize = Math.max(MIN_ANSWER_SIZE, base.answer - step * FIT_STEP)
  const commentSize = Math.max(MIN_COMMENT_SIZE, base.comment - step * FIT_STEP)
  const isStory = ratio === 'story'

  return (
    <div ref={frameRef} style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', overflow: 'hidden' }}>
      <div ref={contentRef}>
        <div style={{ borderRadius: 36, overflow: 'hidden', background: '#FFFFFF', boxShadow: '0 30px 80px rgba(0,0,0,0.45)' }}>
          <div style={{ background: WRAP_HEADER_GRADIENT, padding: isStory ? '30px 40px' : '26px 36px', color: '#FFFFFF', fontSize: questionSize, lineHeight: 1.25, fontWeight: 800, letterSpacing: '-0.3px', overflowWrap: 'anywhere' }}>
            {question}
          </div>
          {body.type === 'answer' ? (
            <div style={{ padding: isStory ? '44px 44px 52px' : '36px 40px 44px' }}>
              <div style={{ color: '#8B5CF6', fontSize: 18, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: 16 }}>
                {body.pickedLabel ? `Guessed: ${body.pickedLabel}` : 'Someone said'}
              </div>
              <div style={{ color: '#14111F', fontSize: answerSize, lineHeight: 1.3, fontWeight: 700, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {body.text}
              </div>
            </div>
          ) : (
            <div style={{ padding: isStory ? '36px 40px 44px' : '30px 36px 38px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {body.entries.map((entry, index) => (
                <div key={index}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
                    <span style={{ color: '#14111F', fontSize: isStory ? 28 : 25, fontWeight: 700, overflowWrap: 'anywhere' }}>{entry.option}{entry.isCorrect ? ' ✓' : ''}</span>
                    <span style={{ color: '#6B6880', fontSize: isStory ? 24 : 21, fontWeight: 700 }}>{entry.percent}%</span>
                  </div>
                  <div style={{ marginTop: 10, height: 10, width: '100%', borderRadius: 999, background: '#EEEAF7', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${entry.percent}%`, borderRadius: 999, background: entry.isCorrect ? '#22A07A' : '#8B5CF6' }} />
                  </div>
                </div>
              ))}
              <div style={{ marginTop: 8, color: '#6D28D9', fontSize: isStory ? 26 : 23, fontWeight: 700, lineHeight: 1.35 }}>{body.headline}</div>
            </div>
          )}
        </div>
        {comment && (
          <div style={{ marginTop: isStory ? 40 : 30, marginLeft: isStory ? 80 : 64, borderRadius: 32, border: '2px solid rgba(196,181,253,0.35)', background: 'rgba(139,92,246,0.14)', padding: isStory ? '34px 38px' : '28px 34px' }}>
            <div style={{ color: '#C4B5FD', fontSize: 18, fontWeight: 800, letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: 14 }}>My comment</div>
            <div style={{ color: '#F2F2F6', fontSize: commentSize, lineHeight: 1.35, fontWeight: 600, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{comment}</div>
          </div>
        )}
      </div>
    </div>
  )
}

function CoverBody({ ratio, title, questions }: { ratio: AspectRatio; title: string; questions: string[] }) {
  const isStory = ratio === 'story'
  const { frameRef, contentRef, step } = useShrinkToFit(10)
  const rowSize = Math.max(18, (isStory ? 28 : 24) - step * FIT_STEP)
  const titleSize = Math.max(44, (isStory ? 92 : 78) - step * 4)

  return (
    <div ref={frameRef} style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', overflow: 'hidden' }}>
      <div ref={contentRef}>
        <div style={{ color: WRAP_GOLD, fontSize: 20, letterSpacing: '0.14em', fontWeight: 700, textTransform: 'uppercase', marginBottom: 24 }}>Anonymous answers</div>
        <div style={{ fontSize: titleSize, lineHeight: 1.05, fontWeight: 800, letterSpacing: '-2px' }}>{title}</div>
        <div style={{ marginTop: isStory ? 30 : 22, color: '#B9B9C6', fontSize: isStory ? 30 : 26, fontWeight: 500 }}>
          {questions.length} {questions.length === 1 ? 'question' : 'questions'}. Real answers. No names.
        </div>
        <div style={{ marginTop: isStory ? 56 : 40, display: 'flex', flexDirection: 'column', gap: isStory ? 16 : 12 }}>
          {questions.map((question, index) => (
            <div key={index} style={{ display: 'flex', alignItems: 'baseline', gap: 20, borderRadius: 20, padding: isStory ? '20px 26px' : '16px 22px', background: 'rgba(255,255,255,0.035)', border: '1px solid #29283A' }}>
              <span style={{ color: WRAP_GOLD, fontSize: rowSize, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{String(index + 1).padStart(2, '0')}</span>
              <span style={{ color: '#ECECF1', fontSize: rowSize, fontWeight: 600, lineHeight: 1.3 }}>{truncate(question, MAX_COVER_QUESTION)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

const WrapSlide = forwardRef<HTMLDivElement, { slide: WrapSlideData; ratio: AspectRatio }>(({ slide, ratio }, ref) => {
  const { width, height } = WRAP_SLIDE_DIMENSIONS[ratio]
  const isStory = ratio === 'story'
  const rightLabel = slide.kind === 'day' ? `${slide.seriesName} · Day ${slide.step}/${slide.total}` : slide.seriesName

  return (
    <div
      ref={ref}
      style={{
        width,
        height,
        boxSizing: 'border-box',
        padding: isStory ? '96px 76px 90px' : '64px 72px',
        background: WRAP_BACKGROUND,
        color: '#F2F2F6',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <WrapFestiveBackdrop />
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 8, background: WRAP_TOP_BAR }} />
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: isStory ? 56 : 40 }}>
        <span style={{ color: '#C4B5FD', fontSize: 28, fontWeight: 800 }}>WhisprSpace</span>
        <span style={{ color: WRAP_GOLD, fontSize: 17, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase' }}>{rightLabel}</span>
      </div>

      {slide.kind === 'cover' && <CoverBody key={`${ratio}:${slide.questions.join('|')}`} ratio={ratio} title={slide.title} questions={slide.questions} />}

      {slide.kind === 'day' && (
        <>
          <DayBody key={`${ratio}:${slide.question}:${JSON.stringify(slide.body)}:${slide.comment}`} ratio={ratio} question={slide.question} body={slide.body} comment={slide.comment} />
          <div style={{ position: 'relative', marginTop: isStory ? 56 : 40, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
            <div style={{ color: '#F2F2F6', fontSize: isStory ? 34 : 30, fontWeight: 800, letterSpacing: '-0.5px' }}>Do your own 2026 Wrap</div>
            <div style={{ marginTop: 18, borderRadius: 999, padding: isStory ? '18px 34px' : '16px 30px', background: 'linear-gradient(100deg, #8B5CF6, #F97316)', color: '#FFFFFF', fontSize: isStory ? 26 : 23, fontWeight: 700 }}>{WEB_DOMAIN}</div>
            <div style={{ marginTop: 14, color: '#8F8FA3', fontSize: 19 }}>No name. No trace.</div>
          </div>
        </>
      )}

      {slide.kind === 'outro' && (
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', flex: 1 }}>
          <div style={{ color: WRAP_GOLD, fontSize: 20, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', marginBottom: 28 }}>Your turn</div>
          <div style={{ fontSize: isStory ? 76 : 64, lineHeight: 1.08, fontWeight: 800, letterSpacing: '-2px', maxWidth: 820 }}>What would they say about your 2026?</div>
          <div style={{ marginTop: 26, color: '#B9B9C6', fontSize: isStory ? 32 : 28, lineHeight: 1.4, fontWeight: 500, maxWidth: 760 }}>One question a day. Your people answer anonymously.</div>
          <div style={{ marginTop: 44, borderRadius: 999, padding: '20px 32px', background: 'linear-gradient(100deg, #8B5CF6, #F97316)', color: '#fff', fontSize: 23, fontWeight: 700 }}>Do your own 2026 Wrap</div>
          <div style={{ marginTop: 46, display: 'flex', alignItems: 'center', gap: 20 }}>
            {SOCIAL_ICONS.map((Icon, index) => (
              <Icon key={index} size={isStory ? 34 : 30} color="#C4B5FD" />
            ))}
          </div>
          <div style={{ marginTop: 20, color: '#8F8FA3', fontSize: 20, fontWeight: 600 }}>{SOCIAL_HANDLE}</div>
          <div style={{ marginTop: 6, color: '#5C5C6E', fontSize: 18 }}>{WEB_DOMAIN}</div>
        </div>
      )}
    </div>
  )
})

WrapSlide.displayName = 'WrapSlide'

export default WrapSlide
