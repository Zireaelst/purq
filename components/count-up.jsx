'use client'
import { useEffect, useState } from 'react'

/** Counts up once on load. The real value is what the server renders, so it is right without JavaScript too. */
export default function CountUp({ to, decimals = 0, index = 0 }) {
  const [value, setValue] = useState(to)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let frame
    const start = performance.now() + 480 + index * 90
    const length = 1500 + index * 80
    const tick = now => {
      const t = Math.min(1, Math.max(0, (now - start) / length))
      setValue(to * (1 - (1 - t) ** 3))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [to, index])
  return value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}
