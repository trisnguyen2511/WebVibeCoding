import { NextResponse } from 'next/server'
import { APP_VERSION } from '@/lib/app-changelog'

export const dynamic = 'force-dynamic'

// The version this deployment serves — an app left open compares it with the
// version it was loaded with to offer a reload (components/update-toast.tsx).
export async function GET() {
  return NextResponse.json({ result: APP_VERSION, error: null }, { headers: { 'Cache-Control': 'no-store' } })
}
