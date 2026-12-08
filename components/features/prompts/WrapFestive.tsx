import type { CSSProperties, ReactNode } from 'react'

export const WRAP_GOLD = '#F5C451'
export const WRAP_BACKGROUND = 'radial-gradient(120% 85% at 0% 0%, #3B1C5E 0%, #140B26 45%, #0A0A10 72%)'
export const WRAP_TOP_BAR = 'linear-gradient(90deg, #F5C451, #F97316, #8B5CF6, #F5C451)'
export const WRAP_HEADER_GRADIENT = 'linear-gradient(100deg, #8B5CF6, #F97316 72%, #F5C451)'
export const WRAP_PAGE_BACKGROUND = 'radial-gradient(70% 420px at 50% 0%, rgba(245,196,81,0.10), transparent 70%), radial-gradient(60% 520px at 0% 0%, rgba(139,92,246,0.20), transparent 72%), #0A0A10'

const GOLD = WRAP_GOLD
const ORANGE = '#F97316'
const PURPLE = '#A78BFA'
const MINT = '#5DCAA5'
const PINK = '#F472B6'

interface ConfettiPiece {
  x: number
  y: number
  w: number
  h: number
  r: number
  c: string
  round?: boolean
  sparkle?: boolean
}

const PIECES: ConfettiPiece[] = [
  { x: 3, y: 1.6, w: 20, h: 7, r: 24, c: GOLD },
  { x: 10, y: 2.8, w: 10, h: 10, r: 0, c: PINK, round: true },
  { x: 18, y: 1.2, w: 16, h: 6, r: -32, c: MINT },
  { x: 27, y: 2.6, w: 14, h: 14, r: 45, c: GOLD, sparkle: true },
  { x: 37, y: 1.4, w: 18, h: 6, r: 60, c: PURPLE },
  { x: 48, y: 2.9, w: 9, h: 9, r: 0, c: ORANGE, round: true },
  { x: 58, y: 1.3, w: 20, h: 7, r: -18, c: GOLD },
  { x: 67, y: 2.7, w: 16, h: 6, r: 38, c: PINK },
  { x: 76, y: 1.5, w: 12, h: 12, r: 45, c: GOLD, sparkle: true },
  { x: 85, y: 2.8, w: 18, h: 6, r: -50, c: MINT },
  { x: 93, y: 1.4, w: 10, h: 10, r: 0, c: PURPLE, round: true },
  { x: 1.8, y: 22, w: 16, h: 6, r: 70, c: ORANGE },
  { x: 2.6, y: 39, w: 12, h: 12, r: 45, c: GOLD, sparkle: true },
  { x: 1.6, y: 56, w: 9, h: 9, r: 0, c: MINT, round: true },
  { x: 2.4, y: 72, w: 18, h: 6, r: -64, c: PINK },
  { x: 96.2, y: 18, w: 9, h: 9, r: 0, c: GOLD, round: true },
  { x: 95.6, y: 34, w: 18, h: 6, r: 52, c: PURPLE },
  { x: 96.4, y: 50, w: 12, h: 12, r: 45, c: GOLD, sparkle: true },
  { x: 95.4, y: 66, w: 16, h: 6, r: -28, c: ORANGE },
  { x: 6, y: 96.4, w: 18, h: 6, r: 30, c: GOLD },
  { x: 22, y: 97.4, w: 9, h: 9, r: 0, c: PURPLE, round: true },
  { x: 74, y: 96.6, w: 16, h: 6, r: -40, c: MINT },
  { x: 89, y: 97.2, w: 12, h: 12, r: 45, c: GOLD, sparkle: true },
]

export type WrapConfettiDensity = 'full' | 'light'

interface WrapFestiveBackdropProps {
  scale?: number
  watermark?: boolean
  animated?: boolean
  density?: WrapConfettiDensity
}

const PIECE_SIZE = 1.5

const pieceMotion = (piece: ConfettiPiece, index: number): CSSProperties => {
  const offset = -((index * 0.73) % 3)
  if (piece.sparkle) {
    return {
      '--wrap-r': `${piece.r}deg`,
      animation: `wrap-twinkle ${1.6 + (index % 4) * 0.4}s ease-in-out ${offset}s infinite both`,
    } as CSSProperties
  }
  return {
    '--wrap-r': `${piece.r}deg`,
    '--wrap-dx': `${index % 2 ? 5 : -5}px`,
    '--wrap-dy': `${piece.round ? -8 : -5}px`,
    '--wrap-spin': `${index % 3 === 0 ? -28 : 24}deg`,
    animation: `wrap-flutter ${2.6 + (index % 5) * 0.55}s ease-in-out ${offset}s infinite both`,
  } as CSSProperties
}

export function WrapFestiveBackdrop({ scale = 1, watermark = true, animated = false, density = 'full' }: WrapFestiveBackdropProps) {
  const size = scale * PIECE_SIZE
  const animClass = animated ? 'wrap-anim' : undefined
  return (
    <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, display: 'flex', overflow: 'hidden' }}>
      <div className={animClass} style={{ position: 'absolute', right: -220 * scale, top: -220 * scale, width: 640 * scale, height: 640 * scale, borderRadius: 9999, background: 'radial-gradient(circle, rgba(245,196,81,0.16), transparent 66%)', ...(animated ? { animation: 'wrap-glow 7s ease-in-out infinite' } : {}) }} />
      <div className={animClass} style={{ position: 'absolute', left: -200 * scale, bottom: -200 * scale, width: 600 * scale, height: 600 * scale, borderRadius: 9999, background: 'radial-gradient(circle, rgba(249,115,22,0.15), transparent 66%)', ...(animated ? { animation: 'wrap-glow 8s ease-in-out -3s infinite' } : {}) }} />
      {watermark ? (
        <div style={{ position: 'absolute', right: -16 * scale, bottom: -64 * scale, display: 'flex', fontSize: 380 * scale, fontWeight: 900, lineHeight: 1, letterSpacing: `${-14 * scale}px`, color: 'rgba(255,255,255,0.04)' }}>2026</div>
      ) : null}
      {PIECES.map((piece, index) => density === 'light' && index % 2 ? null : (
        <div
          key={index}
          className={animClass}
          style={{
            position: 'absolute',
            left: `${piece.x}%`,
            top: `${piece.y}%`,
            width: piece.w * size,
            height: piece.h * size,
            borderRadius: piece.round ? 9999 : piece.sparkle ? 2 * size : 3 * size,
            background: piece.c,
            opacity: piece.sparkle ? 1 : 0.85,
            boxShadow: piece.sparkle ? `0 0 ${18 * size}px rgba(245,196,81,0.75)` : 'none',
            transform: `rotate(${piece.r}deg)`,
            ...(animated ? pieceMotion(piece, index) : {}),
          }}
        />
      ))}
    </div>
  )
}

export function WrapRibbon({ className = 'h-1' }: { className?: string }) {
  return <div aria-hidden className={`wrap-ribbon-bar absolute inset-x-0 top-0 ${className}`} style={{ backgroundImage: WRAP_TOP_BAR }} />
}

const BURST_COLORS = [GOLD, PINK, MINT, PURPLE, ORANGE]

export function WrapConfettiBurst({ pieces = 34 }: { pieces?: number }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: pieces }, (_, index) => {
        const round = index % 4 === 0
        const width = round ? 8 : 6 + (index % 3) * 3
        const height = round ? 8 : 12 + (index % 4) * 3
        return (
          <span
            key={index}
            className="wrap-fall-piece absolute"
            style={{
              left: `${(index * 37 + 7) % 100}%`,
              top: '-6%',
              width,
              height,
              borderRadius: round ? 9999 : 2,
              background: BURST_COLORS[index % BURST_COLORS.length],
              '--wrap-r': `${(index * 47) % 180}deg`,
              '--wrap-dx': `${(index % 2 ? 1 : -1) * (20 + (index % 5) * 12)}px`,
              animation: `wrap-fall ${2.2 + (index % 5) * 0.35}s cubic-bezier(0.25, 0.6, 0.45, 1) ${(index % 9) * 0.11}s 1 both`,
            } as CSSProperties}
          />
        )
      })}
    </div>
  )
}

export const WRAP_BUTTON_GRADIENT = 'from-[#8B5CF6] via-[#F97316] to-[#E0A82E]'

interface WrapPanelProps {
  festive?: boolean
  className?: string
  children: ReactNode
  scale?: number
  watermark?: boolean
  density?: WrapConfettiDensity
}

export function WrapPanel({ festive = true, className = '', children, scale = 0.45, watermark = false, density = 'light' }: WrapPanelProps) {
  if (!festive) {
    return <div className={`rounded-2xl border border-[#23232E] bg-[#12121A] ${className}`}>{children}</div>
  }
  return (
    <div className={`relative overflow-hidden rounded-2xl border border-[#F5C451]/25 ${className}`} style={{ background: WRAP_BACKGROUND }}>
      <div aria-hidden className="pointer-events-none">
        <WrapFestiveBackdrop scale={scale} watermark={watermark} density={density} animated />
      </div>
      <WrapRibbon />
      <div className="relative">{children}</div>
    </div>
  )
}

export function WrapSection({ festive, className = '', festiveClassName = 'p-5', children }: { festive: boolean; className?: string; festiveClassName?: string; children: ReactNode }) {
  if (!festive) return <div className={className}>{children}</div>
  return <WrapPanel className={`${className} ${festiveClassName}`}>{children}</WrapPanel>
}

export function WrapConfettiLayer({ scale = 0.35 }: { scale?: number }) {
  return (
    <>
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <WrapFestiveBackdrop scale={scale} watermark={false} density="light" animated />
      </div>
      <WrapRibbon className="h-0.5" />
    </>
  )
}

export function AskCard({ festive, className = '', children }: { festive: boolean; className?: string; children: ReactNode }) {
  return (
    <WrapPanel festive={festive} className={`mx-auto w-full max-w-lg ${className}`} scale={0.55} watermark density="full">
      {children}
    </WrapPanel>
  )
}

export const WRAP_ROW = 'border-white/10 bg-black/25'
export const WRAP_ROW_ACTIVE = 'border-[#F5C451]/60 bg-[#F5C451]/[0.08]'
