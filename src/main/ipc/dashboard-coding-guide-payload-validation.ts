import {
  DASHBOARD_MAX_CODING_GUIDES,
  DASHBOARD_MAX_LABEL_LENGTH
} from '../../shared/dashboard-snapshot'

const MAX_ID_LENGTH = 4_096
const MAX_CODING_GUIDE_ID_LENGTH = 64
const MAX_CODING_GUIDE_TITLE_LENGTH = 200
const MAX_CODING_GUIDE_PANE_KEY_LENGTH = 256

function isBoundedString(value: unknown, maxLength: number, allowEmpty = false): value is string {
  return typeof value === 'string' && value.length <= maxLength && (allowEmpty || value.length > 0)
}

function isCount(value: unknown): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

export function isCodingGuideOpenArgs(value: unknown): value is { guideId: string } {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    isBoundedString((value as Record<string, unknown>).guideId, MAX_CODING_GUIDE_ID_LENGTH)
  )
}

export function isDashboardCodingGuideList(value: unknown): boolean {
  if (value === undefined) {
    return true
  }
  return (
    Array.isArray(value) &&
    value.length <= DASHBOARD_MAX_CODING_GUIDES &&
    value.every((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        return false
      }
      const guide = entry as Record<string, unknown>
      return (
        isBoundedString(guide.id, MAX_CODING_GUIDE_ID_LENGTH) &&
        isBoundedString(guide.title, MAX_CODING_GUIDE_TITLE_LENGTH) &&
        isBoundedString(guide.worktreeId, MAX_ID_LENGTH) &&
        isBoundedString(guide.worktreeName, DASHBOARD_MAX_LABEL_LENGTH, true) &&
        (guide.paneKey === undefined ||
          isBoundedString(guide.paneKey, MAX_CODING_GUIDE_PANE_KEY_LENGTH)) &&
        isCount(guide.stepCount) &&
        isCount(guide.doneCount) &&
        typeof guide.active === 'boolean'
      )
    })
  )
}
