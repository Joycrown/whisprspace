'use client'

import { useLayoutEffect, useRef, useState } from 'react'

export function useShrinkToFit(maxSteps: number) {
  const frameRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState(0)

  useLayoutEffect(() => {
    const frame = frameRef.current
    const content = contentRef.current
    if (!frame || !content || step >= maxSteps) return
    if (content.offsetHeight > frame.clientHeight) setStep((value) => value + 1)
  }, [step, maxSteps])

  return { frameRef, contentRef, step }
}
