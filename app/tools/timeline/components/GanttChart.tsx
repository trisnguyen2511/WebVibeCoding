'use client'

import { Portal } from '@/components/portal'
import { useRef, useState, useCallback, useEffect, useMemo } from 'react'
import { GripVertical, ExternalLink, Trash2, ChevronDown, Search, X, ChevronsDown, ChevronsUp } from 'lucide-react'
import type { Task, Sprint, TimeEntry } from '@/lib/timeline-types'
import { TimeEntryModal } from './TimeEntryModal'

const DAY_W       = 38
const ROW_H       = 52    // task row height (slightly taller to fit jiraStatus badge)
const GROUP_H     = 32    // group header row height
const HEADER_H    = 78
const LEFT_MIN    = 260
const LEFT_DEFAULT = 360
/** Below this the task list drops its Hrs and Due columns, so phones still see the chart. */
const LEFT_NARROW  = 240
const PHONE_W      = 640

function localToday(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function dateToIndex(date: string, start: string): number {
  const ms = new Date(date + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()
  return Math.floor(ms / 86400000)
}

function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00')
  d.setDate(d.getDate() + days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function getDayOfWeek(date: string): number {
  return new Date(date + 'T00:00:00').getDay()
}

function fmtDate(date: string): string {
  return new Date(date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function fmtDay(date: string): string {
  return new Date(date + 'T00:00:00').getDate().toString()
}

const STATUS_BAR: Record<string, { actual: string; border: string }> = {
  todo:         { actual: 'bg-zinc-500/70',    border: 'border-zinc-400' },
  'in-progress':{ actual: 'bg-blue-500/80',    border: 'border-blue-400' },
  done:         { actual: 'bg-emerald-500/80', border: 'border-emerald-400' },
  blocked:      { actual: 'bg-red-500/80',     border: 'border-red-400' },
}

const STATUS_DOT: Record<string, string> = {
  todo: 'bg-zinc-500',
  'in-progress': 'bg-blue-400',
  done: 'bg-emerald-400',
  blocked: 'bg-red-400',
}

const STATUS_LABEL: Record<string, string> = {
  todo: 'To Do',
  'in-progress': 'In Progress',
  done: 'Done',
  blocked: 'Blocked',
}

// Colors for parent groups (left border + row tint)
const GROUP_PALETTE = [
  { border: '#3b82f6', bg: 'rgba(59,130,246,0.06)'  },  // blue
  { border: '#8b5cf6', bg: 'rgba(139,92,246,0.06)'  },  // violet
  { border: '#10b981', bg: 'rgba(16,185,129,0.06)'  },  // emerald
  { border: '#f59e0b', bg: 'rgba(245,158,11,0.06)'  },  // amber
  { border: '#ec4899', bg: 'rgba(236,72,153,0.06)'  },  // pink
  { border: '#06b6d4', bg: 'rgba(6,182,212,0.06)'   },  // cyan
]

function jiraStatusBadgeStyle(status: string): string {
  const s = status.toLowerCase()
  if (s.includes('done') || s.includes('closed') || s.includes('resolved'))
    return 'bg-emerald-500/20 text-emerald-400'
  if (s.includes('progress') || s.includes('review') || s.includes('testing'))
    return 'bg-blue-500/20 text-blue-400'
  if (s.includes('block') || s.includes('impediment'))
    return 'bg-red-500/20 text-red-400'
  return 'bg-border/60 text-muted'
}

type DisplayRow =
  | { type: 'header'; parentKey: string; parentTitle: string; count: number; colorIdx: number
      isCollapsed: boolean; link?: string
      estStart?: string; estEnd?: string; actStart?: string; actEnd?: string }
  | { type: 'task';   task: Task; isSubtask: boolean; colorIdx: number; hiddenByCollapse?: boolean }

interface Tooltip {
  x: number; y: number
  task?: Task
  headerRow?: { parentKey: string; parentTitle: string; count: number; colorIdx: number; estStart?: string; estEnd?: string; actStart?: string; actEnd?: string }
  date?: string; entry?: TimeEntry; entryTotalHours?: number
}
interface ContextMenu { x: number; y: number; task: Task; date?: string }

interface DragState {
  type: 'resize-start' | 'resize-end' | 'move' | 'resize-est-start' | 'resize-est-end' | 'move-est'
  taskId: string
  startX: number
  origStart: string
  origEnd: string
}

interface DragPreview {
  taskId: string
  estStart?: string; estEnd?: string
  actStart?: string; actEnd?: string
}

interface Props {
  projectId: string
  tasks: Task[]
  sprints: Sprint[]
  timelineStart: string
  timelineEnd: string
  onUpdateTask: (task: Task) => void
  onUpdateEntry: (taskId: string, entry: TimeEntry) => void
  onDeleteEntry: (taskId: string, entryId: string) => void
  onEditTask: (task: Task) => void
  onDeleteTask?: (id: string) => void
  onReorderTasks?: (tasks: Task[]) => void
  onExport?: () => void
}

// ── Quick Estimate Modal ──────────────────────────────────────
function QuickEstimateModal({ task, date, onSave, onClose }: {
  task: Task; date: string
  onSave: (start: string, end: string, hours?: number) => void
  onClose: () => void
}) {
  const [startDate, setStartDate] = useState(task.estimateStartDate ?? date)
  const [endDate,   setEndDate]   = useState(task.estimateEndDate   ?? addDays(date, 6))
  const [hours,     setHours]     = useState(task.estimateHours?.toString() ?? '')

  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  function doSave() {
    if (startDate && endDate && startDate <= endDate)
      onSave(startDate, endDate, hours && Number(hours) > 0 ? Number(hours) : undefined)
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { onCloseRef.current(); return }
      if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) { doSave() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startDate, endDate, hours])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}>
      <div className="rounded-xl border border-border bg-surface p-5 w-80 space-y-4 shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <h3 className="font-display font-semibold text-fg text-sm">Set Estimate</h3>
        <p className="text-xs text-muted truncate">
          {task.jiraKey && <span className="font-mono text-accent-soft">{task.jiraKey} — </span>}
          {task.title}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-muted block mb-1">Start</label>
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-fg focus:border-accent focus:outline-none" />
          </div>
          <div>
            <label className="text-xs text-muted block mb-1">End</label>
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-fg focus:border-accent focus:outline-none" />
          </div>
        </div>
        <div>
          <label className="text-xs text-muted block mb-1">Est. Hours</label>
          <input type="number" min={0} step={0.5} value={hours} onChange={e => setHours(e.target.value)}
            placeholder="0"
            className="w-full rounded-lg border border-border bg-background px-2 py-1.5 text-xs text-fg font-mono focus:border-accent focus:outline-none" />
        </div>
        <div className="flex gap-2">
          <button onClick={onClose}
            className="flex-1 rounded-lg border border-border py-2 text-xs text-muted hover:text-fg transition-colors">
            Cancel
          </button>
          <button
            onClick={doSave}
            disabled={!startDate || !endDate || startDate > endDate || (hours !== '' && Number(hours) < 0)}
            className="flex-1 rounded-lg bg-accent py-2 text-xs font-medium text-white hover:bg-accent/90 transition-colors disabled:opacity-40">
            Save
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Main component ────────────────────────────────────────────
export function GanttChart({
  projectId, tasks, sprints, timelineStart, timelineEnd,
  onUpdateTask, onUpdateEntry, onDeleteEntry, onEditTask, onDeleteTask, onReorderTasks,
  onExport,
}: Props) {
  const leftRef      = useRef<HTMLDivElement>(null)
  const rightRef     = useRef<HTMLDivElement>(null)
  const headerRef    = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const dragRef      = useRef<DragState | null>(null)
  const panelDragRef = useRef<{ startX: number; startW: number } | null>(null)
  const rafRef       = useRef<number | null>(null)
  const tasksRef        = useRef(tasks)
  const onUpdateTaskRef = useRef(onUpdateTask)
  const onExportRef     = useRef(onExport)
  const hoveredCellRef  = useRef<{ task: Task; date: string } | null>(null)

  const searchInputRef = useRef<HTMLInputElement>(null)

  const [leftW,        setLeftW]        = useState(() => (window.innerWidth < PHONE_W ? Math.round(window.innerWidth * 0.4) : LEFT_DEFAULT))
  const [searchQuery,  setSearchQuery]  = useState('')
  const [tooltip,      setTooltip]      = useState<Tooltip | null>(null)
  const [ctxMenu,      setCtxMenu]      = useState<ContextMenu | null>(null)
  const [entryModal,   setEntryModal]   = useState<{ task: Task; date: string; entry?: TimeEntry } | null>(null)
  const [estModal,     setEstModal]     = useState<{ task: Task; date: string } | null>(null)
  const [hoveredRow,   setHoveredRow]   = useState<string | null>(null)
  const [dragPreview,  setDragPreview]  = useState<DragPreview | null>(null)
  // List reorder drag
  const [listDragIdx,  setListDragIdx]  = useState<number | null>(null)
  const [listDropIdx,  setListDropIdx]  = useState<number | null>(null)
  // Collapse/expand parent groups — persisted to localStorage
  const [collapsedParents, setCollapsedParents] = useState<Set<string>>(() => {
    try {
      const raw = localStorage.getItem(`timeline:collapsed:${projectId}`)
      return raw ? new Set<string>(JSON.parse(raw) as string[]) : new Set()
    } catch { return new Set() }
  })

  // Re-load from localStorage when projectId changes (e.g. after navigation)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`timeline:collapsed:${projectId}`)
      setCollapsedParents(raw ? new Set<string>(JSON.parse(raw) as string[]) : new Set())
    } catch { setCollapsedParents(new Set()) }
  }, [projectId])

  function toggleParent(key: string) {
    setCollapsedParents(prev => {
      const s = new Set(prev)
      if (s.has(key)) s.delete(key); else s.add(key)
      return s
    })
  }

  function collapseAll() {
    const keys = tasks.map(t => t.parentKey).filter((k): k is string => !!k)
    setCollapsedParents(new Set(keys))
  }

  function expandAll() {
    setCollapsedParents(new Set())
  }

  // Persist collapsed state to localStorage whenever it changes
  useEffect(() => {
    try {
      localStorage.setItem(`timeline:collapsed:${projectId}`, JSON.stringify(Array.from(collapsedParents)))
    } catch { /* noop */ }
  }, [collapsedParents, projectId])

  // Keep refs in sync so drag/keyboard handlers always see latest values
  useEffect(() => { tasksRef.current = tasks }, [tasks])
  useEffect(() => { onUpdateTaskRef.current = onUpdateTask }, [onUpdateTask])
  useEffect(() => { onExportRef.current = onExport }, [onExport])

  const totalDays  = dateToIndex(timelineEnd, timelineStart) + 1
  const todayIndex = dateToIndex(localToday(), timelineStart)
  const days = useMemo(() => Array.from({ length: totalDays }, (_, i) => addDays(timelineStart, i)), [totalDays, timelineStart])

  // ── Build display rows (group subtasks under parents) ───────
  const displayRows = useMemo<DisplayRow[]>(() => {
    const byParent = new Map<string, Task[]>()
    const standalone: Task[] = []
    for (const task of tasks) {
      if (task.parentKey) {
        const arr = byParent.get(task.parentKey) ?? []
        arr.push(task)
        byParent.set(task.parentKey, arr)
      } else {
        standalone.push(task)
      }
    }
    // A task whose jiraKey matches a parentKey is already represented as the group header — skip it as standalone
    const parentKeySet = new Set(byParent.keys())
    const rows: DisplayRow[] = standalone
      .filter(t => !t.jiraKey || !parentKeySet.has(t.jiraKey))
      .map(t => ({ type: 'task', task: t, isSubtask: false, colorIdx: -1 }))
    let colorIdx = 0
    for (const [parentKey, children] of Array.from(byParent)) {
      const parentTitle = children[0].parentTitle ?? parentKey
      const isCollapsed = collapsedParents.has(parentKey)
      const estDates = children.flatMap(t => [t.estimateStartDate, t.estimateEndDate]).filter(Boolean) as string[]
      const actDates = children.flatMap(t => [t.actualStartDate,   t.actualEndDate  ]).filter(Boolean) as string[]
      // Infer parent Jira link from first child that has a link (replace its key with parentKey)
      const firstChildLink = children.find(t => t.link)?.link
      const parentLink = firstChildLink
        ? firstChildLink.replace(/\/browse\/[^/?#]+/, `/browse/${parentKey}`)
        : undefined
      rows.push({
        type: 'header', parentKey, parentTitle, count: children.length, colorIdx, isCollapsed,
        link: parentLink,
        estStart: estDates.length ? estDates.reduce((a, b) => a < b ? a : b) : undefined,
        estEnd:   estDates.length ? estDates.reduce((a, b) => a > b ? a : b) : undefined,
        actStart: actDates.length ? actDates.reduce((a, b) => a < b ? a : b) : undefined,
        actEnd:   actDates.length ? actDates.reduce((a, b) => a > b ? a : b) : undefined,
      })
      for (const task of children) rows.push({ type: 'task', task, isSubtask: true, colorIdx, hiddenByCollapse: isCollapsed })
      colorIdx++
    }
    return rows
  }, [tasks, collapsedParents])

  // ── Search filter ────────────────────────────────────────────
  const filteredDisplayRows = useMemo<DisplayRow[]>(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return displayRows

    const matchingTaskIds   = new Set<string>()
    const matchingParentKeys = new Set<string>()

    // Tasks whose key, title, parentKey or parentTitle matches
    for (const task of tasks) {
      if (
        task.title.toLowerCase().includes(q) ||
        (task.jiraKey     ?? '').toLowerCase().includes(q) ||
        (task.parentKey   ?? '').toLowerCase().includes(q) ||
        (task.parentTitle ?? '').toLowerCase().includes(q)
      ) {
        matchingTaskIds.add(task.id)
        if (task.parentKey) matchingParentKeys.add(task.parentKey)
      }
    }

    // If a group header key/title matches, include all its children
    for (const row of displayRows) {
      if (row.type === 'header') {
        if (row.parentKey.toLowerCase().includes(q) || row.parentTitle.toLowerCase().includes(q)) {
          matchingParentKeys.add(row.parentKey)
          for (const task of tasks) {
            if (task.parentKey === row.parentKey) matchingTaskIds.add(task.id)
          }
        }
      }
    }

    return displayRows
      .filter(row => {
        if (row.type === 'header') return matchingParentKeys.has(row.parentKey)
        return matchingTaskIds.has(row.task.id)
      })
      .map(row =>
        row.type === 'task' && row.hiddenByCollapse ? { ...row, hiddenByCollapse: false } : row
      )
  }, [displayRows, searchQuery, tasks])

  // ── Scroll sync ──────────────────────────────────────────────
  const syncScroll = useCallback((from: 'left' | 'right') => {
    if (from === 'left' && rightRef.current && leftRef.current)
      rightRef.current.scrollTop = leftRef.current.scrollTop
    if (from === 'right' && leftRef.current && rightRef.current)
      leftRef.current.scrollTop = rightRef.current.scrollTop
  }, [])

  const syncHeaderScroll = useCallback((scrollLeft: number) => {
    if (headerRef.current) headerRef.current.scrollLeft = scrollLeft
  }, [])

  // ── Bar drag ─────────────────────────────────────────────────
  const startBarDrag = useCallback((e: React.MouseEvent, task: Task, type: DragState['type']) => {
    e.preventDefault(); e.stopPropagation()
    dragRef.current = {
      type, taskId: task.id, startX: e.clientX,
      origStart: type.includes('est') ? (task.estimateStartDate ?? '') : (task.actualStartDate ?? ''),
      origEnd:   type.includes('est') ? (task.estimateEndDate   ?? '') : (task.actualEndDate   ?? ''),
    }
  }, [])

  useEffect(() => {
    function onMove(e: MouseEvent) {
      if (!dragRef.current) return
      const { type, taskId, startX, origStart, origEnd } = dragRef.current
      const delta = Math.round((e.clientX - startX) / DAY_W)
      const task = tasksRef.current.find(t => t.id === taskId)
      if (!task) return

      // Throttle visual updates to rAF — no persist yet
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null
        if (type === 'resize-start') {
          const s = origStart ? addDays(origStart, delta) : undefined
          if (task.actualEndDate && s && s > task.actualEndDate) return
          setDragPreview({ taskId, actStart: s, actEnd: task.actualEndDate })
        } else if (type === 'resize-end') {
          const en = origEnd ? addDays(origEnd, delta) : undefined
          if (task.actualStartDate && en && en < task.actualStartDate) return
          setDragPreview({ taskId, actStart: task.actualStartDate, actEnd: en })
        } else if (type === 'move') {
          setDragPreview({
            taskId,
            actStart: origStart ? addDays(origStart, delta) : undefined,
            actEnd:   origEnd   ? addDays(origEnd,   delta) : undefined,
          })
        } else if (type === 'resize-est-start') {
          const s = origStart ? addDays(origStart, delta) : undefined
          if (task.estimateEndDate && s && s > task.estimateEndDate) return
          setDragPreview({ taskId, estStart: s, estEnd: task.estimateEndDate })
        } else if (type === 'resize-est-end') {
          const en = origEnd ? addDays(origEnd, delta) : undefined
          if (task.estimateStartDate && en && en < task.estimateStartDate) return
          setDragPreview({ taskId, estStart: task.estimateStartDate, estEnd: en })
        } else if (type === 'move-est') {
          setDragPreview({
            taskId,
            estStart: origStart ? addDays(origStart, delta) : undefined,
            estEnd:   origEnd   ? addDays(origEnd,   delta) : undefined,
          })
        }
      })
    }

    function onUp(e: MouseEvent) {
      if (rafRef.current !== null) { cancelAnimationFrame(rafRef.current); rafRef.current = null }
      if (dragRef.current) {
        const { type, taskId, startX, origStart, origEnd } = dragRef.current
        const delta = Math.round((e.clientX - startX) / DAY_W)
        const task = tasksRef.current.find(t => t.id === taskId)
        if (task) {
          const now = new Date().toISOString()
          if (type === 'resize-start') {
            const s = origStart ? addDays(origStart, delta) : undefined
            if (!(task.actualEndDate && s && s > task.actualEndDate))
              onUpdateTaskRef.current({ ...task, actualStartDate: s, updatedAt: now })
          } else if (type === 'resize-end') {
            const en = origEnd ? addDays(origEnd, delta) : undefined
            if (!(task.actualStartDate && en && en < task.actualStartDate))
              onUpdateTaskRef.current({ ...task, actualEndDate: en, updatedAt: now })
          } else if (type === 'move') {
            onUpdateTaskRef.current({
              ...task,
              actualStartDate: origStart ? addDays(origStart, delta) : undefined,
              actualEndDate:   origEnd   ? addDays(origEnd,   delta) : undefined,
              updatedAt: now,
            })
          } else if (type === 'resize-est-start') {
            const s = origStart ? addDays(origStart, delta) : undefined
            if (!(task.estimateEndDate && s && s > task.estimateEndDate))
              onUpdateTaskRef.current({ ...task, estimateStartDate: s, updatedAt: now })
          } else if (type === 'resize-est-end') {
            const en = origEnd ? addDays(origEnd, delta) : undefined
            if (!(task.estimateStartDate && en && en < task.estimateStartDate))
              onUpdateTaskRef.current({ ...task, estimateEndDate: en, updatedAt: now })
          } else if (type === 'move-est') {
            onUpdateTaskRef.current({
              ...task,
              estimateStartDate: origStart ? addDays(origStart, delta) : undefined,
              estimateEndDate:   origEnd   ? addDays(origEnd,   delta) : undefined,
              updatedAt: now,
            })
          }
        }
      }
      dragRef.current = null
      setDragPreview(null)
    }

    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp) }
  }, []) // stable: reads tasks/onUpdateTask through refs

  // ── Panel resize (mouse, pen and touch) ──────────────────────
  const narrow = leftW < LEFT_NARROW
  const cols = (first: string) => (narrow ? `${first} 1fr` : `${first} 1fr 48px 52px`)

  function resizePanel(clientX: number) {
    if (!panelDragRef.current) return
    const total = containerRef.current?.clientWidth ?? window.innerWidth
    const min = total < PHONE_W ? 110 : LEFT_MIN
    const width = panelDragRef.current.startW + (clientX - panelDragRef.current.startX)
    setLeftW(Math.max(min, Math.min(total - 80, width)))
  }

  // ── Scroll to today on mount ─────────────────────────────────
  useEffect(() => {
    if (rightRef.current && todayIndex > 0) {
      const targetScroll = Math.max(0, todayIndex * DAY_W - rightRef.current.clientWidth / 2)
      rightRef.current.scrollLeft = targetScroll
      if (headerRef.current) headerRef.current.scrollLeft = targetScroll
    }
  }, [todayIndex])

  // ── Wheel → horizontal scroll (mouse wheel scrolls timeline left/right) ──
  useEffect(() => {
    const el = rightRef.current
    if (!el) return
    function onWheel(e: WheelEvent) {
      // Let natural horizontal scroll (trackpad swipe) pass through
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      e.preventDefault()
      el!.scrollLeft += e.deltaY
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // ── Close context menu ───────────────────────────────────────
  useEffect(() => {
    if (!ctxMenu) return
    function close() { setCtxMenu(null) }
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [ctxMenu])

  // ── Cell keyboard shortcuts (active while hovering a right-panel cell) ──
  // x = export  |  e = set estimate  |  a = log actual  |  d = set due date
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const cell = hoveredCellRef.current
      if (!cell || e.ctrlKey || e.metaKey || e.altKey) return
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      const { task, date } = cell
      switch (e.key.toLowerCase()) {
        case 'e':
          e.preventDefault()
          setEstModal({ task, date })
          break
        case 'a':
          e.preventDefault()
          setEntryModal({ task, date, entry: task.timeEntries.find(en => en.date === date) })
          break
        case 'd':
          e.preventDefault()
          onUpdateTaskRef.current({ ...task, dueDate: task.dueDate === date ? undefined : date, updatedAt: new Date().toISOString() })
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, []) // stable: reads task/date/handlers via refs

  // ── F key → focus search ─────────────────────────────────────
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== 'f' || e.ctrlKey || e.metaKey || e.altKey) return
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      e.preventDefault()
      searchInputRef.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // ── Month / Sprint header groups ─────────────────────────────
  const monthGroups = useMemo(() => {
    const groups: { label: string; start: number; count: number }[] = []
    let curMonth = ''; let curStart = 0
    days.forEach((d, i) => {
      const m = new Date(d + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
      if (m !== curMonth) {
        if (curMonth) groups.push({ label: curMonth, start: curStart, count: i - curStart })
        curMonth = m; curStart = i
      }
    })
    if (curMonth) groups.push({ label: curMonth, start: curStart, count: days.length - curStart })
    return groups
  }, [days])

  function totalLogged(task: Task) {
    return task.timeEntries.reduce((s, e) => s + e.hours, 0)
  }

  const rowTops = useMemo(() => {
    const tops: number[] = []
    let acc = 0
    for (const r of filteredDisplayRows) { tops.push(acc); acc += rowHeight(r) }
    return tops
  }, [filteredDisplayRows]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── List reorder drag ────────────────────────────────────────
  function isValidListDrop(dragIdx: number, dropIdx: number): boolean {
    if (dragIdx === dropIdx) return false
    const dragged = displayRows[dragIdx]
    const target  = displayRows[dropIdx]
    if (!dragged || !target) return false
    // Header drag: swap with another header group
    if (dragged.type === 'header') {
      return target.type === 'header' && target.parentKey !== dragged.parentKey
    }
    if (dragged.type === 'task' && dragged.isSubtask) {
      // Subtasks: only within same parent group
      if (target.type === 'header') return target.colorIdx === dragged.colorIdx
      if (target.type === 'task' && target.isSubtask) return target.colorIdx === dragged.colorIdx
      return false
    }
    // Standalone tasks: only among other standalone tasks or before a header group
    if (target.type === 'task' && !target.isSubtask) return true
    if (target.type === 'header') return true
    return false
  }

  function handleListDrop(dropIdx: number) {
    if (listDragIdx === null || !onReorderTasks) return
    if (!isValidListDrop(listDragIdx, dropIdx)) { setListDragIdx(null); setListDropIdx(null); return }

    const dragged = displayRows[listDragIdx]

    if (dragged.type === 'header') {
      // Reorder entire groups by parentKey
      const groupOrder: string[] = []
      for (const row of displayRows) {
        if (row.type === 'header') groupOrder.push(row.parentKey)
      }
      const targetRow = displayRows[dropIdx]
      if (targetRow?.type !== 'header') { setListDragIdx(null); setListDropIdx(null); return }
      const fromIdx = groupOrder.indexOf(dragged.parentKey)
      const toIdx   = groupOrder.indexOf(targetRow.parentKey)
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) { setListDragIdx(null); setListDropIdx(null); return }
      const newGroupOrder = [...groupOrder]
      newGroupOrder.splice(fromIdx, 1)
      newGroupOrder.splice(toIdx, 0, dragged.parentKey)

      let orderIdx = 0
      const orderMap = new Map<string, number>()
      for (const pk of newGroupOrder) {
        tasks.filter(t => t.parentKey === pk).sort((a, b) => a.order - b.order).forEach(t => orderMap.set(t.id, orderIdx++))
      }
      tasks.filter(t => !t.parentKey).sort((a, b) => a.order - b.order).forEach(t => orderMap.set(t.id, orderIdx++))
      onReorderTasks(tasks.map(t => orderMap.has(t.id) ? { ...t, order: orderMap.get(t.id)! } : t))
      setListDragIdx(null); setListDropIdx(null)
      return
    }

    if (dragged.type !== 'task') return

    // Build new row order
    const rows = [...displayRows]
    const [removed] = rows.splice(listDragIdx, 1)
    const adjustedDrop = dropIdx > listDragIdx ? dropIdx - 1 : dropIdx
    rows.splice(adjustedDrop, 0, removed)

    if (dragged.isSubtask) {
      // Reassign order for this group's subtasks only
      const groupRows = rows.filter(r => r.type === 'task' && r.isSubtask && r.colorIdx === dragged.colorIdx)
      const updated = tasks.map(t => {
        const idx = groupRows.findIndex(r => r.type === 'task' && r.task.id === t.id)
        return idx >= 0 ? { ...t, order: idx } : t
      })
      onReorderTasks(updated)
    } else {
      // Reassign order for standalone tasks only
      const standaloneRows = rows.filter(r => r.type === 'task' && !r.isSubtask)
      const updated = tasks.map(t => {
        const idx = standaloneRows.findIndex(r => r.type === 'task' && r.task.id === t.id)
        return idx >= 0 ? { ...t, order: idx } : t
      })
      onReorderTasks(updated)
    }
    setListDragIdx(null); setListDropIdx(null)
  }

  // ── Helpers ──────────────────────────────────────────────────
  function rowHeight(row: DisplayRow) {
    if (row.type === 'task' && row.hiddenByCollapse) return 0
    if (row.type === 'header') return GROUP_H
    return ROW_H
  }

  return (
    <div ref={containerRef}
      className="flex h-full min-h-0 overflow-hidden rounded-xl border border-border bg-background select-none">

      {/* ─── LEFT PANEL ─── */}
      <div className="flex flex-col shrink-0 border-r border-border" style={{ width: leftW }}>

        {/* Left header — search + column labels, same height as right timeline header */}
        <div className="flex flex-col bg-surface border-b border-border shrink-0" style={{ height: HEADER_H }}>

          {/* Search row */}
          <div className="flex items-center gap-2 px-3 pt-2.5 pb-1">
            <Search size={11} className={`shrink-0 transition-colors duration-150 ${searchQuery ? 'text-accent-soft' : 'text-muted/35'}`} />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Escape') { setSearchQuery(''); searchInputRef.current?.blur() }
              }}
              placeholder="Filter by key or name…"
              className="flex-1 min-w-0 bg-transparent text-[11px] text-fg placeholder:text-muted/30 outline-none"
            />
            {searchQuery ? (
              <>
                <span className="text-[10px] text-muted/50 font-mono shrink-0">
                  {filteredDisplayRows.filter(r => r.type === 'task').length}
                </span>
                <button
                  onClick={() => setSearchQuery('')}
                  className="text-muted/50 hover:text-fg transition-colors shrink-0">
                  <X size={10} />
                </button>
              </>
            ) : (
              <kbd className="text-[9px] font-mono text-muted/25 rounded bg-border/30 px-1 shrink-0">F</kbd>
            )}
          </div>

          {/* Column labels */}
          <div className="flex items-end px-3 pb-2 flex-1 gap-2">
            <div className="grid flex-1 gap-1 text-[10px] font-semibold uppercase tracking-wider text-fg/60"
              style={{ gridTemplateColumns: cols('16px') }}>
              <span /><span>Task</span>
              <span className={narrow ? 'hidden' : 'text-right'}>Hrs</span>
              <span className={narrow ? 'hidden' : 'text-right'}>Due</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={expandAll}
                title="Expand all groups"
                className="flex items-center gap-0.5 rounded px-1 py-0.5 text-[9px] font-mono text-muted/50 hover:text-accent-soft hover:bg-border/40 transition-colors">
                <ChevronsDown size={10} />
              </button>
              <button
                onClick={collapseAll}
                title="Collapse all groups"
                className="flex items-center gap-0.5 rounded px-1 py-0.5 text-[9px] font-mono text-muted/50 hover:text-accent-soft hover:bg-border/40 transition-colors">
                <ChevronsUp size={10} />
              </button>
            </div>
          </div>
        </div>

        {/* Left rows */}
        <div className="relative flex-1 min-h-0">
        <div ref={leftRef} className="absolute inset-0 overflow-y-auto overflow-x-hidden"
          onScroll={() => syncScroll('left')}
          style={{ scrollbarWidth: 'none' }}>
          {filteredDisplayRows.length === 0 && searchQuery.trim() && (
            <div className="flex flex-col items-center justify-center py-12 gap-2">
              <Search size={18} className="text-muted/30" />
              <p className="text-xs text-muted/50">No matches</p>
            </div>
          )}
          {filteredDisplayRows.map((row, ri) => {
            const isDragTarget = !searchQuery && listDropIdx === ri && listDragIdx !== null && isValidListDrop(listDragIdx, ri)
            const dropLineStyle = isDragTarget ? { boxShadow: 'inset 0 2px 0 #7C3AED' } : {}

            if (row.type === 'header') {
              const pal = GROUP_PALETTE[row.colorIdx % GROUP_PALETTE.length]
              return (
                <div key={`gh-${row.parentKey}`}
                  draggable={!!onReorderTasks && !searchQuery}
                  className={`grid items-center border-b border-border/60 transition-shadow duration-100 hover:brightness-110 ${onReorderTasks && !searchQuery ? 'cursor-grab' : 'cursor-pointer'} ${listDragIdx === ri ? 'opacity-40' : ''}`}
                  style={{ gridTemplateColumns: cols('20px'), height: GROUP_H, borderLeftWidth: 3, borderLeftColor: pal.border, background: pal.bg, paddingLeft: 8, paddingRight: 12, ...dropLineStyle }}
                  onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; setListDragIdx(ri); setListDropIdx(null) }}
                  onDragEnd={() => { setListDragIdx(null); setListDropIdx(null) }}
                  onClick={e => {
                    if (listDragIdx !== null) return
                    if ((e.ctrlKey || e.metaKey) && row.link) {
                      window.open(row.link, '_blank', 'noopener,noreferrer')
                    } else {
                      toggleParent(row.parentKey)
                    }
                  }}
                  onMouseEnter={e => setTooltip({ x: e.clientX + 16, y: e.clientY, headerRow: row })}
                  onMouseMove={e => setTooltip(prev => prev ? { ...prev, x: e.clientX + 16, y: e.clientY } : null)}
                  onMouseLeave={() => setTooltip(null)}
                  onDragOver={e => { e.preventDefault(); setListDropIdx(ri) }}
                  onDragLeave={() => setListDropIdx(null)}
                  onDrop={() => handleListDrop(ri)}>
                  <span className="shrink-0 transition-transform duration-200"
                    style={{ color: pal.border, display: 'inline-flex', transform: row.isCollapsed ? 'rotate(-90deg)' : 'rotate(0deg)' }}>
                    <ChevronDown size={13} />
                  </span>
                  <div className="min-w-0 pr-1">
                    <div className="flex items-center gap-1">
                      <span className="font-mono text-[10px]" style={{ color: pal.border }}>{row.parentKey}</span>
                      {row.link && <ExternalLink size={9} className="text-muted/50" />}
                    </div>
                    <p className="text-xs font-semibold text-fg truncate leading-snug">{row.parentTitle}</p>
                  </div>
                  <div className={narrow ? 'hidden' : 'text-right'}>
                    <span className="font-mono text-[10px] text-muted">{row.count}t</span>
                  </div>
                  <div className={narrow ? 'hidden' : ''} />
                </div>
              )
            }

            const { task, isSubtask, colorIdx } = row
            const logged = totalLogged(task)
            const isHovered = hoveredRow === task.id
            const pal = colorIdx >= 0 ? GROUP_PALETTE[colorIdx % GROUP_PALETTE.length] : null
            const isBeingDragged = !searchQuery && listDragIdx === ri
            const canDrag = !!onReorderTasks && !searchQuery

            const isHidden = !!row.hiddenByCollapse
            return (
              <div key={task.id}
                draggable={canDrag && !isHidden}
                className={`group relative grid items-center border-b border-border/40 cursor-pointer ${isHidden ? '' : `transition-all duration-150 ${isHovered && !isBeingDragged ? 'bg-surface' : 'hover:bg-surface/60'}`} ${isBeingDragged ? 'opacity-40 scale-[0.98]' : ''}`}
                style={{
                  gridTemplateColumns: cols('16px'),
                  height: isHidden ? 0 : ROW_H,
                  opacity: isHidden ? 0 : 1,
                  overflow: 'hidden',
                  pointerEvents: isHidden ? 'none' : 'auto',
                  transition: 'height 200ms ease, opacity 150ms ease',
                  paddingLeft: isSubtask ? 20 : 12,
                  paddingRight: 12,
                  borderLeftWidth: isSubtask && pal ? 3 : 0,
                  borderLeftColor: pal?.border,
                  ...dropLineStyle,
                }}
                onMouseEnter={e => { if (isHidden) return; setHoveredRow(task.id); setTooltip({ x: e.clientX + 16, y: e.clientY, task }) }}
                onMouseMove={e => { if (isHidden) return; setTooltip(prev => prev ? { ...prev, x: e.clientX + 16, y: e.clientY } : null) }}
                onMouseLeave={() => { setHoveredRow(null); setTooltip(null) }}
                onDragStart={e => { e.dataTransfer.effectAllowed = 'move'; setListDragIdx(ri); setListDropIdx(null) }}
                onDragOver={e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setListDropIdx(ri) }}
                onDragLeave={() => setListDropIdx(null)}
                onDrop={() => handleListDrop(ri)}
                onDragEnd={() => { setListDragIdx(null); setListDropIdx(null) }}
                onClick={e => {
                  if (listDragIdx !== null) return
                  if ((e.ctrlKey || e.metaKey) && task.link) {
                    window.open(task.link, '_blank', 'noopener,noreferrer')
                  } else {
                    onEditTask(task)
                  }
                }}
                onContextMenu={e => { e.preventDefault(); setCtxMenu({ x: e.clientX, y: e.clientY, task }) }}
              >
                {/* Drag handle / Status dot */}
                {canDrag && isHovered && !isBeingDragged
                  ? <GripVertical size={12} className="text-muted/60 cursor-grab shrink-0" />
                  : <span className={`h-2 w-2 rounded-full shrink-0 ${STATUS_DOT[task.status]}`} />
                }

                {/* Title area */}
                <div className="min-w-0 pr-1">
                  {task.jiraKey && (
                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="font-mono text-[10px] text-accent-soft">{task.jiraKey}</span>
                      {task.jiraStatus && (
                        <span className={`text-[9px] px-1 py-0.5 rounded font-medium leading-none ${jiraStatusBadgeStyle(task.jiraStatus)}`}>
                          {task.jiraStatus}
                        </span>
                      )}
                      {task.link && isHovered && (
                        <ExternalLink size={9} className="text-muted/60" />
                      )}
                    </div>
                  )}
                  <p className={`text-xs text-fg leading-snug ${narrow && !task.jiraKey ? 'line-clamp-2' : 'truncate'}`}>{task.title}</p>
                </div>

                {/* Hours */}
                <div className={narrow ? 'hidden' : 'text-right'}>
                  <span className="font-mono text-[11px] text-fg">
                    {logged > 0 ? `${logged}h` : task.estimateHours ? `~${task.estimateHours}h` : '—'}
                  </span>
                </div>

                {/* Due date */}
                <div className={narrow ? 'hidden' : 'text-right'}>
                  <span className={`font-mono text-[11px] ${task.dueDate && task.dueDate < localToday() && task.status !== 'done' ? 'text-red-400' : 'text-muted'}`}>
                    {task.dueDate ? task.dueDate.slice(5) : '—'}
                  </span>
                </div>

                {/* Delete button (hover) */}
                {isHovered && onDeleteTask && (
                  <button
                    className="absolute right-1 top-1/2 -translate-y-1/2 p-1 text-muted/40 hover:text-red-400 transition-colors rounded"
                    onClick={e => { e.stopPropagation(); onDeleteTask(task.id) }}
                    title="Delete task">
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
            )
          })}
          <div style={{ height: 48 }} />
        </div>
        </div>
      </div>

      {/* ─── RESIZE HANDLE ─── */}
      <div
        className="relative z-[5] w-1 hover:w-1.5 bg-border hover:bg-accent/60 cursor-col-resize touch-none transition-all duration-150 shrink-0 flex items-center justify-center after:absolute after:inset-y-0 after:-inset-x-2 [@media(hover:none)]:after:-inset-x-3"
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); panelDragRef.current = { startX: e.clientX, startW: leftW } }}
        onPointerMove={e => resizePanel(e.clientX)}
        onPointerUp={() => { panelDragRef.current = null }}
        onPointerCancel={() => { panelDragRef.current = null }}>
        <GripVertical size={10} className="text-muted/50" />
      </div>

      {/* ─── RIGHT PANEL ─── */}
      <div className="flex flex-col flex-1 min-w-0">

        {/* Timeline header */}
        <div ref={headerRef} className="overflow-x-hidden border-b border-border bg-surface shrink-0"
          style={{ height: HEADER_H }}>
          <div style={{ width: totalDays * DAY_W, position: 'relative', height: HEADER_H }}>
            {monthGroups.map((g, i) => (
              <div key={i}
                className="absolute top-0 text-[10px] text-fg/80 font-semibold uppercase tracking-wider border-r border-border/50 flex items-center px-2"
                style={{ left: g.start * DAY_W, width: g.count * DAY_W, height: 20 }}>
                {g.label}
              </div>
            ))}
            {sprints.map(sprint => {
              const s = Math.max(0, dateToIndex(sprint.startDate, timelineStart))
              const e = Math.min(totalDays - 1, dateToIndex(sprint.endDate, timelineStart))
              if (e < 0 || s >= totalDays) return null
              return (
                <div key={sprint.id}
                  className="absolute flex items-center px-2 bg-accent/20 border-l-2 border-accent/70"
                  style={{ left: s * DAY_W, width: (e - s + 1) * DAY_W, top: 20, height: 20 }}>
                  <span className="text-[10px] text-accent-soft font-semibold truncate">{sprint.name}</span>
                </div>
              )
            })}
            {days.map((day, i) => {
              const dow       = getDayOfWeek(day)
              const isWeekend = dow === 0 || dow === 6
              const isToday   = i === todayIndex
              const dayLetter = ['S', 'M', 'T', 'W', 'T', 'F', 'S'][dow]
              return (
                <div key={day}
                  className={`absolute border-r border-border/20 font-mono ${
                    isToday ? 'text-red-400' : isWeekend ? 'text-muted/50' : 'text-fg/60'
                  }`}
                  style={{ left: i * DAY_W, width: DAY_W, bottom: 0, height: 38 }}>
                  {/* Weekday letter */}
                  <div className={`flex items-center justify-center text-[9px] font-semibold tracking-wider leading-none ${
                    isToday ? 'text-red-400' : isWeekend ? 'text-muted/40' : 'text-fg/40'
                  }`} style={{ height: 14, paddingTop: 2 }}>
                    {dayLetter}
                  </div>
                  {/* Day number */}
                  <div className="flex flex-col items-center justify-end" style={{ height: 24 }}>
                    {isToday && (
                      <span className="text-[8px] font-bold leading-none mb-0.5 tracking-wider text-red-400">TODAY</span>
                    )}
                    <span className={`text-[11px] leading-none mb-1 ${isToday ? 'font-bold' : ''}`}>{fmtDay(day)}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Timeline body */}
        <div className="relative flex-1 min-h-0">
        <div ref={rightRef} className="absolute inset-0 overflow-auto"
          style={{ cursor: dragPreview ? 'grabbing' : 'default', userSelect: dragPreview ? 'none' : undefined }}
          onScroll={e => {
            const el = e.target as HTMLDivElement
            syncScroll('right')
            syncHeaderScroll(el.scrollLeft)
          }}>
          <div style={{ width: totalDays * DAY_W, position: 'relative', minHeight: '100%' }}>

            {/* Background: today highlight */}
            {todayIndex >= 0 && todayIndex < totalDays && (
              <div className="absolute top-0 bottom-0 pointer-events-none"
                style={{ left: todayIndex * DAY_W, width: DAY_W, background: 'rgba(239,68,68,0.08)' }} />
            )}

            {/* Background: weekends */}
            {days.map((day, i) => { const dow = getDayOfWeek(day); return dow === 0 || dow === 6 ? (
              <div key={day} className="absolute top-0 bottom-0 pointer-events-none"
                style={{ left: i * DAY_W, width: DAY_W, background: 'rgb(var(--color-overlay) / 0.04)' }} />
            ) : null; })}

            {/* Vertical day lines */}
            {days.map((_, i) => (
              <div key={`vl-${i}`} className="absolute top-0 bottom-0 pointer-events-none"
                style={{ left: i * DAY_W, width: 1, background: 'rgb(var(--color-overlay) / 0.06)' }} />
            ))}


            {/* Background: sprint separators */}
            {sprints.map(sprint => {
              const idx = dateToIndex(sprint.startDate, timelineStart)
              if (idx < 0 || idx >= totalDays) return null
              return (
                <div key={sprint.id}
                  className="absolute top-0 bottom-0 border-l-2 border-accent/40 pointer-events-none"
                  style={{ left: idx * DAY_W }} />
              )
            })}

            {/* Today line */}
            {todayIndex >= 0 && todayIndex < totalDays && (
              <div className="absolute top-0 bottom-0 pointer-events-none z-20"
                style={{ left: todayIndex * DAY_W + DAY_W / 2 - 1, width: 2, background: 'rgba(239,68,68,0.8)' }} />
            )}

            {/* Rows */}
            {filteredDisplayRows.map(row => {
              const h = rowHeight(row)

              if (row.type === 'header') {
                const pal = GROUP_PALETTE[row.colorIdx % GROUP_PALETTE.length]
                const estS = row.estStart ? dateToIndex(row.estStart, timelineStart) : null
                const estE = row.estEnd   ? dateToIndex(row.estEnd,   timelineStart) : null
                const actS = row.actStart ? dateToIndex(row.actStart, timelineStart) : null
                const actE = row.actEnd   ? dateToIndex(row.actEnd,   timelineStart) : null
                return (
                  <div key={`ghr-${row.parentKey}`}
                    className="relative border-b border-border/50"
                    style={{ height: h, borderLeftWidth: 3, borderLeftColor: pal.border, background: pal.bg }}>
                    {/* Estimate summary bar */}
                    {estS !== null && estE !== null && estS < totalDays && estE >= 0 && (
                      <div className="absolute rounded-sm pointer-events-none"
                        style={{
                          left:   Math.max(0, estS) * DAY_W + 1,
                          width:  (Math.min(totalDays - 1, estE) - Math.max(0, estS) + 1) * DAY_W - 2,
                          top:    h / 2 - 14,
                          height: 6,
                          background: pal.border,
                          opacity: 0.25,
                        }} />
                    )}
                    {/* Actual summary bar */}
                    {actS !== null && actE !== null && actS < totalDays && actE >= 0 && (
                      <div className="absolute rounded pointer-events-none"
                        style={{
                          left:   Math.max(0, actS) * DAY_W + 4,
                          width:  (Math.min(totalDays - 1, actE) - Math.max(0, actS) + 1) * DAY_W - 8,
                          top:    h / 2 - 6,
                          height: 12,
                          background: pal.border,
                          opacity: 0.35,
                          borderRadius: 4,
                        }}>
                        <span className="absolute inset-0 flex items-center px-2 text-[10px] font-semibold text-white truncate" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}>
                          {row.parentTitle}
                        </span>
                      </div>
                    )}
                  </div>
                )
              }

              const { task, isSubtask, colorIdx } = row
              const pal = colorIdx >= 0 ? GROUP_PALETTE[colorIdx % GROUP_PALETTE.length] : null

              // Use drag preview dates while dragging, fall back to task data
              const dp = dragPreview?.taskId === task.id ? dragPreview : null
              const estStartD = dp?.estStart !== undefined ? dp.estStart : task.estimateStartDate
              const estEndD   = dp?.estEnd   !== undefined ? dp.estEnd   : task.estimateEndDate
              const actStartD = dp?.actStart !== undefined ? dp.actStart : task.actualStartDate
              const actEndD   = dp?.actEnd   !== undefined ? dp.actEnd   : task.actualEndDate

              const estS = estStartD ? dateToIndex(estStartD, timelineStart) : null
              const estE = estEndD   ? dateToIndex(estEndD,   timelineStart) : null
              const actS = actStartD ? dateToIndex(actStartD, timelineStart) : null
              const actE = actEndD   ? dateToIndex(actEndD,   timelineStart) : null
              const dueI = task.dueDate ? dateToIndex(task.dueDate, timelineStart) : null

              const bars      = STATUS_BAR[task.status] ?? STATUS_BAR.todo
              const logged    = totalLogged(task)
              const progress  = task.estimateHours && logged > 0 ? Math.min(1, logged / task.estimateHours) : 0
              const isHovered = hoveredRow === task.id
              const isDragging = dragPreview?.taskId === task.id

              const isHidden = !!row.hiddenByCollapse
              const entryByDate = (() => {
                const m = new Map<string, { totalHours: number; entry: TimeEntry }>()
                for (const e of task.timeEntries) {
                  const prev = m.get(e.date)
                  if (prev) m.set(e.date, { totalHours: prev.totalHours + e.hours, entry: prev.entry })
                  else m.set(e.date, { totalHours: e.hours, entry: e })
                }
                return m
              })()
              return (
                <div key={task.id}
                  className={`relative border-b border-border/30 ${isHidden ? '' : `transition-colors duration-100 ${isHovered ? 'bg-surface/40' : ''}`}`}
                  style={{
                    height: isHidden ? 0 : h,
                    opacity: isHidden ? 0 : 1,
                    overflow: 'hidden',
                    pointerEvents: isHidden ? 'none' : 'auto',
                    transition: 'height 200ms ease, opacity 150ms ease',
                    borderLeftWidth: isSubtask && pal ? 3 : 0,
                    borderLeftColor: pal?.border,
                    paddingLeft: isSubtask ? 4 : 0,
                  }}
                  onMouseEnter={() => { if (isHidden) return; setHoveredRow(task.id) }}
                  onMouseMove={e => {
                    // The bars sit on top of the cells, so the shortcuts need the day from the pointer, not the cell.
                    const day = days[Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - e.currentTarget.clientLeft) / DAY_W)]
                    hoveredCellRef.current = day && !isHidden ? { task, date: day } : null
                  }}
                  onMouseLeave={() => { hoveredCellRef.current = null; setHoveredRow(null); setTooltip(null) }}
                  onContextMenu={e => { if (isHidden) return; e.preventDefault(); setCtxMenu({ x: e.clientX, y: e.clientY, task }) }}>

                  {/* Click cells + shortcut hint */}
                  {days.map((day, i) => {
                    const dateEntry = entryByDate.get(day)
                    return (
                      <div key={day}
                        className="absolute top-0 bottom-0 cursor-pointer group"
                        style={{ left: i * DAY_W, width: DAY_W }}
                        onClick={() => setEntryModal({ task, date: day, entry: dateEntry?.entry })}
                        onMouseEnter={e => {
                          if (!dateEntry) return
                          setTooltip({ x: e.clientX, y: e.clientY, task, date: day, entry: dateEntry.entry, entryTotalHours: dateEntry.totalHours })
                        }}
                        onMouseLeave={() => setTooltip(null)} />
                    )
                  })}

                  {/* Estimate bar — primary bar (draggable) */}
                  {estS !== null && estE !== null && estS < totalDays && estE >= 0 && (() => {
                    const estL = Math.max(0, estS) * DAY_W + 1
                    const estW = (Math.min(totalDays - 1, estE) - Math.max(0, estS) + 1) * DAY_W - 2
                    return (
                      <div
                        className={`absolute rounded cursor-move transition-opacity ${
                          isDragging
                            ? 'shadow-lg shadow-accent/20'
                            : ''
                        }`}
                        style={{
                          left:   estL,
                          width:  estW,
                          top:    h / 2 - 7,
                          height: 14,
                          background: isDragging ? 'rgba(124,58,237,0.35)' : 'rgba(124,58,237,0.18)',
                          border: `1px solid ${isDragging ? 'rgba(124,58,237,0.70)' : 'rgba(124,58,237,0.40)'}`,
                        }}
                        onMouseDown={e => startBarDrag(e, task, 'move-est')}
                        onMouseEnter={e => setTooltip({ x: e.clientX, y: e.clientY, task })}
                        onMouseLeave={() => setTooltip(null)}>
                        {/* worklog progress fill inside estimate bar */}
                        {progress > 0 && (
                          <div className="absolute inset-y-0 left-0 rounded pointer-events-none"
                            style={{ width: `${Math.min(1, progress) * 100}%`, background: 'rgba(124,58,237,0.45)' }} />
                        )}
                        <div className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize"
                          onMouseDown={e => startBarDrag(e, task, 'resize-est-start')} />
                        <div className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize"
                          onMouseDown={e => startBarDrag(e, task, 'resize-est-end')} />
                      </div>
                    )
                  })()}

                  {/* Actual bar — thin secondary strip at top (only when set) */}
                  {actS !== null && actE !== null && actS < totalDays && actE >= 0 && (() => {
                    const barL = Math.max(0, actS) * DAY_W + 2
                    const barW = (Math.min(totalDays - 1, actE) - Math.max(0, actS) + 1) * DAY_W - 4
                    return (
                      <div
                        className={`absolute rounded-sm cursor-move transition-shadow ${bars.actual} ${isDragging ? 'brightness-125' : ''}`}
                        style={{ left: barL, width: barW, top: 5, height: 5 }}
                        onMouseDown={e => startBarDrag(e, task, 'move')}
                        onMouseEnter={e => setTooltip({ x: e.clientX, y: e.clientY, task })}
                        onMouseLeave={() => setTooltip(null)}>
                        <div className="absolute left-0 top-0 bottom-0 w-2.5 cursor-ew-resize"
                          onMouseDown={e => startBarDrag(e, task, 'resize-start')} />
                        <div className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize"
                          onMouseDown={e => startBarDrag(e, task, 'resize-end')} />
                      </div>
                    )
                  })()}

                  {/* Time entry dots — one per day, opacity based on total hours that day */}
                  {Array.from(entryByDate.entries()).map(([date, { totalHours }]) => {
                    const idx = dateToIndex(date, timelineStart)
                    if (idx < 0 || idx >= totalDays) return null
                    return (
                      <div key={date}
                        className="absolute rounded-sm pointer-events-none"
                        style={{
                          left:   idx * DAY_W + 3,
                          width:  DAY_W - 6,
                          bottom: 5,
                          height: 6,
                          background: `rgba(124,58,237,${0.50 + Math.min(0.50, totalHours / 8 * 0.50)})`,
                        }} />
                    )
                  })}

                  {/* Due date diamond */}
                  {dueI !== null && dueI >= 0 && dueI < totalDays && (
                    <div className="absolute pointer-events-none flex items-center justify-center"
                      style={{ left: dueI * DAY_W, width: DAY_W, top: 3, height: 10 }}>
                      <div className={`w-2 h-2 rotate-45 rounded-sm ${
                        task.status === 'done' ? 'bg-emerald-400'
                        : task.dueDate! < localToday() ? 'bg-red-400'
                        : 'bg-yellow-400'
                      }`} />
                    </div>
                  )}
                </div>
              )
            })}

            <div style={{ height: 48 }} />
          </div>
        </div>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 px-4 py-2 border-t border-border/50 bg-surface/50 shrink-0">
          <div className="flex items-center gap-1.5 text-[10px] text-fg/60">
            <div className="w-7 h-3.5 rounded" style={{ background: 'rgba(124,58,237,0.18)', border: '1px solid rgba(124,58,237,0.40)' }} />
            <span>Estimate (drag)</span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-fg/60">
            <div className="w-7 h-3.5 rounded overflow-hidden" style={{ background: 'rgba(124,58,237,0.18)', border: '1px solid rgba(124,58,237,0.40)' }}>
              <div className="h-full w-3/5" style={{ background: 'rgba(124,58,237,0.45)' }} />
            </div>
            <span>Worklog progress</span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-fg/60">
            <div className="w-5 h-1.5 rounded-sm bg-accent/75" />
            <span>Daily log</span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-fg/60">
            <div className="w-5 h-1 rounded-sm bg-blue-500/75" />
            <span>Actual</span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] text-fg/60">
            <div className="w-2 h-2 rotate-45 rounded-sm bg-yellow-400" />
            <span>Due date</span>
          </div>
          <div className="ml-auto text-[10px] text-fg/40 hidden lg:block">
            <kbd className="font-mono bg-border/40 px-0.5 rounded">F</kbd> filter · Hover cell: <kbd className="font-mono bg-border/40 px-0.5 rounded">E</kbd> estimate <kbd className="font-mono bg-border/40 px-0.5 rounded">A</kbd> actual <kbd className="font-mono bg-border/40 px-0.5 rounded">D</kbd> due date · Right-click for more
          </div>
        </div>
      </div>

      {/* ─── HOVER TOOLTIP ─── */}
      {tooltip && (
        <div
          className="fixed z-50 pointer-events-none rounded-xl border border-border bg-surface shadow-2xl p-3 w-64 text-xs"
          style={{
            left: Math.min(tooltip.x + 14, window.innerWidth - 280),
            top:  Math.min(tooltip.y - 8,  window.innerHeight - 200),
          }}>
          {tooltip.headerRow ? (
            /* ── Header row tooltip ── */
            (() => {
              const h = tooltip.headerRow
              const pal = GROUP_PALETTE[h.colorIdx % GROUP_PALETTE.length]
              return (
                <div className="space-y-2">
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 h-2.5 w-2.5 rounded-sm shrink-0" style={{ background: pal.border }} />
                    <div className="min-w-0">
                      <p className="font-mono text-[10px]" style={{ color: pal.border }}>{h.parentKey}</p>
                      <p className="font-medium text-fg leading-snug">{h.parentTitle}</p>
                    </div>
                  </div>
                  <div className="rounded-lg bg-background px-3 py-2 space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-muted">Subtasks</span>
                      <span className="font-mono text-fg">{h.count}</span>
                    </div>
                    {h.estStart && (
                      <div className="flex justify-between">
                        <span className="text-muted">Estimate</span>
                        <span className="font-mono text-fg">{fmtDate(h.estStart)} → {h.estEnd ? fmtDate(h.estEnd) : '?'}</span>
                      </div>
                    )}
                    {h.actStart && (
                      <div className="flex justify-between">
                        <span className="text-muted">Actual</span>
                        <span className="font-mono text-fg">{fmtDate(h.actStart)} → {h.actEnd ? fmtDate(h.actEnd) : 'ongoing'}</span>
                      </div>
                    )}
                  </div>
                </div>
              )
            })()
          ) : tooltip.task ? (
            /* ── Task row tooltip ── */
            <>
              <div className="flex items-start gap-2 mb-2">
                <span className={`mt-0.5 h-2 w-2 rounded-full shrink-0 ${STATUS_DOT[tooltip.task.status]}`} />
                <div className="min-w-0">
                  {tooltip.task.jiraKey && (
                    <div className="flex items-center gap-1">
                      <p className="font-mono text-[10px] text-accent-soft">{tooltip.task.jiraKey}</p>
                      {tooltip.task.jiraStatus && (
                        <span className={`text-[9px] px-1 rounded ${jiraStatusBadgeStyle(tooltip.task.jiraStatus)}`}>
                          {tooltip.task.jiraStatus}
                        </span>
                      )}
                    </div>
                  )}
                  <p className="font-medium text-fg leading-snug">{tooltip.task.title}</p>
                </div>
              </div>

              {tooltip.date && tooltip.entry ? (
                <div className="rounded-lg bg-background px-3 py-2 space-y-1">
                  <p className="text-muted">{fmtDate(tooltip.date)}</p>
                  <p className="font-mono text-lg font-bold text-accent-soft">{tooltip.entryTotalHours ?? tooltip.entry.hours}h</p>
                  {tooltip.entry.note && <p className="text-muted truncate">{tooltip.entry.note}</p>}
                  <p className="text-[10px] text-muted/60">{tooltip.entry.source === 'jira' ? 'from Jira' : 'manual'}</p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {(() => {
                    const logged = totalLogged(tooltip.task!)
                    const estHours = (tooltip.task?.estimateHours ?? 0)
                    return (<>
                      {tooltip.task?.estimateStartDate && (
                        <div className="flex justify-between">
                          <span className="text-muted">Estimate</span>
                          <span className="font-mono text-fg">
                            {fmtDate(tooltip.task.estimateStartDate)} → {tooltip.task.estimateEndDate ? fmtDate(tooltip.task.estimateEndDate) : '?'}
                          </span>
                        </div>
                      )}
                      {tooltip.task?.actualStartDate && (
                        <div className="flex justify-between">
                          <span className="text-muted">Actual</span>
                          <span className="font-mono text-fg">
                            {fmtDate(tooltip.task.actualStartDate)} → {tooltip.task.actualEndDate ? fmtDate(tooltip.task.actualEndDate) : 'ongoing'}
                          </span>
                        </div>
                      )}
                      {estHours > 0 && (
                        <div className="flex justify-between">
                          <span className="text-muted">Hours</span>
                          <span className="font-mono text-fg">{logged}h / {estHours}h</span>
                        </div>
                      )}
                      {estHours > 0 && logged > 0 && (
                        <div>
                          <div className="flex justify-between text-[10px] text-muted mb-1">
                            <span>Progress</span>
                            <span>{Math.round(Math.min(100, logged / estHours * 100))}%</span>
                          </div>
                          <div className="h-1 rounded-full bg-border overflow-hidden">
                            <div className="h-full rounded-full bg-accent"
                              style={{ width: `${Math.min(100, logged / estHours * 100)}%` }} />
                          </div>
                        </div>
                      )}
                    </>)
                  })()}
                  <div className="flex justify-between pt-1">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] ${
                      tooltip.task?.status === 'done'        ? 'bg-emerald-500/20 text-emerald-400' :
                      tooltip.task?.status === 'in-progress' ? 'bg-blue-500/20 text-blue-400' :
                      tooltip.task?.status === 'blocked'     ? 'bg-red-500/20 text-red-400' :
                                                               'bg-muted/20 text-muted'
                    }`}>
                      {tooltip.task?.status ? STATUS_LABEL[tooltip.task.status] : ''}
                    </span>
                    {tooltip.task?.dueDate && (
                      <span className="text-muted font-mono text-[10px]">due {tooltip.task.dueDate.slice(5)}</span>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      )}

      {/* ─── CONTEXT MENU ─── */}
      {ctxMenu && (
        <div
          className="fixed z-50 rounded-xl border border-border bg-surface shadow-2xl py-1 w-48 text-sm"
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={e => e.stopPropagation()}>
          <button className="w-full text-left px-3 py-2 text-fg hover:bg-surface/80 transition-colors"
            onClick={() => { onEditTask(ctxMenu.task); setCtxMenu(null) }}>
            Edit task
          </button>
          <button className="w-full text-left px-3 py-2 text-fg hover:bg-surface/80 transition-colors"
            onClick={() => {
              setEntryModal({ task: ctxMenu.task, date: localToday() })
              setCtxMenu(null)
            }}>
            Log hours today
          </button>
          <button className="w-full text-left px-3 py-2 text-accent-soft hover:bg-accent/10 transition-colors"
            onClick={() => {
              setEstModal({ task: ctxMenu.task, date: ctxMenu.task.estimateStartDate ?? localToday() })
              setCtxMenu(null)
            }}>
            Set estimate dates…
          </button>
          {ctxMenu.task.link && (
            <a href={ctxMenu.task.link} target="_blank" rel="noopener noreferrer"
              className="block px-3 py-2 text-fg hover:bg-surface/80 transition-colors"
              onClick={() => setCtxMenu(null)}>
              Open link ↗
            </a>
          )}
          <div className="border-t border-border/50 my-1" />
          <button className="w-full text-left px-3 py-2 text-red-400 hover:bg-red-500/10 transition-colors"
            onClick={() => { onDeleteTask?.(ctxMenu.task.id); setCtxMenu(null) }}>
            Delete task
          </button>
        </div>
      )}

      {/* Time entry modal */}
      {entryModal && (
        <Portal><TimeEntryModal
          task={entryModal.task}
          date={entryModal.date}
          existingEntry={entryModal.entry}
          onSave={onUpdateEntry}
          onDelete={onDeleteEntry}
          onClose={() => setEntryModal(null)}
        /></Portal>
      )}

      {/* Quick estimate modal */}
      {estModal && (
        <Portal><QuickEstimateModal
          task={estModal.task}
          date={estModal.date}
          onSave={(startDate, endDate, hours) => {
            onUpdateTask({ ...estModal.task, estimateStartDate: startDate, estimateEndDate: endDate, estimateHours: hours, updatedAt: new Date().toISOString() })
            setEstModal(null)
          }}
          onClose={() => setEstModal(null)}
        /></Portal>
      )}
    </div>
  )
}
