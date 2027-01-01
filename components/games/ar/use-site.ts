import { useEffect, useReducer } from 'react'
import type { Site } from '@/lib/games/ar/site'

/** Renders again whenever blocks, size, people or the connection change. */
export function useSite(site: Site | null) {
  const [, again] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    if (!site) return
    again()
    return site.subscribe(again)
  }, [site])
}
