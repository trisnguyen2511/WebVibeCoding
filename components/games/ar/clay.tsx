'use client'
import { useLayoutEffect, type ReactNode } from 'react'
import './clay.css'

/** Everything in here is made of clay, and so is whatever it opens over the page. */
export function Clay({ children }: { children: ReactNode }) {
  useLayoutEffect(() => {
    const all = document.documentElement.classList
    all.add('clay')
    return () => all.remove('clay')
  }, [])
  return <div className="clay">{children}</div>
}
