'use client'
import { useState } from 'react'
import { saveFile } from '@/lib/save-file'
import { Btn } from './ui'

/** Draws a picture, then shares or downloads it. */
export function SaveButton({ make, label, className, tone = 'quiet' }: { make: () => Promise<File>; label: string; className?: string; tone?: 'quiet' | 'plain' | 'primary' }) {
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle')
  return (
    <Btn tone={tone} className={className} disabled={state === 'busy'} onClick={async () => {
      setState('busy')
      try {
        await saveFile(await make())
        setState('idle')
      } catch {
        setState('failed')
      }
    }}>{state === 'failed' ? 'Không tạo được ảnh, bấm thử lại' : label}</Btn>
  )
}
