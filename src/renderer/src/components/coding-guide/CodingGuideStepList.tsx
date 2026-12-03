import React from 'react'
import { Check, Circle, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CodingGuideStep } from '../../../../shared/coding-guide'
import type { CodingGuideStepStatus } from './coding-guide-session-store'

function StatusIcon({ status }: { status: CodingGuideStepStatus }): React.JSX.Element {
  if (status === 'done') {
    return <Check className="size-3 shrink-0 text-muted-foreground" aria-hidden />
  }
  if (status === 'failed') {
    return <X className="size-3 shrink-0 text-destructive" aria-hidden />
  }
  return <Circle className="size-3 shrink-0 text-muted-foreground/50" aria-hidden />
}

/** The whole script at a glance, so the user sees what is coming before it is typed. */
export function CodingGuideStepList({
  steps,
  statuses,
  currentIndex
}: {
  steps: CodingGuideStep[]
  statuses: CodingGuideStepStatus[]
  currentIndex: number
}): React.JSX.Element {
  return (
    <ol className="scrollbar-sleek flex max-h-36 flex-col overflow-y-auto">
      {steps.map((step, index) => (
        <li
          key={step.id}
          aria-current={index === currentIndex ? 'step' : undefined}
          className={cn(
            'flex items-center gap-2 rounded-md px-2 py-1 text-[12px]',
            index === currentIndex ? 'bg-accent text-accent-foreground' : 'text-muted-foreground'
          )}
        >
          <StatusIcon status={statuses[index] ?? 'pending'} />
          <span className="min-w-0 flex-1 truncate">{step.title}</span>
          <span className="shrink-0 truncate font-mono text-[11px] text-muted-foreground/70">
            {step.file.split('/').pop()}
          </span>
        </li>
      ))}
    </ol>
  )
}
