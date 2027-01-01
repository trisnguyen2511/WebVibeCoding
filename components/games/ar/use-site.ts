import { useEffect, useReducer } from 'react'

/** Renders again whenever the building, the battle, the people or the connection change. */
export function useSite(site: { subscribe(f: () => void): () => void } | null) {
  const [, again] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    if (!site) return
    again()
    return site.subscribe(again)
  }, [site])
}
