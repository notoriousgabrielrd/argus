import { useCallback, useEffect, useRef, useState } from 'react'

type Point = { left: number; top: number }

const EDGE_MARGIN_PX = 8
// Below this the gesture is a click, so a draggable button still opens on a plain press.
const DRAG_THRESHOLD_PX = 4

function readStored(storageKey: string): Point | null {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null')
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof (parsed as Point).left === 'number' &&
      typeof (parsed as Point).top === 'number'
    ) {
      return { left: (parsed as Point).left, top: (parsed as Point).top }
    }
  } catch {
    // Storage can be blocked or hold junk; fall back to the default corner.
  }
  return null
}

function clampToViewport(point: Point, element: HTMLElement): Point {
  const maxLeft = Math.max(EDGE_MARGIN_PX, window.innerWidth - element.offsetWidth - EDGE_MARGIN_PX)
  const maxTop = Math.max(
    EDGE_MARGIN_PX,
    window.innerHeight - element.offsetHeight - EDGE_MARGIN_PX
  )
  return {
    left: Math.min(Math.max(point.left, EDGE_MARGIN_PX), maxLeft),
    top: Math.min(Math.max(point.top, EDGE_MARGIN_PX), maxTop)
  }
}

/**
 * Lets the user drag a floating element anywhere in the window and remembers where they left it.
 * `position` is null until the first drag, so the caller keeps its default corner.
 */
export function useDraggablePosition<T extends HTMLElement>(
  storageKey: string
): {
  elementRef: React.RefObject<T | null>
  position: Point | null
  onPointerDown: (event: React.PointerEvent) => void
  /** True when the pointer gesture that just ended moved the element. */
  consumeDrag: () => boolean
} {
  const elementRef = useRef<T | null>(null)
  const [position, setPosition] = useState<Point | null>(() => readStored(storageKey))
  const dragged = useRef(false)

  // Why: a stored spot can fall outside a smaller window, and the element would be unreachable.
  useEffect(() => {
    const reclamp = (): void => {
      const element = elementRef.current
      if (element) {
        setPosition((current) => (current ? clampToViewport(current, element) : current))
      }
    }
    reclamp()
    window.addEventListener('resize', reclamp)
    return () => window.removeEventListener('resize', reclamp)
  }, [])

  const onPointerDown = useCallback(
    (event: React.PointerEvent) => {
      const element = elementRef.current
      if (!element || event.button !== 0) {
        return
      }
      const rect = element.getBoundingClientRect()
      const grab = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      const origin = { x: event.clientX, y: event.clientY }
      let latest: Point | null = null
      dragged.current = false

      const onMove = (move: PointerEvent): void => {
        if (
          !dragged.current &&
          Math.hypot(move.clientX - origin.x, move.clientY - origin.y) < DRAG_THRESHOLD_PX
        ) {
          return
        }
        dragged.current = true
        latest = clampToViewport(
          { left: move.clientX - grab.x, top: move.clientY - grab.y },
          element
        )
        setPosition(latest)
      }
      const onUp = (): void => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
        if (latest) {
          try {
            window.localStorage.setItem(storageKey, JSON.stringify(latest))
          } catch {
            // Position is a convenience; losing it is harmless.
          }
        }
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
    },
    [storageKey]
  )

  const consumeDrag = useCallback(() => {
    const wasDragged = dragged.current
    dragged.current = false
    return wasDragged
  }, [])

  return { elementRef, position, onPointerDown, consumeDrag }
}
