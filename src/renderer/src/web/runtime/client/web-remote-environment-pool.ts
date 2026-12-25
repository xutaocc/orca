import type { StoredWebRuntimeEnvironment } from '../../pairing/web-runtime-environment'
import type { WebRuntimeClient } from './web-runtime-client'

export type WebRemoteEnvironmentPoolState = {
  activeEnvironment: StoredWebRuntimeEnvironment | null
  remoteEnvironments: Map<string, StoredWebRuntimeEnvironment>
  remoteClients: Map<string, WebRuntimeClient>
}

export function pairingRevisionOfEnvironment(environment: StoredWebRuntimeEnvironment): number {
  return environment.pairingRevision ?? environment.createdAt
}

function remoteEndpointChanged(
  prev: StoredWebRuntimeEnvironment,
  next: StoredWebRuntimeEnvironment
): boolean {
  const a = prev.endpoints[0]
  const b = next.endpoints[0]
  return (
    pairingRevisionOfEnvironment(prev) !== pairingRevisionOfEnvironment(next) ||
    a?.endpoint !== b?.endpoint ||
    a?.deviceToken !== b?.deviceToken ||
    a?.publicKeyB64 !== b?.publicKeyB64
  )
}

export function syncRemotePoolEnvironments(
  state: WebRemoteEnvironmentPoolState,
  environments: readonly StoredWebRuntimeEnvironment[]
): void {
  const nextIds = new Set<string>()
  for (const env of environments) {
    if (env.id === state.activeEnvironment?.id) {
      continue
    }
    nextIds.add(env.id)
    const prev = state.remoteEnvironments.get(env.id)
    if (prev && remoteEndpointChanged(prev, env)) {
      state.remoteClients.get(env.id)?.close()
      state.remoteClients.delete(env.id)
    }
    state.remoteEnvironments.set(env.id, env)
  }
  for (const id of Array.from(state.remoteEnvironments.keys())) {
    if (!nextIds.has(id)) {
      state.remoteClients.get(id)?.close()
      state.remoteClients.delete(id)
      state.remoteEnvironments.delete(id)
    }
  }
}

export function upsertRemotePoolEnvironment(
  state: WebRemoteEnvironmentPoolState,
  environment: StoredWebRuntimeEnvironment
): void {
  const prev = state.remoteEnvironments.get(environment.id)
  if (prev && remoteEndpointChanged(prev, environment)) {
    state.remoteClients.get(environment.id)?.close()
    state.remoteClients.delete(environment.id)
  }
  state.remoteEnvironments.set(environment.id, environment)
}

export function removeRemotePoolEnvironment(
  state: WebRemoteEnvironmentPoolState,
  environmentId: string
): void {
  state.remoteClients.get(environmentId)?.close()
  state.remoteClients.delete(environmentId)
  state.remoteEnvironments.delete(environmentId)
}

export function findRemotePoolEnvironment(
  state: WebRemoteEnvironmentPoolState,
  selector: string
): StoredWebRuntimeEnvironment | null {
  const byId = state.remoteEnvironments.get(selector)
  if (byId) {
    return byId
  }
  for (const candidate of state.remoteEnvironments.values()) {
    if (candidate.name === selector || candidate.compatibleEnvironmentIds?.includes(selector)) {
      return candidate
    }
  }
  return null
}

export function updateRemotePoolRuntimeIdentity(
  state: WebRemoteEnvironmentPoolState,
  environmentId: string,
  runtimeId: string | null,
  pairedDeviceId?: string
): void {
  const remote = state.remoteEnvironments.get(environmentId)
  if (!remote) {
    return
  }
  state.remoteEnvironments.set(environmentId, {
    ...remote,
    runtimeId,
    ...(pairedDeviceId ? { pairedDeviceId } : {})
  })
}

export function collectPoolStatusSnapshots<TSnapshot>(
  primaryClient: { statusOwner?: { read(): TSnapshot | null } } | null,
  remoteClients: Iterable<{ statusOwner?: { read(): TSnapshot | null } }>
): TSnapshot[] {
  const snapshots: TSnapshot[] = []
  const primary = primaryClient?.statusOwner?.read()
  if (primary) {
    snapshots.push(primary)
  }
  for (const client of remoteClients) {
    const snapshot = client.statusOwner?.read()
    if (snapshot) {
      snapshots.push(snapshot)
    }
  }
  return snapshots
}
