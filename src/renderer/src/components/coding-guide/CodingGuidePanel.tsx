import React from 'react'
import {
  Check,
  ChevronsRight,
  Keyboard,
  Minus,
  Pause,
  Play,
  RotateCcw,
  Undo2,
  X
} from 'lucide-react'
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
  commandCodingGuideTyping,
  discardCodingGuide,
  finishCodingGuideStepNow,
  playCodingGuideStep,
  toggleCodingGuidePause
} from './coding-guide-player'
import {
  CODING_GUIDE_SPEEDS,
  codingGuideStepBackIndex,
  useCodingGuideSession,
  type CodingGuidePhase,
  type CodingGuideSpeed
} from './coding-guide-session-store'
import type { CodingGuideMode } from '../../../../shared/coding-guide'
import { stepBackCodingGuide } from './coding-guide-step-undo'
import { CodingGuideBubble } from './CodingGuideBubble'
import { CodingGuideChooser } from './CodingGuideChooser'
import { CodingGuideIntro } from './CodingGuideIntro'
import { CodingGuideTypeHint } from './CodingGuideTypeHint'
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

function PrimaryAction({
  phase,
  mode,
  guideId
}: {
  phase: CodingGuidePhase
  mode: CodingGuideMode
  guideId: string
}): React.JSX.Element | null {
  switch (phase) {
    case 'intro':
      return null
    case 'ready':
      return (
        <Button size="sm" onClick={() => void playCodingGuideStep()}>
          {mode === 'type' ? <Keyboard /> : <Play />}
          {mode === 'type'
            ? translate('codingGuide.action.startTyping', 'Start typing')
            : translate('codingGuide.action.play', 'Play step')}
        </Button>
      )
    case 'playing':
      // Why: in type mode the user is the one typing, so the step ends when they say so.
      if (mode === 'type') {
        return (
          <Button size="sm" onClick={() => commandCodingGuideTyping('done')}>
            <Check />
            {translate('codingGuide.action.stepDone', 'Step done')}
          </Button>
        )
      }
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
        <Button size="sm" onClick={() => discardCodingGuide(guideId)}>
          {translate('codingGuide.action.done', 'Done')}
        </Button>
      )
  }
}

/** Mounted while any guide is kept: the open guide, its bubble, or the way back to the ones put away. */
export function CodingGuidePanel(): React.JSX.Element | null {
  const session = useCodingGuideSession((state) => state.session)
  const minimized = useCodingGuideSession((state) => state.minimized)
  const library = useCodingGuideSession((state) => state.library)
  const chooserOpen = useCodingGuideSession((state) => state.chooserOpen)
  if (session && !minimized) {
    return <CodingGuideWindow />
  }
  if (session) {
    return (
      <CodingGuideBubble
        label={`${session.stepStatuses.filter((status) => status === 'done').length}/${session.guide.steps.length}`}
        onOpen={() => useCodingGuideSession.getState().setMinimized(false)}
      />
    )
  }
  if (library.length === 0) {
    return null
  }
  if (chooserOpen) {
    return <CodingGuideChooser />
  }
  return (
    <CodingGuideBubble
      label={String(library.length)}
      onOpen={() => {
        const store = useCodingGuideSession.getState()
        // One guide waiting needs no list: open it.
        if (library.length === 1) {
          store.open(library[0].payload.guide.id)
        } else {
          store.setChooserOpen(true)
        }
      }}
    />
  )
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
  const setMode = useCodingGuideSession((state) => state.setMode)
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
        // Why right-[72px]: the floating-terminal toggle owns the 24–60px band from the right edge and stacks above this.
        !position && 'right-[72px] bottom-4'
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
            {phase === 'intro'
              ? translate('codingGuide.panel.label', 'Coding guide')
              : session.mode === 'watch'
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

      {phase === 'intro' ? (
        <CodingGuideIntro session={session} />
      ) : (
        <>
          <div className="flex items-center gap-2">
            <Progress value={(doneCount / guide.steps.length) * 100} className="h-1" />
            <span className="shrink-0 text-[12px] text-muted-foreground tabular-nums">
              {translate('codingGuide.panel.progress', 'Step {{current}} of {{total}}', {
                current: stepIndex + 1,
                total: guide.steps.length
              })}
            </span>
          </div>

          {step ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-medium">{step.title}</span>
              <span className="truncate font-mono text-[12px] text-muted-foreground">
                {step.file}
              </span>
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

          {session.typing && phase === 'playing' ? (
            <CodingGuideTypeHint typing={session.typing} />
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

          <CodingGuideStepList
            steps={guide.steps}
            statuses={stepStatuses}
            currentIndex={stepIndex}
          />

          <footer className="flex flex-col gap-3 border-t border-border pt-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <ToggleGroup
                type="single"
                size="sm"
                variant="outline"
                value={session.mode}
                // Why: a step already being written keeps its mode, so the switch waits for the step to end.
                disabled={typing || phase === 'reverting'}
                aria-label={translate('codingGuide.mode.label', 'Guide mode')}
                onValueChange={(value) => {
                  if (value === 'watch' || value === 'type') {
                    setMode(value)
                  }
                }}
              >
                <ToggleGroupItem value="watch" className="text-[12px]">
                  {translate('codingGuide.mode.watch', 'Watch')}
                </ToggleGroupItem>
                <ToggleGroupItem value="type" className="text-[12px]">
                  {translate('codingGuide.mode.type', 'Type')}
                </ToggleGroupItem>
              </ToggleGroup>
              {session.mode === 'watch' ? (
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
              ) : null}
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
              {typing && session.mode === 'watch' ? (
                <Button size="sm" variant="ghost" onClick={finishCodingGuideStepNow}>
                  <ChevronsRight />
                  {translate('codingGuide.action.finishStep', 'Finish step')}
                </Button>
              ) : null}
              {typing && session.mode === 'type' && session.typing?.stage !== 'manual' ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => commandCodingGuideTyping('use-suggestion')}
                >
                  <ChevronsRight />
                  {translate('codingGuide.action.useSuggestion', 'Use suggestion')}
                </Button>
              ) : null}
              <PrimaryAction phase={phase} mode={session.mode} guideId={guide.id} />
            </div>
          </footer>
        </>
      )}
    </section>
  )
}
