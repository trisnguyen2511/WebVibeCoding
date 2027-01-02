// Has this phone already been in one of the AR games? Then the page need not explain the sheet all over again.
const KEY = 'wv-ar-da-choi'
export const playedBefore = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }
export const played = () => { try { localStorage.setItem(KEY, '1') } catch { /* then it is explained again */ } }
