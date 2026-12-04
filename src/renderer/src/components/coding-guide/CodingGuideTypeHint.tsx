import React from 'react'
import { translate } from '@/i18n/i18n'
import type { CodingGuideSession } from './coding-guide-session-store'

// Key names are literal keycaps, not prose, so they are not translated.
const TAB_KEY = 'Tab'

function Key({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <kbd className="rounded-sm border border-border bg-background px-1 font-mono text-[11px]">
      {children}
    </kbd>
  )
}

function Suggestion({ label, code }: { label: string; code: string }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">
        {label}
      </span>
      <pre className="scrollbar-sleek max-h-28 overflow-auto rounded-sm bg-background p-1.5 font-mono text-[11px]">
        {code}
      </pre>
    </div>
  )
}

/** Type mode: what the grey text means right now, and the keys that act on it. */
export function CodingGuideTypeHint({
  typing
}: {
  typing: NonNullable<CodingGuideSession['typing']>
}): React.JSX.Element {
  // Cmd on macOS, Ctrl elsewhere — matches what the editor key handler accepts.
  const doneKey = navigator.userAgent.includes('Mac') ? '⌘↵' : 'Ctrl+Enter'
  if (typing.stage === 'manual') {
    return (
      <div className="flex flex-col gap-1.5 rounded-md bg-muted px-2 py-1.5 text-[12px]">
        <p>
          {translate(
            'codingGuide.type.manual',
            'The file no longer matches the guide, so the suggestion cannot be placed. Make this change yourself, then mark the step done.'
          )}
        </p>
        {typing.manual?.oldText ? (
          <Suggestion
            label={translate('codingGuide.type.manualReplace', 'Replace')}
            code={typing.manual.oldText}
          />
        ) : null}
        <Suggestion
          label={translate('codingGuide.type.manualWith', 'Suggested code')}
          code={typing.manual?.newText ?? ''}
        />
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-1 rounded-md bg-muted px-2 py-1.5 text-[12px] text-muted-foreground">
      <p className="text-foreground">
        {typing.complete
          ? translate(
              'codingGuide.type.complete',
              'Every suggested line is in. Mark the step done.'
            )
          : typing.stage === 'replace'
            ? translate(
                'codingGuide.type.replace',
                'The crossed-out code is what this step replaces. Type over it, or change it your way.'
              )
            : translate(
                'codingGuide.type.typing',
                'Type it your way. The grey text is only the suggestion.'
              )}
      </p>
      <p className="flex flex-wrap items-center gap-1">
        <Key>{TAB_KEY}</Key>
        {translate('codingGuide.type.acceptLine', 'writes the suggested rest of the line,')}
        <Key>{doneKey}</Key>
        {translate('codingGuide.type.done', 'marks the step done.')}
      </p>
    </div>
  )
}
