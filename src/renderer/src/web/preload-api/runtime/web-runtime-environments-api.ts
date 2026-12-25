import type { PreloadApi } from '../../../../../preload/api-types'
import type { RuntimeStatus } from '../../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import {
  XT_WEB_ADMIN_ENVIRONMENTS_LIST_RPC,
  XT_WEB_ADMIN_ENVIRONMENTS_REMOVE_RPC,
  XT_WEB_ADMIN_ENVIRONMENTS_REPAIR_RPC,
  XT_WEB_ADMIN_ENVIRONMENTS_UPSERT_RPC,
  type XtWebAdminListEnvironmentsResult,
  type XtWebAdminRemoveEnvironmentResult,
  type XtWebAdminRepairEnvironmentResult,
  type XtWebAdminUpsertEnvironmentResult
} from '../../../../../shared/xt-web-admin/xt-web-admin-types'
import { translate } from '@/i18n/i18n'
import { parseWebPairingInput } from '../../pairing/web-pairing'
import { knownEnvironmentToStoredWeb } from '../../pairing/web-remote-environment-codec'
import {
  createStoredWebRuntimeEnvironment,
  redactStoredWebRuntimeEnvironment,
  saveStoredWebRuntimeEnvironment,
  type StoredWebRuntimeEnvironment
} from '../../pairing/web-runtime-environment'
import {
  callEnvironmentEnvelope,
  callRuntimeResult,
  callWebRuntimeEnvironment,
  getWebRuntimeStatus
} from '../../runtime/client/web-runtime-calls'
import {
  closeActiveRuntimeClients,
  closeClientForEnvironment,
  disconnectActiveRuntimeEnvironment,
  getClientForEnvironment,
  isPrimaryWebEnvironmentId,
  listRemoteWebEnvironments,
  manuallyDisconnectedEnvironmentIds,
  readWebRuntimeStatusSnapshots,
  removeActiveRuntimeEnvironment,
  removeRemoteWebEnvironment,
  requireActiveEnvironmentOrNull,
  resolveEnvironment,
  subscribeWebRuntimeStatus,
  syncRemoteWebEnvironments,
  upsertRemoteWebEnvironment,
  webRuntimeState
} from '../../runtime/client/web-runtime-session'
import {
  createWebRuntimeSubscriptionApiControl,
  type WebRuntimeSubscriptionRegistration
} from './web-runtime-crew-subscription'
import { createWebRuntimeEnvironmentSubscriber } from './web-runtime-subscription'
import { verifyWebPairingAccessLink } from './web-pairing-verify'

const pendingSubscriptions = new Map<string, WebRuntimeSubscriptionRegistration>()

async function syncRemotesFromPrimary(): Promise<StoredWebRuntimeEnvironment[]> {
  try {
    const response = await callRuntimeResult<XtWebAdminListEnvironmentsResult>(
      XT_WEB_ADMIN_ENVIRONMENTS_LIST_RPC,
      undefined,
      10_000
    )
    const converted = response.environments
      .map(knownEnvironmentToStoredWeb)
      .filter((entry): entry is StoredWebRuntimeEnvironment => entry !== null)
    syncRemoteWebEnvironments(converted)
  } catch {
    // Keep cached remotes if the host does not support xtWebAdmin or is temporarily unreachable.
  }
  return listRemoteWebEnvironments()
}

export function createRuntimeEnvironmentsApi(): PreloadApi['runtimeEnvironments'] {
  return {
    onStatusChanged: subscribeWebRuntimeStatus,
    getStatusSnapshots: async () => readWebRuntimeStatusSnapshots(),
    list: async () => {
      const primary = requireActiveEnvironmentOrNull()
      if (!primary) {
        return []
      }
      const remotes = await syncRemotesFromPrimary()
      return [
        redactStoredWebRuntimeEnvironment(primary),
        ...remotes.map(redactStoredWebRuntimeEnvironment)
      ]
    },
    addFromPairingCode: async ({ name, pairingCode }) => {
      const offer = parseWebPairingInput(pairingCode)
      if (!offer) {
        throw new Error('Invalid Orca pairing code.')
      }
      const previousEnvironment = webRuntimeState.activeEnvironment
      closeActiveRuntimeClients()
      webRuntimeState.activeEnvironment = createStoredWebRuntimeEnvironment({
        name,
        offer,
        previousEnvironment
      })
      manuallyDisconnectedEnvironmentIds.clear()
      saveStoredWebRuntimeEnvironment(webRuntimeState.activeEnvironment)
      return { environment: redactStoredWebRuntimeEnvironment(webRuntimeState.activeEnvironment) }
    },
    verifyAndAddFromPairingCode: async ({ name, pairingCode, allowLoopback }) => {
      const verified = await verifyWebPairingAccessLink(pairingCode, allowLoopback)
      if (!verified.ok) {
        return verified
      }
      const { offer, usesSshTunnel, runtimeStatus } = verified
      const primary = requireActiveEnvironmentOrNull()
      if (primary) {
        try {
          const outcome = await callRuntimeResult<XtWebAdminUpsertEnvironmentResult>(
            XT_WEB_ADMIN_ENVIRONMENTS_UPSERT_RPC,
            {
              name,
              pairingCode,
              ...(usesSshTunnel ? { connectionDependency: 'ssh-tunnel' as const } : {}),
              ...(runtimeStatus.platform ? { hostPlatform: runtimeStatus.platform } : {}),
              ...(runtimeStatus.runtimeId ? { runtimeId: runtimeStatus.runtimeId } : {})
            },
            15_000
          )
          const stored = knownEnvironmentToStoredWeb(outcome.environment)
          if (!stored) {
            throw new Error('No WebSocket endpoint returned by host.')
          }
          manuallyDisconnectedEnvironmentIds.delete(stored.id)
          upsertRemoteWebEnvironment(stored)
          getClientForEnvironment(stored).statusOwner?.acceptVerified({
            id: 'status.get',
            ok: true,
            result: runtimeStatus,
            _meta: { runtimeId: runtimeStatus.runtimeId }
          })
          return {
            ok: true,
            environment: redactStoredWebRuntimeEnvironment(stored),
            runtimeStatus,
            updatedExisting: outcome.updatedExisting
          }
        } catch (error) {
          return {
            ok: false,
            kind: 'environment-save-failed',
            message:
              error instanceof Error && error.message
                ? error.message
                : translate(
                    'auto.web.webPreloadApi.remotePairingSaveFailed',
                    'Orca verified the host but could not save it. Check browser storage and try again.'
                  )
          }
        }
      }
      const nextEnvironment = {
        ...createStoredWebRuntimeEnvironment({
          name,
          offer,
          previousEnvironment: webRuntimeState.activeEnvironment,
          ...(usesSshTunnel ? { connectionDependency: 'ssh-tunnel' as const } : {})
        }),
        ...(runtimeStatus.pairedDeviceId ? { pairedDeviceId: runtimeStatus.pairedDeviceId } : {})
      }
      try {
        saveStoredWebRuntimeEnvironment(nextEnvironment)
      } catch {
        return {
          ok: false,
          kind: 'environment-save-failed',
          message: translate(
            'auto.web.webPreloadApi.remotePairingSaveFailed',
            'Orca verified the host but could not save it. Check browser storage and try again.'
          )
        }
      }
      manuallyDisconnectedEnvironmentIds.clear()
      closeActiveRuntimeClients()
      webRuntimeState.activeEnvironment = nextEnvironment
      getClientForEnvironment(nextEnvironment).statusOwner?.acceptVerified({
        id: 'status.get',
        ok: true,
        result: runtimeStatus,
        _meta: { runtimeId: runtimeStatus.runtimeId }
      })
      return {
        ok: true,
        environment: redactStoredWebRuntimeEnvironment(nextEnvironment),
        runtimeStatus
      }
    },
    repairFromPairingCode: async ({ selector, pairingCode, allowLoopback }) => {
      const target = resolveEnvironment(selector)
      if (isPrimaryWebEnvironmentId(target.id)) {
        return {
          ok: false,
          kind: 'environment-save-failed',
          message: translate(
            'auto.web.webPreloadApi.remotePairingRepairUnavailable',
            'Re-pairing is not available in the browser. Pair this browser with the server again.'
          )
        }
      }
      const verified = await verifyWebPairingAccessLink(pairingCode, allowLoopback)
      if (!verified.ok) {
        return verified
      }
      const { usesSshTunnel, runtimeStatus } = verified
      try {
        const outcome = await callRuntimeResult<XtWebAdminRepairEnvironmentResult>(
          XT_WEB_ADMIN_ENVIRONMENTS_REPAIR_RPC,
          {
            selector: target.id,
            pairingCode,
            ...(usesSshTunnel ? { connectionDependency: 'ssh-tunnel' as const } : {}),
            ...(runtimeStatus.platform ? { hostPlatform: runtimeStatus.platform } : {}),
            ...(runtimeStatus.runtimeId ? { runtimeId: runtimeStatus.runtimeId } : {})
          },
          15_000
        )
        const stored = knownEnvironmentToStoredWeb(outcome.environment)
        if (!stored) {
          throw new Error('No WebSocket endpoint returned by host.')
        }
        manuallyDisconnectedEnvironmentIds.delete(stored.id)
        upsertRemoteWebEnvironment(stored)
        getClientForEnvironment(stored).statusOwner?.acceptVerified({
          id: 'status.get',
          ok: true,
          result: runtimeStatus,
          _meta: { runtimeId: runtimeStatus.runtimeId }
        })
        return {
          ok: true,
          environment: redactStoredWebRuntimeEnvironment(stored),
          runtimeStatus
        }
      } catch (error) {
        return {
          ok: false,
          kind: 'environment-save-failed',
          message:
            error instanceof Error && error.message
              ? error.message
              : translate(
                  'auto.web.webPreloadApi.remotePairingSaveFailed',
                  'Orca verified the host but could not save it. Check browser storage and try again.'
                )
        }
      }
    },
    bindTeammateView: async () => {},
    resolve: async ({ selector }) =>
      redactStoredWebRuntimeEnvironment(resolveEnvironment(selector)),
    remove: async ({ selector }) => {
      const environment = resolveEnvironment(selector)
      if (isPrimaryWebEnvironmentId(environment.id)) {
        removeActiveRuntimeEnvironment()
      } else {
        await callRuntimeResult<XtWebAdminRemoveEnvironmentResult>(
          XT_WEB_ADMIN_ENVIRONMENTS_REMOVE_RPC,
          { selector: environment.id },
          15_000
        )
        removeRemoteWebEnvironment(environment.id)
      }
      manuallyDisconnectedEnvironmentIds.delete(environment.id)
      return { removed: redactStoredWebRuntimeEnvironment(environment) }
    },
    disconnect: async ({ selector }) => {
      const environment = resolveEnvironment(selector)
      manuallyDisconnectedEnvironmentIds.add(environment.id)
      if (isPrimaryWebEnvironmentId(environment.id)) {
        disconnectActiveRuntimeEnvironment()
      } else {
        closeClientForEnvironment(environment.id)
      }
      return { disconnected: redactStoredWebRuntimeEnvironment(environment) }
    },
    connect: ({ selector, timeoutMs }) => {
      const environment = resolveEnvironment(selector)
      manuallyDisconnectedEnvironmentIds.delete(environment.id)
      closeClientForEnvironment(environment.id)
      return callEnvironmentEnvelope<RuntimeStatus>(
        environment.id,
        'status.get',
        undefined,
        timeoutMs
      )
    },
    getStatus: getWebRuntimeStatus,
    prepareBrowserClientHostPlacement: async () => ({ kind: 'server' }),
    call: callWebRuntimeEnvironment,
    managedOrcad: undefined,
    portForwards: undefined,
    wslHosts: undefined,
    ...createWebRuntimeSubscriptionApiControl(pendingSubscriptions),
    subscribe: createWebRuntimeEnvironmentSubscriber(pendingSubscriptions)
  }
}
