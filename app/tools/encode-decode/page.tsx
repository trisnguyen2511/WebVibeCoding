'use client'
import { useState } from 'react'
import { AesTool } from '@/components/aes-tool'
import { ConvertTab, type ConvertState } from '@/components/encode-decode/convert-tab'
import { JwtTab } from '@/components/encode-decode/jwt-tab'
import { UrlTab } from '@/components/encode-decode/url-tab'
import { ToolShell } from '@/components/tool-shell'
import { Switch } from '@/components/tool-ui'
import type { Guess } from '@/lib/codecs'

const TABS = [['convert', 'Mã hoá'], ['url', 'Tách URL'], ['jwt', 'JWT'], ['aes', 'AES']] as const
type Tab = (typeof TABS)[number][0]

export default function EncodeDecodePage() {
  const [tab, setTab] = useState<Tab>('convert')
  const [state, setState] = useState<ConvertState>({ codec: 'base64', mode: 'encode', input: '' })
  const [jwt, setJwt] = useState('')
  const [url, setUrl] = useState('')
  /** Text handed to the AES tab; the number makes it remount so the text shows up. */
  const [aes, setAes] = useState({ text: '', round: 0 })

  // One tap on "Trông giống …": the pasted string goes where it can be read.
  function follow(guess: Guess, input: string) {
    if (guess.kind === 'jwt') { setJwt(input.trim()); setTab('jwt') }
    else if (guess.kind === 'link') { setUrl(input.trim()); setTab('url') }
    else if (guess.kind === 'aes') { setAes({ text: input.trim(), round: aes.round + 1 }); setTab('aes') }
    else setState({ codec: guess.kind, mode: 'decode', input })
  }

  return (
    <ToolShell name="Encode / Decode" icon="⇄" description="Base64, URL, Hex, HTML, Unicode, JWT, mã hoá AES">
      <div className="mx-auto max-w-2xl space-y-4">
        <Switch label="Công cụ" value={tab} options={TABS} onChange={setTab} />
        {tab === 'convert' && <ConvertTab state={state} onChange={setState} onGuess={follow} />}
        {tab === 'url' && <UrlTab input={url} onChange={setUrl} />}
        {tab === 'jwt' && <JwtTab input={jwt} onChange={setJwt} />}
        {tab === 'aes' && <AesTool key={aes.round} initialText={aes.text} />}
        {tab !== 'aes' && <p className="text-center text-xs text-fg/60">Mọi thứ chạy ngay trên máy bạn: không gửi đi đâu, không lưu lại.</p>}
      </div>
    </ToolShell>
  )
}
