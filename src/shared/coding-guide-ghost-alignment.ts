/**
 * Decides which parts of a step's suggested code are still worth showing as ghost text while
 * the user types freely. Lines the user already wrote (as suggested) drop out; everything else
 * stays visible near where it belongs, whatever else the user chose to write.
 */
export type CodingGuideGhostZone = {
  /** Index into the user's lines the ghost lines follow; -1 puts them before the first line. */
  afterLine: number
  lines: string[]
}

export type CodingGuideGhostAlignment = {
  /** Suggested text to write at the cursor. */
  inline: string
  /** Suggested text that belongs at the end of the cursor's line, past what is already right of the cursor. */
  trailing: string
  zones: CodingGuideGhostZone[]
  /** Every non-blank suggested line is present in the user's text. */
  complete: boolean
}

function isBlank(line: string): boolean {
  return line.trim() === ''
}

/** Why indentation first: a lone `}` must pair with the suggested brace at its own depth, not the nearest one. */
function findSuggestedLine(target: string[], from: number, line: string): number {
  const exact = line.trimEnd()
  for (let index = from; index < target.length; index += 1) {
    if (target[index].trimEnd() === exact) {
      return index
    }
  }
  const loose = line.trim()
  for (let index = from; index < target.length; index += 1) {
    if (target[index].trim() === loose) {
      return index
    }
  }
  return -1
}

function findSuggestedLineStartingWith(target: string[], from: number, typed: string): number {
  if (typed === '') {
    return from < target.length ? from : -1
  }
  for (let index = from; index < target.length; index += 1) {
    if (target[index].trimStart().startsWith(typed)) {
      return index
    }
  }
  return -1
}

export function alignCodingGuideGhost(args: {
  userLines: string[]
  targetLines: string[]
  /** Line and 0-based column of the cursor inside `userLines`; -1 when it is elsewhere. */
  cursorLine: number
  cursorColumn: number
}): CodingGuideGhostAlignment {
  const { userLines, targetLines, cursorLine, cursorColumn } = args
  const zones: CodingGuideGhostZone[] = []
  let inline = ''
  let trailing = ''
  let next = 0
  let complete = true

  const leaveBehind = (until: number, afterLine: number): void => {
    const lines = targetLines.slice(next, until)
    if (lines.some((line) => !isBlank(line))) {
      zones.push({ afterLine, lines })
      complete = false
    }
    next = until
  }

  userLines.forEach((line, index) => {
    if (!isBlank(line)) {
      const matched = findSuggestedLine(targetLines, next, line)
      if (matched !== -1) {
        leaveBehind(matched, index - 1)
        next = matched + 1
        return
      }
    } else if (index !== cursorLine) {
      if (next < targetLines.length && isBlank(targetLines[next])) {
        next += 1
      }
      return
    }
    if (index !== cursorLine) {
      return
    }
    const typed = line.slice(0, cursorColumn).trimStart()
    const continued = findSuggestedLineStartingWith(targetLines, next, typed)
    if (continued === -1) {
      return
    }
    leaveBehind(continued, index - 1)
    const rest = targetLines[continued].trimStart().slice(typed.length).trimEnd()
    // Why: an auto-closed bracket already sits right of the cursor, so the ghost splits around it instead of repeating it.
    const rightOfCursor = line.slice(cursorColumn).trim()
    const closing = rightOfCursor === '' ? -1 : rest.lastIndexOf(rightOfCursor)
    inline = closing === -1 ? rest : rest.slice(0, closing)
    trailing = closing === -1 ? '' : rest.slice(closing + rightOfCursor.length)
    if (inline !== '' || trailing !== '') {
      complete = false
    }
    next = continued + 1
  })

  leaveBehind(targetLines.length, userLines.length - 1)
  return { inline, trailing, zones, complete }
}
