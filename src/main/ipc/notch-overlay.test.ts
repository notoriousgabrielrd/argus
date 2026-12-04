import { beforeEach, describe, expect, it, vi } from 'vitest'

const handlers = new Map<string, (event: unknown, args: unknown) => void>()
const send = vi.fn()
const setExpanded = vi.fn()
const reveal = vi.fn()
const isNotch = vi.fn()

vi.mock('electron', () => ({
  app: { whenReady: () => new Promise(() => {}), focus: vi.fn() },
  ipcMain: {
    removeHandler: vi.fn(),
    handle: (channel: string, fn: (event: unknown, args: unknown) => void) =>
      handlers.set(channel, fn)
  }
}))
vi.mock('../window/notch-overlay-window', () => ({
  closeNotchOverlay: vi.fn(),
  isNotchOverlayRenderer: (sender: unknown) => isNotch(sender),
  openNotchOverlay: vi.fn(),
  setNotchOverlayExpanded: (expanded: boolean) => setExpanded(expanded)
}))
vi.mock('../window/focus-existing-window', () => ({
  safelyRevealWindow: (w: unknown) => reveal(w)
}))
vi.mock('./dashboard-popout', () => ({ revealDashboardAgentInMainWindow: vi.fn() }))
vi.mock('./ui', () => ({ getTrustedUIRendererWindow: () => ({ webContents: { send } }) }))

import { registerNotchOverlayHandlers } from './notch-overlay'

describe('notchOverlay:openCodingGuide', () => {
  beforeEach(() => {
    handlers.clear()
    vi.clearAllMocks()
    isNotch.mockReturnValue(true)
    registerNotchOverlayHandlers({ onSettingsChanged: vi.fn(), getSettings: () => ({}) } as never)
  })

  const invoke = (args: unknown) =>
    handlers.get('notchOverlay:openCodingGuide')!({ sender: {} }, args)

  it('collapses the notch, raises the main window and sends the guide id', () => {
    invoke({ guideId: 'g1' })
    expect(setExpanded).toHaveBeenCalledWith(false)
    expect(reveal).toHaveBeenCalled()
    expect(send).toHaveBeenCalledWith('ui:codingGuideOpen', { guideId: 'g1' })
  })

  it('ignores a sender that is not the notch', () => {
    isNotch.mockReturnValue(false)
    invoke({ guideId: 'g1' })
    expect(send).not.toHaveBeenCalled()
    expect(setExpanded).not.toHaveBeenCalled()
  })

  it.each([
    [null],
    ['g1'],
    [{}],
    [{ guideId: '' }],
    [{ guideId: 'x'.repeat(65) }],
    [{ guideId: 3 }]
  ])('ignores invalid args %j', (args) => {
    invoke(args)
    expect(send).not.toHaveBeenCalled()
    expect(setExpanded).not.toHaveBeenCalled()
  })
})
