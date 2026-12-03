import React from 'react'
import { ChevronsRight, Minus, Pause, Play, RotateCcw, Undo2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { translate } from '@/i18n/i18n'
import { cn } from '@/lib/utils'
import {
  advanceCodingGuide,
  closeCodingGuide,
  finishCodingGuideStepNow,
  playCodingGuideStep,
  stepBackCodingGuide,
  toggleCodingGuidePause
} from './coding-guide-player'
import {
  CODING_GUIDE_SPEEDS,
  codingGuideStepBackIndex,
  useCodingGuideSession,
  type CodingGuidePhase,
  type CodingGuideSpeed
} from './coding-guide-session-store'
import { CodingGuideBubble } from './CodingGuideBubble'
import { CodingGuideStepList } from './CodingGuideStepList'
import { useDraggablePosition } from './useDraggablePosition'
import './coding-guide.css'

function speedLabel(speed: CodingGuideSpeed): string {
  if (speed === CODING_GUIDE_SPEEDS[0]) {
    return translate('codingGuide.speed.slow', 'Slow')
  }
  if (speed === CODING_GUIDE_SPEEDS[1]) {
    return translate('codingGuide.speed.normal', 'Normal')
  }
  return translate('codingGuide.speed.fast', 'Fast')
}

function PrimaryAction({ phase }: { phase: CodingGuidePhase }): React.JSX.Element {
  switch (phase) {
    case 'ready':
      return (
        <Button size="sm" onClick={() => void playCodingGuideStep()}>
          <Play />
          {translate('codingGuide.action.play', 'Play step')}
        </Button>
      )
    case 'playing':
      return (
        <Button size="sm" variant="outline" onClick={toggleCodingGuidePause}>
          <Pause />
          {translate('codingGuide.action.pause', 'Pause')}
        </Button>
      )
    case 'paused':
      return (
        <Button size="sm" onClick={toggleCodingGuidePause}>
          <Play />
          {translate('codingGuide.action.resume', 'Resume')}
        </Button>
      )
    case 'between-steps':
      return (
        <Button size="sm" onClick={() => void advanceCodingGuide()}>
          <Play />
          {translate('codingGuide.action.next', 'Next step')}
        </Button>
      )
    case 'reverting':
      return (
        <Button size="sm" variant="outline" disabled>
          {translate('codingGuide.action.undoing', 'Undoing…')}
        </Button>
      )
    case 'failed':
      return (
        <Button size="sm" variant="outline" onClick={() => void playCodingGuideStep()}>
          <RotateCcw />
          {translate('codingGuide.action.retry', 'Retry step')}
        </Button>
      )
    case 'finished':
      return (
        <Button size="sm" onClick={closeCodingGuide}>
          {translate('codingGuide.action.done', 'Done')}
        </Button>
      )
  }
}

/** Mounted while a guide is active: the full panel, or its bubble when minimized. */
export function CodingGuidePanel(): React.JSX.Element | null {
  const session = useCodingGuideSession((state) => state.session)
  const minimized = useCodingGuideSession((state) => state.minimized)
  if (!session) {
    return null
  }
  if (minimized) {
    return (
      <CodingGuideBubble
        done={session.stepStatuses.filter((status) => status === 'done').length}
        total={session.guide.steps.length}
      />
    )
  }
  return <CodingGuideWindow />
}

/** Floating companion to the editor while a guide plays: what this step does, why, and the controls. */
function CodingGuideWindow(): React.JSX.Element | null {
  const session = useCodingGuideSession((state) => state.session)
  const setMinimized = useCodingGuideSession((state) => state.setMinimized)
  const { elementRef, position, onPointerDown } = useDraggablePosition<HTMLElement>(
    'argus.codingGuide.panelPosition'
  )
  const charsPerSecond = useCodingGuideSession((state) => state.charsPerSecond)
  const autoAdvance = useCodingGuideSession((state) => state.autoAdvance)
  const setCharsPerSecond = useCodingGuideSession((state) => state.setCharsPerSecond)
  const setAutoAdvance = useCodingGuideSession((state) => state.setAutoAdvance)
  if (!session) {
    return null
  }
  const { guide, stepIndex, stepStatuses, phase } = session
  const step = guide.steps[stepIndex]
  const doneCount = stepStatuses.filter((status) => status === 'done').length
  const typing = phase === 'playing' || phase === 'paused'

  return (
    <section
      ref={elementRef}
      aria-label={translate('codingGuide.panel.label', 'Coding guide')}
      className={cn(
        'coding-guide-panel scrollbar-sleek fixed z-40 flex max-h-[calc(100vh-1rem)] w-[380px] flex-col gap-3 overflow-y-auto rounded-xl border border-border bg-popover p-3 text-popover-foreground',
        !position && 'right-4 bottom-4'
      )}
      style={position ?? undefined}
      data-coding-guide-phase={phase}
    >
      <header className="flex items-start gap-2">
        {/* Why: the title block is the drag handle; the buttons beside it stay plain clicks. */}
        <div
          className="flex min-w-0 flex-1 cursor-grab touch-none flex-col gap-0.5 select-none active:cursor-grabbing"
          onPointerDown={onPointerDown}
          data-coding-guide-drag-handle
        >
          <span className="text-[11px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">
            {session.mode === 'watch'
              ? translate('codingGuide.panel.watchMode', 'Coding guide · Watch')
              : translate('codingGuide.panel.typeMode', 'Coding guide · Type')}
          </span>
          <span className="truncate text-sm font-medium">{guide.title}</span>
        </div>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={translate('codingGuide.action.minimize', 'Minimize')}
          onClick={() => setMinimized(true)}
        >
          <Minus />
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={translate('codingGuide.action.close', 'Close guide')}
          onClick={closeCodingGuide}
        >
          <X />
        </Button>
      </header>

      <div className="flex items-center gap-2">
        <Progress value={(doneCount / guide.steps.length) * 100} className="h-1" />
        <span className="shrink-0 text-[12px] text-muted-foreground tabular-nums">
          {translate('codingGuide.panel.progress', 'Step {{current}} of {{total}}', {
            current: stepIndex + 1,
            total: guide.steps.length
          })}
        </span>
      </div>

      {session.mode === 'type' ? (
        <p className="rounded-md bg-muted px-2 py-1.5 text-[12px] text-muted-foreground">
          {translate(
            'codingGuide.panel.typeModeUnavailable',
            'Typing over ghost text is not available yet. Playing a step types it for you.'
          )}
        </p>
      ) : null}

      {step ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium">{step.title}</span>
          <span className="truncate font-mono text-[12px] text-muted-foreground">{step.file}</span>
          {step.explanation ? (
            <p className="scrollbar-sleek max-h-32 overflow-y-auto text-[12px] leading-relaxed whitespace-pre-wrap">
              {step.explanation}
            </p>
          ) : null}
          {step.check ? (
            <div className="flex flex-col gap-0.5 rounded-md bg-muted px-2 py-1.5">
              <span className="text-[11px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">
                {translate('codingGuide.panel.check', 'Check')}
              </span>
              <p className="text-[12px] whitespace-pre-wrap">{step.check}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      {guide.verification && phase === 'ready' && stepIndex === 0 ? (
        <div className="flex flex-col gap-0.5 rounded-md bg-muted px-2 py-1.5">
          <span className="text-[11px] font-semibold tracking-[0.05em] text-muted-foreground uppercase">
            {translate('codingGuide.panel.verified', 'Tested before scripting')}
          </span>
          <code className="truncate font-mono text-[12px]">{guide.verification.command}</code>
          {guide.verification.result ? (
            <p className="text-[12px] text-muted-foreground">{guide.verification.result}</p>
          ) : null}
        </div>
      ) : null}

      {session.failure ? (
        <p role="alert" className="text-[12px] text-destructive">
          {session.failure}
        </p>
      ) : null}

      {phase === 'finished' ? (
        <p className="text-[12px] text-muted-foreground">
          {translate('codingGuide.panel.finished', 'Every step is written and saved.')}
        </p>
      ) : null}

      <CodingGuideStepList steps={guide.steps} statuses={stepStatuses} currentIndex={stepIndex} />

      <footer className="flex flex-col gap-3 border-t border-border pt-3">
        <div className="flex items-center gap-3">
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            value={String(charsPerSecond)}
            aria-label={translate('codingGuide.speed.label', 'Typing speed')}
            onValueChange={(value) => {
              const speed = CODING_GUIDE_SPEEDS.find((option) => String(option) === value)
              if (speed) {
                setCharsPerSecond(speed)
              }
            }}
          >
            {CODING_GUIDE_SPEEDS.map((speed) => (
              <ToggleGroupItem key={speed} value={String(speed)} className="text-[12px]">
                {speedLabel(speed)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="flex items-center gap-1.5">
            <Switch
              id="coding-guide-auto-advance"
              checked={autoAdvance}
              onCheckedChange={setAutoAdvance}
            />
            <Label htmlFor="coding-guide-auto-advance" className="text-[12px] font-normal">
              {translate('codingGuide.panel.autoAdvance', 'Auto-advance')}
            </Label>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="ghost"
            disabled={codingGuideStepBackIndex(session) === null}
            onClick={() => void stepBackCodingGuide()}
          >
            <Undo2 />
            {translate('codingGuide.action.back', 'Back')}
          </Button>
          <span className="flex-1" />
          {typing ? (
            <Button size="sm" variant="ghost" onClick={finishCodingGuideStepNow}>
              <ChevronsRight />
              {translate('codingGuide.action.finishStep', 'Finish step')}
            </Button>
          ) : null}
          <PrimaryAction phase={phase} />
        </div>
      </footer>
    </section>
  )
}
