import type { NextRequest } from 'next/server'

// Slows down guessing PINs and passwords: only wrong answers count, so normal use is never blocked.
// Each serverless instance keeps its own list, so this is a brake, not a guarantee.

const MAX_FAILURES = 10
const WINDOW_MS = 5 * 60_000
const failures = new Map<string, number[]>()

const keyOf = (scope: string, req: NextRequest) => `${scope}:${req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'}`

export function tooManyFailures(scope: string, req: NextRequest, now = Date.now()): boolean {
  return (failures.get(keyOf(scope, req)) ?? []).filter((t) => now - t < WINDOW_MS).length >= MAX_FAILURES
}

export function recordFailure(scope: string, req: NextRequest, now = Date.now()): void {
  const key = keyOf(scope, req)
  const recent = (failures.get(key) ?? []).filter((t) => now - t < WINDOW_MS)
  failures.delete(key) // re-inserted last, so the oldest keys are the first to be dropped
  failures.set(key, [...recent, now])
  if (failures.size > 5000) for (const k of Array.from(failures.keys()).slice(0, 1000)) failures.delete(k)
}

export const TOO_MANY = 'Thử sai quá nhiều lần, đợi 5 phút rồi thử lại'
