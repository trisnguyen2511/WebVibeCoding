'use client'
import { useCallback, useEffect, useRef, useState } from 'react'

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // No Clipboard API (plain http, some in-app browsers) or permission refused.
    const el = document.createElement('textarea')
    el.value = text
    el.setAttribute('readonly', '')
    el.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.appendChild(el)
    el.select()
    let ok = false
    try { ok = document.execCommand('copy') } catch { /* unsupported */ }
    el.remove()
    return ok
  }
}

export function useCopyToClipboard(delay = 1500) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>()

  useEffect(() => () => clearTimeout(timer.current), [])

  // `copied` only turns true once the text really is on the clipboard.
  const copy = useCallback(async (text: string) => {
    if (!(await writeClipboard(text))) return
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), delay)
  }, [delay])

  return { copied, copy }
}
