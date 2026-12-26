import {
  requestVirtualizedScrollAnchorRecord,
  supersedeVirtualizedScrollAnchorRestore
} from '@/lib/list-interaction/virtualized-scrolling/requestVirtualizedScrollAnchorRecord'
import { requestScrollToCurrentWorkspaceReveal } from '@/lib/workspace/navigation/scroll-to-current-workspace-status'
import { useAppStore } from '@/store/index'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { composeWorktreeHostIdentity } from '../../../../../shared/worktree/host-qualified-identity'

const BOT_ACTIVE_ROW_SELECTOR =
  '[data-bot-sidebar-list] [aria-current="true"], [data-bot-sidebar-list] [data-active="true"]'
const WORKSPACE_ACTIVE_ROW_SELECTOR =
  '[data-workspace-agent-row][data-current="true"], [data-workspace-agent-row][data-focused-agent-pane="true"]'

const POLL_INTERVAL_MS = 60
const MAX_WAIT_FOR_MOUNT_MS = 720
const SETTLE_VERIFY_DELAYS_MS = [180, 420] as const
const CENTER_TOLERANCE_PX = 28

let activeNavigationToken = 0
let pendingFrameId: number | null = null
const pendingTimers = new Set<number>()

function clearPendingScrollTasks(): void {
  if (pendingFrameId !== null) {
    window.cancelAnimationFrame(pendingFrameId)
    pendingFrameId = null
  }
  for (const timerId of pendingTimers) {
    window.clearTimeout(timerId)
  }
  pendingTimers.clear()
}

function scheduleTimer(token: number, delayMs: number, callback: () => void): void {
  const timerId = window.setTimeout(() => {
    pendingTimers.delete(timerId)
    if (token !== activeNavigationToken) {
      return
    }
    callback()
  }, delayMs)
  pendingTimers.add(timerId)
}

function isRenderedRow(element: HTMLElement | null): element is HTMLElement {
  return element !== null && element.isConnected && element.getBoundingClientRect().height > 0
}

function findScrollContainer(element: HTMLElement): HTMLElement | null {
  let current = element.parentElement
  while (current) {
    const style = window.getComputedStyle(current)
    const overflowY = style.overflowY
    if (
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      current.scrollHeight > current.clientHeight + 1
    ) {
      return current
    }
    current = current.parentElement
  }
  return element.closest<HTMLElement>('[data-sidebar-content-viewport]')
}

function findActiveSidebarRow(
  workspaceId: string,
  hostId: ExecutionHostId,
  isBot: boolean
): HTMLElement | null {
  if (typeof document === 'undefined') {
    return null
  }
  if (isBot) {
    const botRow = document.querySelector<HTMLElement>(BOT_ACTIVE_ROW_SELECTOR)
    return isRenderedRow(botRow) ? botRow : null
  }

  const expectedIdentity = composeWorktreeHostIdentity(hostId, workspaceId)
  const worktreeNodes = document.querySelectorAll<HTMLElement>('[data-worktree-id]')
  let fallbackCandidate: HTMLElement | null = null

  for (const node of worktreeNodes) {
    if (node.dataset.worktreeId !== workspaceId) {
      continue
    }
    const row = node.querySelector<HTMLElement>(WORKSPACE_ACTIVE_ROW_SELECTOR)
    if (!isRenderedRow(row)) {
      continue
    }
    const nodeIdentity = node.dataset.worktreeHostIdentity
    if (!nodeIdentity || nodeIdentity === expectedIdentity) {
      return row
    }
    fallbackCandidate ??= row
  }

  if (fallbackCandidate) {
    return fallbackCandidate
  }

  if (useAppStore.getState().activeWorktreeId === workspaceId) {
    const globalRow = document.querySelector<HTMLElement>(WORKSPACE_ACTIVE_ROW_SELECTOR)
    return isRenderedRow(globalRow) ? globalRow : null
  }
  return null
}

function isRowCenteredInContainer(row: HTMLElement, container: HTMLElement): boolean {
  const rowRect = row.getBoundingClientRect()
  const containerRect = container.getBoundingClientRect()
  const rowCenter = (rowRect.top + rowRect.bottom) / 2
  const viewportCenter = (containerRect.top + containerRect.bottom) / 2
  const delta = rowCenter - viewportCenter

  if (Math.abs(delta) <= CENTER_TOLERANCE_PX) {
    return true
  }
  const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight)
  if (delta < 0 && container.scrollTop <= 1) {
    return true
  }
  if (delta > 0 && container.scrollTop >= maxScrollTop - 1) {
    return true
  }
  return false
}

function scrollRowToCenter(row: HTMLElement): HTMLElement | null {
  const scroller = findScrollContainer(row)
  const outerViewport = row.closest<HTMLElement>('[data-sidebar-content-viewport]')
  // Suppress virtualizer scroll-anchor restore before smooth scrolling so height re-measures do not snap back.
  if (scroller) {
    supersedeVirtualizedScrollAnchorRestore(scroller)
  }
  if (outerViewport && outerViewport !== scroller) {
    supersedeVirtualizedScrollAnchorRestore(outerViewport)
  }
  row.scrollIntoView({ block: 'center', behavior: 'smooth' })
  return scroller
}

function recordSettledScrollAnchor(row: HTMLElement): void {
  const scroller = findScrollContainer(row)
  if (scroller) {
    requestVirtualizedScrollAnchorRecord(scroller)
  }
}

export function cancelPendingSidebarCenterScroll(): void {
  activeNavigationToken += 1
  clearPendingScrollTasks()
}

export function scheduleSidebarSessionCenterReveal(options: {
  workspaceId: string
  hostId: ExecutionHostId
  isBot: boolean
  onFirstFrame?: () => void
}): void {
  const { workspaceId, hostId, isBot, onFirstFrame } = options
  activeNavigationToken += 1
  const token = activeNavigationToken
  clearPendingScrollTasks()

  let requestedWorkspaceReveal = false
  let startedAt = 0

  const scheduleSettleVerification = (): void => {
    for (const delayMs of SETTLE_VERIFY_DELAYS_MS) {
      scheduleTimer(token, delayMs, () => {
        const row = findActiveSidebarRow(workspaceId, hostId, isBot)
        if (!row) {
          return
        }
        const scroller = findScrollContainer(row)
        if (scroller && !isRowCenteredInContainer(row, scroller)) {
          scrollRowToCenter(row)
          return
        }
        recordSettledScrollAnchor(row)
      })
    }
  }

  const attemptCenter = (): void => {
    if (token !== activeNavigationToken) {
      return
    }
    const row = findActiveSidebarRow(workspaceId, hostId, isBot)
    if (row) {
      scrollRowToCenter(row)
      scheduleSettleVerification()
      return
    }

    if (!requestedWorkspaceReveal) {
      requestedWorkspaceReveal = true
      requestScrollToCurrentWorkspaceReveal({ highlight: false })
    }

    if (Date.now() - startedAt < MAX_WAIT_FOR_MOUNT_MS) {
      scheduleTimer(token, POLL_INTERVAL_MS, attemptCenter)
    }
  }

  pendingFrameId = window.requestAnimationFrame(() => {
    pendingFrameId = null
    if (token !== activeNavigationToken) {
      return
    }
    startedAt = Date.now()
    onFirstFrame?.()
    attemptCenter()
  })
}
