import type { KnownRuntimeEnvironment } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import type { StoredWebRuntimeEnvironment } from './web-runtime-environment'

export function knownEnvironmentToStoredWeb(
  environment: KnownRuntimeEnvironment
): StoredWebRuntimeEnvironment | null {
  const wsEndpoints = environment.endpoints
    .filter((entry) => entry.kind === 'websocket')
    .map((entry) => ({
      id: entry.id,
      kind: 'websocket' as const,
      label: entry.label,
      endpoint: entry.endpoint,
      deviceToken: entry.deviceToken,
      publicKeyB64: entry.publicKeyB64
    }))
  if (wsEndpoints.length === 0) {
    return null
  }
  const preferredEndpointId = wsEndpoints.some(
    (entry) => entry.id === environment.preferredEndpointId
  )
    ? environment.preferredEndpointId
    : wsEndpoints[0].id
  return {
    ...environment,
    preferredEndpointId,
    endpoints: wsEndpoints
  }
}
