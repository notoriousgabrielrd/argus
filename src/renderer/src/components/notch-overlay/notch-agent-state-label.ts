import { translate } from '@/i18n/i18n'
import type { DashboardBucket } from '../../../../shared/dashboard-snapshot'
import type { NotchRowDetail } from './notch-overlay-agents'

export type NotchStateLabel = { text: string; tone: string }

export function notchStateLabel(bucket: DashboardBucket): NotchStateLabel {
  switch (bucket) {
    case 'attention':
      return {
        text: translate('auto.components.notchOverlay.NotchOverlayRoot.stateNeedsYou', 'Needs you'),
        tone: 'text-[color:var(--notch-danger)]'
      }
    case 'working':
      return {
        text: translate('auto.components.notchOverlay.NotchOverlayRoot.stateWorking', 'Working'),
        tone: 'text-[color:var(--notch-accent)]'
      }
    case 'done':
      return {
        text: translate('auto.components.notchOverlay.NotchOverlayRoot.stateDone', 'Done'),
        tone: 'text-white/70'
      }
    case 'idle':
      return {
        text: translate('auto.components.notchOverlay.NotchOverlayRoot.stateIdle', 'Idle'),
        tone: 'text-[color:var(--notch-text-secondary)]'
      }
  }
}

export function notchDetailTone(kind: NotchRowDetail['kind']): string {
  switch (kind) {
    case 'ask':
      return 'text-[color:var(--notch-danger)]'
    case 'message':
      return 'text-white/70'
    case 'location':
      return 'text-[color:var(--notch-text-secondary)]'
  }
}
