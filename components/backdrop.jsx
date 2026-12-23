'use client'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

const VIDEO = 'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260809_012548_ef22562c-c0ae-4816-ad9d-f8922af4e6a7.mp4'

/** The video plays on the home page only. Elsewhere, and for reduced motion, the painted ground behind it is enough. */
export default function Backdrop() {
  const home = usePathname() === '/'
  const video = useRef(null)
  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => still.matches ? video.current?.pause() : video.current?.play().catch(() => {})
    apply()
    still.addEventListener('change', apply)
    return () => still.removeEventListener('change', apply)
  }, [home])
  return (
    <div className={home ? 'bg' : 'bg bg-quiet'} aria-hidden="true">
      {home && <video ref={video} className="bg-video" muted loop playsInline preload="auto" src={VIDEO} />}
    </div>
  )
}
