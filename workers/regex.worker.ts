import { runRegex, type RegexJob } from '@/lib/regex-run'

self.onmessage = (e: MessageEvent<RegexJob>) => { self.postMessage(runRegex(e.data)) }
