'use client'
import dynamic from 'next/dynamic'
import type { World } from '@/lib/games/ar/world'

const Picture = dynamic(() => import('./house-picture').then((m) => m.HousePicture), { ssr: false })

/** The same picture for the pages: painting it needs the 3D engine, and the page should be there long before that has come. Its place is kept. */
export function HousePicture({ blocks, className }: { blocks: World; className?: string }) {
  return <div className={className}><Picture blocks={blocks} className="h-full w-full" /></div>
}
