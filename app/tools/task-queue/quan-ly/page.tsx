'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { ToolShell } from '@/components/tool-shell'

interface AdminCluster {
  id: string
  name: string
  syncedAt: string | null
  total: number
  pending: number
  partial: number
  done: number
}

const SS_PIN = 'wv-task-queue-admin-pin'

function fmtRelative(iso: string | null): string {
  if (!iso) return 'chưa sync'
  const d = Date.now() - new Date(iso).getTime()
  if (d < 60_000) return 'vừa xong'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)} phút trước`
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)} giờ trước`
  return `${Math.floor(d / 86_400_000)} ngày trước`
}

function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
}

export default function TaskQueueManagePage() {
  const router = useRouter()
  const [pin,      setPin]      = useState('')
  const [authed,   setAuthed]   = useState(false)
  const [loading,  setLoading]  = useState(false)
  const [error,    setError]    = useState('')
  const [clusters, setClusters] = useState<AdminCluster[]>([])
  const [query,    setQuery]    = useState('')

  const load = useCallback(async (p: string): Promise<boolean> => {
    setLoading(true); setError('')
    try {
      const res = await fetch('/api/task-queue/admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: p }),
      })
      const out = await res.json() as { result?: AdminCluster[]; error?: string | null }
      if (res.ok && Array.isArray(out.result)) {
        setClusters(out.result)
        setAuthed(true)
        sessionStorage.setItem(SS_PIN, p)
        setLoading(false)
        return true
      }
      if (res.status === 401) {
        sessionStorage.removeItem(SS_PIN)
        setAuthed(false)
        setError('Sai mã PIN')
      } else {
        setError(out.error ?? 'Không tải được danh sách cụm')
      }
    } catch {
      setError('Lỗi kết nối. Thử lại sau.')
    }
    setLoading(false)
    return false
  }, [])

  // Restore session (PIN kept for this tab only)
  useEffect(() => {
    const saved = sessionStorage.getItem(SS_PIN)
    if (saved) { setPin(saved); void load(saved) }
  }, [load])

  const submitPin = () => {
    if (!/^\d{6}$/.test(pin) || loading) return
    void load(pin)
  }

  const logout = () => {
    sessionStorage.removeItem(SS_PIN)
    setAuthed(false); setPin(''); setClusters([]); setQuery('')
  }

  const filtered = useMemo(() => {
    const q = normalize(query.trim())
    if (!q) return clusters
    return clusters.filter(c => normalize(c.name).includes(q) || c.id.toLowerCase().includes(q))
  }, [clusters, query])

  if (!authed) {
    return (
      <ToolShell name="Quản lý cụm" icon="🔐" description="Xem & tìm tất cả cụm Task Queue trên DB">
        <div className="mx-auto max-w-sm py-6">
          <div className="bg-surface border border-border rounded-2xl p-5 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">Nhập mã PIN quản lý</p>
            <input
              value={pin}
              onChange={e => { setPin(e.target.value.replace(/\D/g, '').slice(0, 6)); setError('') }}
              onKeyDown={e => e.key === 'Enter' && submitPin()}
              inputMode="numeric"
              autoComplete="one-time-code"
              type="password"
              placeholder="••••••"
              autoFocus
              className="w-full bg-background border border-border rounded-xl px-3 py-3 text-center text-xl tracking-[0.5em] font-mono text-fg outline-none placeholder:text-muted focus:border-accent/50 transition-colors"
            />
            <button
              onClick={submitPin}
              disabled={loading || pin.length !== 6}
              className="w-full bg-accent text-white rounded-xl py-2.5 text-sm font-bold hover:opacity-90 transition-all active:scale-[0.98] disabled:opacity-40"
            >{loading ? 'Đang kiểm tra…' : 'Vào quản lý'}</button>
            {error && <p className="text-xs text-red-400 text-center">{error}</p>}
            <button
              onClick={() => router.push('/tools/task-queue')}
              className="w-full text-xs text-muted hover:text-fg transition-colors"
            >← Quay lại chọn cụm</button>
          </div>
        </div>
      </ToolShell>
    )
  }

  return (
    <ToolShell name="Quản lý cụm" icon="🔐" description="Xem & tìm tất cả cụm Task Queue trên DB">
      <div className="mx-auto max-w-2xl space-y-3 py-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.push('/tools/task-queue')}
            className="text-xs text-muted border border-border bg-surface rounded-lg px-2.5 py-1.5 hover:text-fg transition-colors flex-shrink-0"
          >← Chọn cụm</button>
          <div className="flex-1" />
          <button
            onClick={() => void load(pin)}
            disabled={loading}
            className="text-xs text-accent-soft border border-accent/30 bg-accent/10 rounded-lg px-2.5 py-1.5 hover:bg-accent/20 transition-all active:scale-95 disabled:opacity-40 flex-shrink-0"
          >{loading ? '…' : '↻ Tải lại'}</button>
          <button
            onClick={logout}
            className="text-xs text-muted border border-border bg-surface rounded-lg px-2.5 py-1.5 hover:text-red-400 transition-colors flex-shrink-0"
          >Thoát</button>
        </div>

        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="🔍 Tìm theo tên hoặc mã cụm…"
          className="w-full bg-surface border border-border rounded-xl px-3 py-2.5 text-sm text-fg outline-none placeholder:text-muted focus:border-accent/50 transition-colors"
        />

        <p className="text-[11px] text-muted">
          {query.trim() ? `${filtered.length} / ${clusters.length} cụm` : `${clusters.length} cụm trên DB`}
        </p>
        {error && <p className="text-xs text-red-400">{error}</p>}

        <div className="space-y-2">
          {filtered.map(c => (
            <button
              key={c.id}
              onClick={() => router.push(`/tools/task-queue/${c.id}`)}
              className="w-full bg-surface border border-border rounded-xl p-3.5 flex items-center gap-3 hover:border-accent/40 transition-all active:scale-[0.99] text-left"
            >
              <div className="w-9 h-9 rounded-lg bg-accent/15 flex items-center justify-center text-lg flex-shrink-0">🗂</div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-fg truncate">{c.name}</div>
                <div className="text-[11px] text-muted font-mono truncate">
                  {c.id} · {fmtRelative(c.syncedAt)}
                </div>
              </div>
              <div className="flex-shrink-0 text-right font-mono text-[11px] leading-tight">
                <div className="text-fg">{c.total} task</div>
                <div className="text-muted">{c.pending}·{c.partial}·{c.done}</div>
              </div>
              <span className="text-muted text-sm flex-shrink-0">→</span>
            </button>
          ))}
          {filtered.length === 0 && (
            <div className="text-center py-8 text-muted text-sm">
              {clusters.length === 0 ? 'Chưa có cụm nào trên DB.' : 'Không tìm thấy cụm phù hợp.'}
            </div>
          )}
        </div>
        <p className="text-[10px] text-muted text-center">Số task: chờ · một phần · xong</p>
      </div>
    </ToolShell>
  )
}
