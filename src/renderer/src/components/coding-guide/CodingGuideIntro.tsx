import React, { useState } from 'react'
import { Eye, Keyboard } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import type { CodingGuideMode } from '../../../../shared/coding-guide'
import { closeCodingGuide, startCodingGuide } from './coding-guide-player'
import type { CodingGuideSession } from './coding-guide-session-store'

function ModeOption({
  selected,
  onSelect,
  icon,
  title,
  description
}: {
  selected: boolean
  onSelect: () => void
  icon: React.ReactNode
  title: string
  description: string
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={title}
      onClick={onSelect}
      className={cn(
        'flex flex-1 cursor-pointer flex-col gap-1 rounded-md border p-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        selected
          ? 'border-ring bg-accent text-accent-foreground'
          : 'border-border hover:bg-accent/50'
      )}
    >
      <span className="flex items-center gap-1.5 text-[13px] font-medium">
        {icon}
        {title}
      </span>
      <span className="text-[12px] text-muted-foreground">{description}</span>
    </button>
  )
}

/** First screen of a guide an agent just sent: what it is, how to follow it, and whether to start at all. */
export function CodingGuideIntro({ session }: { session: CodingGuideSession }): React.JSX.Element {
  const { guide } = session
  // The agent's `--mode` is only the preselection; the choice is the user's.
  const [mode, setMode] = useState<CodingGuideMode>(session.mode)
  const fileCount = new Set(guide.steps.map((step) => step.file)).size

  return (
    <>
      {guide.summary ? (
        <p className="scrollbar-sleek max-h-28 overflow-y-auto text-[12px] leading-relaxed whitespace-pre-wrap">
          {guide.summary}
        </p>
      ) : null}
      <span className="text-[12px] text-muted-foreground tabular-nums">
        {translate('codingGuide.intro.size', '{{steps}} steps in {{files}} files', {
          steps: guide.steps.length,
          files: fileCount
        })}
      </span>

      <div className="flex flex-col gap-0.5 rounded-md bg-muted px-2 py-1.5">
        {guide.verification ? (
          <>
            <span className="text-[11px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">
              {translate('codingGuide.panel.verified', 'Tested before scripting')}
            </span>
            <code className="truncate font-mono text-[12px]">{guide.verification.command}</code>
            {guide.verification.result ? (
              <p className="text-[12px] text-muted-foreground">{guide.verification.result}</p>
            ) : null}
          </>
        ) : (
          <p className="text-[12px] text-muted-foreground">
            {translate(
              'codingGuide.intro.untested',
              'The agent has not run this code yet. Check each step as you go.'
            )}
          </p>
        )}
      </div>

      <div
        role="radiogroup"
        aria-label={translate('codingGuide.mode.label', 'Guide mode')}
        className="flex gap-2"
      >
        <ModeOption
          selected={mode === 'watch'}
          onSelect={() => setMode('watch')}
          icon={<Eye className="size-3.5" aria-hidden />}
          title={translate('codingGuide.mode.watch', 'Watch')}
          description={translate(
            'codingGuide.intro.watchDescription',
            'Argus types the code. You follow it step by step.'
          )}
        />
        <ModeOption
          selected={mode === 'type'}
          onSelect={() => setMode('type')}
          icon={<Keyboard className="size-3.5" aria-hidden />}
          title={translate('codingGuide.mode.type', 'Type')}
          description={translate(
            'codingGuide.intro.typeDescription',
            'You write the code. The guide shows its version as a suggestion.'
          )}
        />
      </div>

      <footer className="flex items-center justify-end gap-2 border-t border-border pt-3">
        <Button size="sm" variant="ghost" onClick={closeCodingGuide}>
          {translate('codingGuide.intro.dismiss', 'Not now')}
        </Button>
        <Button size="sm" onClick={() => void startCodingGuide(mode)}>
          {translate('codingGuide.intro.start', 'Start')}
        </Button>
      </footer>
    </>
  )
}
