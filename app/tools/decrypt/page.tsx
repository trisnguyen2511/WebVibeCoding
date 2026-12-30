import { AesTool } from '@/components/aes-tool'
import { ToolShell } from '@/components/tool-shell'

export default function DecryptPage() {
  return (
    <ToolShell name="Mã hoá / Giải mã" icon="🔓" description="AES-256 bằng mật khẩu, chạy trên máy bạn">
      <div className="mx-auto max-w-2xl"><AesTool fromLink /></div>
    </ToolShell>
  )
}
