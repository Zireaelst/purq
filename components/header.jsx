'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { REPO } from '@/src/site.mjs'

const LINKS = [['/', 'Home'], ['/demo', 'Demo'], ['/how', 'How it works'], [REPO, 'GitHub']]

export default function Header() {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    const onKey = e => e.key === 'Escape' && close()
    const wide = matchMedia('(min-width: 721px)')
    addEventListener('keydown', onKey)
    wide.addEventListener('change', close)
    return () => { removeEventListener('keydown', onKey); wide.removeEventListener('change', close) }
  }, [open])
  const links = LINKS.map(([href, label], i) => (
    <Link key={href} href={href} style={{ '--i': i }} onClick={() => setOpen(false)} aria-current={href === path ? 'page' : undefined}>{label}</Link>
  ))
  return (
    <>
    {open && <div className="overlay" onClick={() => setOpen(false)} />}
    <header className="header">
      <Link href="/" className="logo" aria-label="Purq home"><img src="/brand/purq-mark.svg" alt="" width="52" height="52" /></Link>
      <nav className="nav" aria-label="Main">{links}</nav>
      <Link href="/demo" className="pill-dark">Try it</Link>
      <button className="burger" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="menu" onClick={() => setOpen(!open)}><i /><i /><i /></button>
      <nav id="menu" className="menu" aria-label="Mobile" hidden={!open}>
        {links}
        <Link href="/demo" className="pill-dark" style={{ '--i': 4 }} onClick={() => setOpen(false)}>Try it</Link>
      </nav>
    </header>
    </>
  )
}
