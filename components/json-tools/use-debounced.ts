'use client'
import { useEffect, useState } from 'react'

/** `value`, but only after it has stopped changing for `delay` ms. With 0 it is the value itself. */
export function useDebounced<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    if (delay === 0) { setSettled(value); return }
    const timer = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return delay === 0 ? value : settled
}
