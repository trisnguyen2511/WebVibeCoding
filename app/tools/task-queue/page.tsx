'use client'

import { useState, useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { ToolShell } from '@/components/tool-shell'
import {
  type ClusterMeta,
  loadClusters, saveClusters, upsertClusterMeta,
  normalizeClusterId, isPlaceholderName, placeholderName, tasksKey, fetchCloudRow,
} from './_lib/cluster-meta'

function fmtRelative(ts: number): string {
  const d = Date.now() - ts
  if (d < 60_000) return 'vừa xong'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)} phút trước`
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)} giờ trước`
  return `${Math.floor(d / 86_400_000)} ngày trước`
}

function normalizeText(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
}

function genClusterId(): string {
  return Math.random().toString(36).slice(2, 8)
}

function hasLocalTasks(id: string): boolean {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(tasksKey(id)) ?? 'null')
    return Array.isArray(parsed) && parsed.length > 0
  } catch { return false }
}

export default function TaskQueuePickerPage() {
  const router = useRouter()
  const [clusters,   setClusters]   = useState<ClusterMeta[]>([])
  const [newName,    setNewName]    = useState('')
  const [joinId,     setJoinId]     = useState('')
  const [joinError,  setJoinError]  = useState('')
  const [joining,    setJoining]    = useState(false)
  const [search,     setSearch]     = useState('')

  const filteredClusters = useMemo(() => {
    const q = normalizeText(search.trim())
    if (!q) return clusters
    return clusters.filter(c => normalizeText(c.name).includes(q) || c.id.toLowerCase().includes(q))
  }, [clusters, search])

  useEffect(() => {
    setClusters(loadClusters().sort((a, b) => b.lastAccessed - a.lastAccessed))
  }, [])

  const createCluster = () => {
    const id   = genClusterId()
    const name = newName.trim() || placeholderName(id)
    const meta: ClusterMeta = { id, name, createdAt: Date.now(), lastAccessed: Date.now() }
    saveClusters([meta, ...loadClusters().filter(c => c.id !== id)])
    router.push(`/tools/task-queue/${id}`)
  }

  const joinCluster = async () => {
    // Accept a bare ID or a pasted link
    const id = normalizeClusterId(joinId)
    if (!id) return
    setJoining(true); setJoinError('')

    const localMeta  = loadClusters().find(c => c.id === id)
    const knownLocal = !!localMeta || hasLocalTasks(id)

    // Already have a real name locally → no need to hit the DB
    if (localMeta && !isPlaceholderName(localMeta.name, id)) {
      upsertClusterMeta(id, localMeta.name)
      router.push(`/tools/task-queue/${id}`)
      return
    }

    // Otherwise the DB is the source of truth for the name
    try {
      const row = await fetchCloudRow<unknown>(id)
      if (row) {
        upsertClusterMeta(id, row.data?.name)
        router.push(`/tools/task-queue/${id}`)
        return
      }
      if (knownLocal) {
        // Local-only cluster (never synced) — keep whatever we have
        upsertClusterMeta(id, localMeta?.name)
        router.push(`/tools/task-queue/${id}`)
        return
      }
      setJoinError('Không tìm thấy cụm này. Kiểm tra lại ID.')
    } catch {
      if (knownLocal) {
        // Offline: open with local data, cluster page will refresh the name later
        upsertClusterMeta(id, localMeta?.name)
        router.push(`/tools/task-queue/${id}`)
        return
      }
      setJoinError('Lỗi kết nối. Thử lại sau.')
    }
    setJoining(false)
  }

  const removeCluster = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    const list = loadClusters().filter(c => c.id !== id)
    saveClusters(list)
    setClusters(list.sort((a, b) => b.lastAccessed - a.lastAccessed))
  }

  return (
    <ToolShell name="Task Queue" icon="📋" description="Chọn hoặc tạo cụm task để bắt đầu">
      <div className="mx-auto max-w-lg space-y-5 py-2">

        {/* Create */}
        <div className="bg-surface border border-border rounded-2xl p-5 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Tạo cụm mới</p>
          <input
            value={newName}
            onChange={e => setNewName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && createCluster()}
            placeholder="Tên cụm (bỏ trống = tự đặt)"
            aria-label="Tên cụm"
            className="w-full bg-background border border-border rounded-xl px-3 py-2.5 text-sm text-fg outline-none placeholder:text-muted focus:border-accent/50 transition-colors"
          />
          <button
            onClick={createCluster}
            className="w-full bg-accent text-white rounded-xl py-2.5 text-sm font-bold hover:opacity-90 hover:shadow-[0_0_20px_#7C3AED44] transition-all active:scale-[0.98]"
          >+ Tạo cụm mới</button>
        </div>

        {/* Join */}
        <div className="bg-surface border border-border rounded-2xl p-5 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">Tham gia bằng ID</p>
          <div className="flex gap-2">
            <input
              value={joinId}
              onChange={e => { setJoinId(e.target.value); setJoinError('') }}
              onKeyDown={e => e.key === 'Enter' && joinCluster()}
              placeholder="Nhập ID cụm…"
              aria-label="ID cụm"
              className="min-w-0 flex-1 bg-background border border-border rounded-xl px-3 py-2.5 text-sm font-mono text-fg outline-none placeholder:text-muted focus:border-accent/50 transition-colors"
            />
            <button
              onClick={joinCluster}
              disabled={joining || !joinId.trim()}
              className="bg-surface border border-border rounded-xl px-4 py-2.5 text-sm text-fg hover:border-accent/50 hover:text-accent-soft transition-all active:scale-95 disabled:opacity-40 whitespace-nowrap"
            >{joining ? '…' : 'Vào →'}</button>
          </div>
          {joinError && <p className="text-xs text-red-400">{joinError}</p>}
        </div>

        {/* Recent */}
        {clusters.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Gần đây</p>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="🔍 Tìm theo tên hoặc mã cụm…"
              className="w-full bg-surface border border-border rounded-xl px-3 py-2.5 text-sm text-fg outline-none placeholder:text-muted focus:border-accent/50 transition-colors"
            />
            {filteredClusters.length === 0 && (
              <div className="text-center py-4 text-muted text-sm">Không tìm thấy cụm phù hợp.</div>
            )}
            {filteredClusters.map(c => (
              <button
                key={c.id}
                onClick={() => router.push(`/tools/task-queue/${c.id}`)}
                className="w-full bg-surface border border-border rounded-xl p-3.5 flex items-center gap-3 hover:border-accent/40 transition-all active:scale-[0.99] text-left group"
              >
                <div className="w-9 h-9 rounded-lg bg-accent/15 flex items-center justify-center text-lg flex-shrink-0">🗂</div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-fg truncate">{c.name}</div>
                  <div className="text-[11px] text-muted font-mono">{c.id} · {fmtRelative(c.lastAccessed)}</div>
                </div>
                <span
                  className="text-muted hover:text-red-400 text-xs px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-all flex-shrink-0"
                  onClick={e => removeCluster(c.id, e)}
                  title="Xóa khỏi danh sách"
                >✕</span>
                <span className="text-muted text-sm flex-shrink-0">→</span>
              </button>
            ))}
          </div>
        )}

        <button
          onClick={() => router.push('/tools/task-queue/quan-ly')}
          className="w-full text-xs text-muted hover:text-accent-soft transition-colors py-1"
        >🔐 Quản lý cụm (tất cả cụm trên DB)</button>

        {clusters.length === 0 && (
          <div className="text-center py-8 text-muted text-sm">
            Chưa có cụm nào — tạo cụm đầu tiên ở trên!
          </div>
        )}
      </div>
    </ToolShell>
  )
}
