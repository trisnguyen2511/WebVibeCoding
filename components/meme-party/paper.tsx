'use client'
import { useEffect, useRef, useState } from 'react'
import { frontPage, frontPicture, readOut } from '@/lib/meme-party/news'
import type { RoomView } from '@/lib/meme-party/types'
import { saveFile } from '@/lib/save-file'
import { Btn, cx } from './ui'

/** The match in the paper: spins in like in an old film. Shows nothing if the picture cannot be made. */
export function Paper({ view, wide }: { view: RoomView; wide?: boolean }) {
  const [made, setMade] = useState<{ url: string; file: File } | null>(null)
  const latest = useRef(view)
  latest.current = view
  const match = `${view.code}:${view.match}:${view.history.length}`
  useEffect(() => {
    let url = ''
    let gone = false
    frontPicture(latest.current, !!wide).then((file) => {
      if (gone) return
      url = URL.createObjectURL(file)
      setMade({ url, file })
    }).catch(() => undefined)
    return () => { gone = true; if (url) URL.revokeObjectURL(url) }
  }, [match, wide])
  if (!made) return null
  // eslint-disable-next-line @next/next/no-img-element
  const page = <img src={made.url} alt={readOut(frontPage(view))} className={cx('mx-auto shadow-2xl', wide ? 'mk-paper max-h-[94vh] max-w-[94vw]' : 'w-full rounded-lg')} />
  if (wide) return <button type="button" aria-label="Đóng báo" onClick={() => setMade(null)} className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-background/95">{page}</button>
  return (
    <section className="space-y-3">
      <h3 className="font-display text-lg font-bold text-fg">Báo sáng mai</h3>
      {page}
      <Btn className="w-full" onClick={() => void saveFile(made.file).catch(() => undefined)}>🗞️ Gửi báo vô nhóm</Btn>
    </section>
  )
}
