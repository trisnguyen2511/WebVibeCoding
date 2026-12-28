import { AesTool } from '@/components/aes-tool'
import { ToolShell } from '@/components/tool-shell'

export default function DecryptPage() {
  return (
    <ToolShell name="Encrypt / Decrypt" icon="🔓">
      <div className="mx-auto max-w-2xl"><AesTool /></div>
    </ToolShell>
  )
}
