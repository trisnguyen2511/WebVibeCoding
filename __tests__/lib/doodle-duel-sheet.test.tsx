import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { Sheet } from '@/components/games/doodle-duel/sheet'
import { isTopModal, lockBodyScroll, shouldSwipeClose, tabbables, trapTarget } from '@/components/games/doodle-duel/sheet-a11y'

describe('sheet focus helpers', () => {
  it('wraps Tab at both ends and pulls focus back in from outside', () => {
    expect(trapTarget(3, 2, false)).toBe(0)
    expect(trapTarget(3, 0, true)).toBe(2)
    expect(trapTarget(3, 1, false)).toBeNull()
    expect(trapTarget(3, 1, true)).toBeNull()
    expect(trapTarget(3, -1, false)).toBe(0)
    expect(trapTarget(3, -1, true)).toBe(2)
    expect(trapTarget(0, -1, false)).toBeNull()
  })

  it('lists only Tab-reachable controls', () => {
    document.body.innerHTML = `
      <div id="root">
        <button id="a">a</button>
        <button disabled>off</button>
        <button tabindex="-1">skip</button>
        <a href="#x" id="b">b</a>
        <input type="hidden" />
        <div aria-hidden="true"><button>hidden</button></div>
        <div hidden><button>hidden2</button></div>
        <input id="c" />
        <div tabindex="0" id="d">d</div>
      </div>`
    const ids = tabbables(document.getElementById('root') as HTMLElement).map((el) => el.id)
    expect(ids).toEqual(['a', 'b', 'c', 'd'])
  })

  it('knows which modal is on top', () => {
    document.body.innerHTML = '<div aria-modal="true" id="one"></div><div aria-modal="true" id="two"></div>'
    expect(isTopModal(document.getElementById('one') as HTMLElement)).toBe(false)
    expect(isTopModal(document.getElementById('two') as HTMLElement)).toBe(true)
  })

  it('counts scroll locks so stacked sheets restore the page only at the end', () => {
    document.body.style.overflow = 'auto'
    const a = lockBodyScroll()
    const b = lockBodyScroll()
    expect(document.body.style.overflow).toBe('hidden')
    a()
    a()
    expect(document.body.style.overflow).toBe('hidden')
    b()
    expect(document.body.style.overflow).toBe('auto')
  })

  it('closes on a long drag or a quick flick, not a nudge', () => {
    expect(shouldSwipeClose(120, 600)).toBe(true)
    expect(shouldSwipeClose(50, 60)).toBe(true)
    expect(shouldSwipeClose(50, 400)).toBe(false)
    expect(shouldSwipeClose(20, 10)).toBe(false)
  })
})

function Harness({ inner = false }: { inner?: boolean }) {
  const [open, setOpen] = useState(false)
  const [nested, setNested] = useState(inner)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Mở
      </button>
      {open && (
        <Sheet title="Ngoài" description="mô tả" onClose={() => setOpen(false)} footer={<button type="button">Xong ngoài</button>}>
          <button type="button" onClick={() => setNested(true)}>
            Mở trong
          </button>
          {nested && (
            <Sheet title="Trong" onClose={() => setNested(false)}>
              <button type="button">Nút trong</button>
            </Sheet>
          )}
        </Sheet>
      )}
    </>
  )
}

describe('<Sheet>', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.body.style.overflow = ''
  })

  it('is a labelled modal that focuses ✕, locks scroll, closes on Escape and gives focus back', () => {
    render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Mở' })
    opener.focus()
    fireEvent.click(opener)
    const dialog = screen.getByRole('dialog', { name: 'Ngoài' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Đóng' }))
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.style.overflow).toBe('')
    expect(document.activeElement).toBe(opener)
  })

  it('keeps Tab inside the sheet', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Mở' }))
    const last = screen.getByRole('button', { name: 'Xong ngoài' })
    last.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Đóng' }))
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
  })

  it('stacks: Escape closes only the top sheet, and the page stays locked until the last one goes', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Mở' }))
    const innerOpener = screen.getByRole('button', { name: 'Mở trong' })
    innerOpener.focus()
    fireEvent.click(innerOpener)
    expect(screen.getByRole('dialog', { name: 'Trong' })).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Trong' })).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Ngoài' })).toBeTruthy()
    expect(document.activeElement).toBe(innerOpener)
    expect(document.body.style.overflow).toBe('hidden')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.body.style.overflow).toBe('')
  })

  it('closes on a backdrop tap', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Mở' }))
    const dialog = screen.getByRole('dialog')
    const backdrop = dialog.previousElementSibling as HTMLElement
    fireEvent.click(backdrop)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
