'use client'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Renders overlays at the end of <body>. ToolShell's <main> is its own stacking layer below the sticky header, so
 * a full-screen panel rendered inside it has its top edge — usually the close button — hidden by the header.
 * Only for content opened by the user (never part of the server-rendered page).
 */
export const Portal = ({ children }: { children: ReactNode }) => createPortal(children, document.body)
