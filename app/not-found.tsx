import Link from 'next/link'
import { PaletteButton } from '@/components/command-palette'
import { STATUS_PRIMARY, StatusPage } from '@/components/status-page'

export const metadata = { title: 'Không tìm thấy trang · WebVibe Tools' }

export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title="Không có trang này"
      actions={<><Link href="/" className={STATUS_PRIMARY}>Về trang chủ</Link><PaletteButton /></>}
    >
      Link có thể bị gõ sai hoặc trang đã đổi chỗ. Về trang chủ, hoặc tìm thẳng tool bạn cần.
    </StatusPage>
  )
}
