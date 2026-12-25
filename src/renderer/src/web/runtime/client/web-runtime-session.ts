import type {
  RuntimeHostStatusSnapshot,
  RuntimeHostStatusResponse
} from '../../../../../shared/remote-runtime/host-status/runtime-host-status'
import type { ZcodePlanSite } from '../../../../../shared/agent-accounts/usage-credentials/zcode-plan-sites'
import type { WorktreeVisibilityDefaults } from '../../../../../shared/repository/repo-types'
import { RuntimeRpcCallQueuePool } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-call-queue'
import type { RuntimeRpcResponse } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import type { Worktree } from '../../../../../shared/worktree/types'
import { WebRuntimeClient } from './web-runtime-client'
import {
  clearStoredWebRuntimeEnvironment,
  getPreferredWebRuntimeConnection,
  readStoredWebRuntimeEnvironment,
  replaceStoredTokenWithDeviceKey,
  updateStoredEnvironmentRuntimeId,
  type StoredWebRuntimeEnvironment
} from '../../pairing/web-runtime-environment'
import { webRuntimeCredentialFor } from './web-runtime-credentials'
import { registerActiveWebEnvironmentReader } from './web-active-environment-ref'
import {
  collectPoolStatusSnapshots,
  findRemotePoolEnvironment,
  pairingRevisionOfEnvironment,
  removeRemotePoolEnvironment,
  syncRemotePoolEnvironments,
  updateRemotePoolRuntimeIdentity,
  upsertRemotePoolEnvironment
} from './web-remote-environment-pool'

import { translate } from '@/i18n/i18n'

export const webRuntimeState: {
  activeEnvironment: StoredWebRuntimeEnvironment | null
  zcodePlanSiteRuntimeOwner: string | null
  zcodePlanSiteRuntimeValue: ZcodePlanSite | null
  worktreeVisibilityDefaultsRuntimeEnvironmentId: string | null
  worktreeVisibilityDefaultsRuntimeValue: WorktreeVisibilityDefaults | null
  worktreeCardDetailsRowRuntimeEnvironmentId: string | null
  worktreeCardV2RuntimeEnvironmentId: string | null
  activeClient: WebRuntimeClient | null
  activeClientEnvironmentId: string | null
  remoteEnvironments: Map<string, StoredWebRuntimeEnvironment>
  remoteClients: Map<string, WebRuntimeClient>
  cachedDetectedWorktrees: { loadedAt: number; worktrees: Worktree[] } | null
} = {
  activeEnvironment: null,
  zcodePlanSiteRuntimeOwner: null,
  zcodePlanSiteRuntimeValue: null,
  worktreeVisibilityDefaultsRuntimeEnvironmentId: null,
  worktreeVisibilityDefaultsRuntimeValue: null,
  worktreeCardDetailsRowRuntimeEnvironmentId: null,
  worktreeCardV2RuntimeEnvironmentId: null,
  activeClient: null,
  activeClientEnvironmentId: null,
  remoteEnvironments: new Map(),
  remoteClients: new Map(),
  cachedDetectedWorktrees: null
}

const statusListeners = new Set<(snapshot: RuntimeHostStatusSnapshot) => void>()
export function subscribeWebRuntimeStatus(
  callback: (snapshot: RuntimeHostStatusSnapshot) => void
): () => void {
  statusListeners.add(callback)
  return () => {
    statusListeners.delete(callback)
  }
}
export function readWebRuntimeStatusSnapshots(): RuntimeHostStatusSnapshot[] {
  return collectPoolStatusSnapshots(
    webRuntimeState.activeClient,
    webRuntimeState.remoteClients.values()
  )
}
export async function observeWebRuntimeStatus(
  selector: string,
  timeoutMs?: number,
  force?: true
): Promise<RuntimeHostStatusResponse> {
  const environment = resolveEnvironment(selector)
  if (manuallyDisconnectedEnvironmentIds.has(environment.id)) {
    return manuallyDisconnectedResponse(environment)
  }
  const existing =
    webRuntimeState.activeEnvironment?.id === environment.id
      ? webRuntimeState.activeClient?.statusOwner
      : webRuntimeState.remoteClients.get(environment.id)?.statusOwner
  if (existing) {
    return existing.refresh({ timeoutMs, observeOnly: true, ...(force ? { force } : {}) })
  }
  const transient = new WebRuntimeClient(getPreferredWebRuntimeConnection(environment), {
    reconnect: false,
    credential: credentialFor(environment)
  })
  try {
    return (await transient.call('status.get', undefined, {
      timeoutMs
    })) as RuntimeHostStatusResponse
  } finally {
    transient.close()
  }
}

export const manuallyDisconnectedEnvironmentIds = new Set<string>()

export const runtimeCallQueuePool = new RuntimeRpcCallQueuePool()

export function invalidateRuntimeWorktreeCaches(): void {
  webRuntimeState.cachedDetectedWorktrees = null
}

export const isPrimaryWebEnvironmentId = (environmentId: string): boolean =>
  webRuntimeState.activeEnvironment?.id === environmentId
export const listRemoteWebEnvironments = (): StoredWebRuntimeEnvironment[] =>
  Array.from(webRuntimeState.remoteEnvironments.values())
export const syncRemoteWebEnvironments = (envs: readonly StoredWebRuntimeEnvironment[]): void =>
  syncRemotePoolEnvironments(webRuntimeState, envs)
export const upsertRemoteWebEnvironment = (env: StoredWebRuntimeEnvironment): void =>
  upsertRemotePoolEnvironment(webRuntimeState, env)
export const removeRemoteWebEnvironment = (environmentId: string): void =>
  removeRemotePoolEnvironment(webRuntimeState, environmentId)
export function closeClientForEnvironment(environmentId: string): void {
  if (webRuntimeState.activeEnvironment?.id === environmentId) {
    closeActiveRuntimeClients()
    return
  }
  webRuntimeState.remoteClients.get(environmentId)?.close()
  webRuntimeState.remoteClients.delete(environmentId)
}

function createRuntimeClientForEnvironment(
  environment: StoredWebRuntimeEnvironment,
  allowKeyMigration: boolean
): WebRuntimeClient {
  return new WebRuntimeClient(getPreferredWebRuntimeConnection(environment), {
    credential: credentialFor(environment),
    allowKeyMigration,
    status: {
      environmentId: environment.id,
      pairingRevision: pairingRevisionOfEnvironment(environment),
      publish: (snapshot) => {
        for (const listener of statusListeners) {
          listener(snapshot)
        }
      },
      verified: (response) => updateEnvironmentFromResponse(environment, response)
    }
  })
}

export function getClientForEnvironment(
  environment: StoredWebRuntimeEnvironment
): WebRuntimeClient {
  if (manuallyDisconnectedEnvironmentIds.has(environment.id)) {
    throw new Error('runtime_manually_disconnected')
  }
  // Why: a request captured before a re-pair must not reopen a client with the replaced token.
  if (!isActivePairing(environment)) {
    throw new Error(PAIRING_CHANGED_MESSAGE)
  }
  if (webRuntimeState.activeEnvironment?.id === environment.id) {
    if (
      !webRuntimeState.activeClient ||
      webRuntimeState.activeClientEnvironmentId !== environment.id
    ) {
      webRuntimeState.activeClient?.close()
      webRuntimeState.activeClient = createRuntimeClientForEnvironment(environment, true)
      webRuntimeState.activeClientEnvironmentId = environment.id
    }
    return webRuntimeState.activeClient
  }
  let client = webRuntimeState.remoteClients.get(environment.id)
  if (!client) {
    // Keep shared desktop tokens intact on synced remote servers; do not migrate them to browser-only keys.
    client = createRuntimeClientForEnvironment(environment, false)
    webRuntimeState.remoteClients.set(environment.id, client)
  }
  return client
}

function credentialFor(environment: StoredWebRuntimeEnvironment) {
  return webRuntimeCredentialFor(environment, {
    forgetStoredToken: (deviceId) => {
      if (isActivePairing(environment) && webRuntimeState.activeEnvironment) {
        webRuntimeState.activeEnvironment = replaceStoredTokenWithDeviceKey(
          webRuntimeState.activeEnvironment,
          deviceId
        )
      }
    },
    // Why not close clients here: the transport is mid-verdict and moves itself to auth-failed.
    forgetPairing: () => {
      if (isActivePairing(environment)) {
        clearStoredWebRuntimeEnvironment()
        webRuntimeState.activeEnvironment = null
      }
    }
  })
}

export function closeActiveRuntimeClients(): void {
  webRuntimeState.activeClient?.close()
  webRuntimeState.activeClient = null
  webRuntimeState.activeClientEnvironmentId = null
  invalidateRuntimeWorktreeCaches()
}

export function disconnectActiveRuntimeEnvironment(): void {
  closeActiveRuntimeClients()
}

export function removeActiveRuntimeEnvironment(): void {
  disconnectActiveRuntimeEnvironment()
  clearStoredWebRuntimeEnvironment()
  webRuntimeState.activeEnvironment = null
}

export function manuallyDisconnectedResponse(
  environment: StoredWebRuntimeEnvironment
): RuntimeRpcResponse<never> {
  return {
    id: 'runtime.manualDisconnect',
    ok: false,
    error: {
      code: 'runtime_manually_disconnected',
      message: translate(
        'auto.web.webPreloadApi.runtimeEnvironmentManuallyDisconnected',
        'Runtime environment is manually disconnected.'
      )
    },
    _meta: { runtimeId: environment.runtimeId }
  }
}

export function resolveEnvironment(selector: string): StoredWebRuntimeEnvironment {
  const environment = requireActiveEnvironment()
  if (
    selector === environment.id ||
    selector === environment.name ||
    selector === 'active' ||
    environment.compatibleEnvironmentIds?.includes(selector)
  ) {
    return environment
  }
  const remote = findRemotePoolEnvironment(webRuntimeState, selector)
  if (remote) {
    return remote
  }
  throw new Error(`Unknown Orca runtime environment: ${selector}`)
}

export function requireActiveEnvironment(): StoredWebRuntimeEnvironment {
  webRuntimeState.activeEnvironment =
    webRuntimeState.activeEnvironment ?? readStoredWebRuntimeEnvironment()
  if (!webRuntimeState.activeEnvironment) {
    throw new Error(
      translate('web.runtime.pairServerFirst', 'Pair this web client with an Orca server first.')
    )
  }
  return webRuntimeState.activeEnvironment
}

export function requireActiveEnvironmentOrNull(): StoredWebRuntimeEnvironment | null {
  webRuntimeState.activeEnvironment =
    webRuntimeState.activeEnvironment ?? readStoredWebRuntimeEnvironment()
  return webRuntimeState.activeEnvironment
}

registerActiveWebEnvironmentReader((mode) =>
  mode === 'loaded' ? webRuntimeState.activeEnvironment : requireActiveEnvironmentOrNull()
)

const PAIRING_CHANGED_MESSAGE = 'The paired Orca server changed while the request was in progress.'

export function assertActiveEnvironment(environmentId: string): void {
  if (requireActiveEnvironment().id !== environmentId) {
    throw new Error(PAIRING_CHANGED_MESSAGE)
  }
}

/** Re-pairing the same server keeps its id, so only the revision tells the pairings apart. */
function isActivePairing(environment: StoredWebRuntimeEnvironment): boolean {
  const active = webRuntimeState.activeEnvironment
  if (active?.id === environment.id) {
    return pairingRevisionOfEnvironment(active) === pairingRevisionOfEnvironment(environment)
  }
  const remote = webRuntimeState.remoteEnvironments.get(environment.id)
  return (
    remote !== undefined &&
    pairingRevisionOfEnvironment(remote) === pairingRevisionOfEnvironment(environment)
  )
}

export function updateEnvironmentFromResponse(
  environment: StoredWebRuntimeEnvironment,
  response: RuntimeRpcResponse<unknown>
): void {
  if (!isActivePairing(environment)) {
    return
  }
  const runtimeId = response.ok ? response._meta.runtimeId : (response._meta?.runtimeId ?? null)
  const resultRecord =
    response.ok && typeof response.result === 'object' && response.result !== null
      ? (response.result as { pairedDeviceId?: unknown; machineName?: unknown })
      : null
  const pairedDeviceId =
    typeof resultRecord?.pairedDeviceId === 'string' ? resultRecord.pairedDeviceId : undefined
  const machineName =
    typeof resultRecord?.machineName === 'string' ? resultRecord.machineName : undefined
  const active = webRuntimeState.activeEnvironment
  if (active?.id === environment.id) {
    // Why the active record: the captured one may predate another reply's update of this pairing.
    webRuntimeState.activeEnvironment = updateStoredEnvironmentRuntimeId(
      active,
      runtimeId,
      pairedDeviceId,
      machineName
    )
    return
  }
  updateRemotePoolRuntimeIdentity(webRuntimeState, environment.id, runtimeId, pairedDeviceId)
}
