import { ToolShell } from '@/components/tool-shell'
import { Tv } from '@/components/games/real-action/tv'

export const metadata = { title: 'Real Action trên TV' }

export default function RealActionTvPage() {
  return <ToolShell name="Real Action" icon="🕹️" hideHeader><Tv /></ToolShell>
}
