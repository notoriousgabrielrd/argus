import React from 'react'
import { Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import { useAppStore } from '@/store'
import { discardCodingGuide } from './coding-guide-player'
import { summarizeCodingGuideLibrary } from './coding-guide-library-summaries'
import { useCodingGuideSession } from './coding-guide-session-store'
import { useDraggablePosition } from './useDraggablePosition'

/** The guides put away for later: pick one to open, or throw one out. */
export function CodingGuideChooser(): React.JSX.Element {
  // Subscribed so the list follows guides arriving and leaving.
  useCodingGuideSession((state) => state.library)
  const guides = summarizeCodingGuideLibrary(useAppStore.getState())
  const { elementRef, position, onPointerDown } = useDraggablePosition<HTMLElement>(
    'argus.codingGuide.panelPosition'
  )
  return (
    <section
      ref={elementRef}
      aria-label={translate('codingGuide.chooser.label', 'Coding guides')}
      className={cn(
        'coding-guide-panel fixed z-40 flex w-[380px] flex-col gap-2 rounded-xl border border-border bg-popover p-3 text-popover-foreground',
        // Why right-[72px]: the floating-terminal toggle owns the 24–60px band from the right edge and stacks above this.
        !position && 'right-[72px] bottom-4'
      )}
      style={position ?? undefined}
      data-coding-guide-chooser
    >
      <header className="flex items-center gap-2">
        <span
          className="min-w-0 flex-1 cursor-grab touch-none text-[11px] font-semibold tracking-[0.05em] text-muted-foreground uppercase select-none active:cursor-grabbing"
          onPointerDown={onPointerDown}
        >
          {translate('codingGuide.chooser.label', 'Coding guides')}
        </span>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={translate('codingGuide.chooser.close', 'Close list')}
          onClick={() => useCodingGuideSession.getState().setChooserOpen(false)}
        >
          <X />
        </Button>
      </header>
      <ul className="scrollbar-sleek flex max-h-64 flex-col overflow-y-auto">
        {guides.map((guide) => (
          <li key={guide.id} className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => useCodingGuideSession.getState().open(guide.id)}
              className="flex min-w-0 flex-1 cursor-pointer flex-col rounded-md px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground"
            >
              <span className="w-full truncate text-[13px] font-medium">{guide.title}</span>
              <span className="w-full truncate text-[12px] text-muted-foreground tabular-nums">
                {guide.worktreeName ? `${guide.worktreeName} · ` : ''}
                {guide.doneCount === 0
                  ? translate('codingGuide.chooser.notStarted', 'Not started')
                  : translate('codingGuide.chooser.progress', '{{done}} of {{total}} steps', {
                      done: guide.doneCount,
                      total: guide.stepCount
                    })}
              </span>
            </button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={translate('codingGuide.chooser.discard', 'Discard {{title}}', {
                title: guide.title
              })}
              onClick={() => discardCodingGuide(guide.id)}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
