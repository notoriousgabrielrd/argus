import React from 'react'
import { Code } from 'lucide-react'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import { useDraggablePosition } from './useDraggablePosition'

/** The guide folded into a small draggable button: progress (or how many guides wait) and one click to reopen. */
export function CodingGuideBubble({
  label,
  onOpen
}: {
  label: string
  onOpen: () => void
}): React.JSX.Element {
  const { elementRef, position, onPointerDown, consumeDrag } =
    useDraggablePosition<HTMLButtonElement>('argus.codingGuide.bubblePosition')
  return (
    <button
      ref={elementRef}
      type="button"
      aria-label={translate('codingGuide.action.restore', 'Open coding guide')}
      onPointerDown={onPointerDown}
      onClick={() => {
        if (!consumeDrag()) {
          onOpen()
        }
      }}
      className={cn(
        'coding-guide-panel fixed z-40 flex h-11 cursor-grab touch-none items-center gap-1.5 rounded-full border border-border bg-popover px-3 text-popover-foreground select-none active:cursor-grabbing',
        // Why right-[72px]: the floating-terminal toggle owns the 24–60px band from the right edge and stacks above this.
        !position && 'right-[72px] bottom-4'
      )}
      style={position ?? undefined}
      data-coding-guide-bubble
    >
      <Code className="size-4" aria-hidden />
      <span className="text-[12px] font-medium tabular-nums">{label}</span>
    </button>
  )
}
