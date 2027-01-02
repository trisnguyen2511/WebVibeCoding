import { Phone } from '@/components/games/real-action/phone'

export const metadata = { title: 'Tay cầm Real Action' }

// The phone brings its own <ToolShell>: without a header once it is a controller.
export default function RealActionPhonePage() {
  return <Phone />
}
