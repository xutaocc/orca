import { describe, expect, it, vi } from 'vitest'
import {
  collectPoolStatusSnapshots,
  findRemotePoolEnvironment,
  removeRemotePoolEnvironment,
  syncRemotePoolEnvironments,
  upsertRemotePoolEnvironment,
  type WebRemoteEnvironmentPoolState
} from './web-remote-environment-pool'
import type { StoredWebRuntimeEnvironment } from '../../pairing/web-runtime-environment'

function makeEnv(
  id: string,
  name: string,
  endpoint: string,
  pairingRevision = 1
): StoredWebRuntimeEnvironment {
  return {
    id,
    name,
    createdAt: 1000,
    updatedAt: 1000,
    pairingRevision,
    preferredEndpointId: `ws-${id}`,
    endpoints: [
      {
        id: `ws-${id}`,
        kind: 'websocket',
        label: 'WebSocket',
        endpoint,
        deviceToken: `tok-${id}-${pairingRevision}`,
        publicKeyB64: `key-${id}`
      }
    ]
  }
}

describe('web-remote-environment-pool', () => {
  it('syncs remotes without closing unchanged clients, closes replaced/removed ones, and aggregates snapshots', () => {
    const closeA = vi.fn()
    const closeB = vi.fn()
    const state: WebRemoteEnvironmentPoolState = {
      activeEnvironment: makeEnv('web-primary', 'Primary', 'ws://127.0.0.1:6770'),
      remoteEnvironments: new Map([
        ['env-a', makeEnv('env-a', '119ubuntu', 'ws://10.166.166.119:6768', 1)],
        ['env-b', makeEnv('env-b', '8845H', 'ws://10.166.166.12:6768', 1)]
      ]),
      remoteClients: new Map([
        [
          'env-a',
          { close: closeA, statusOwner: { read: () => ({ id: 'snap-a' }) } } as unknown as never
        ],
        [
          'env-b',
          { close: closeB, statusOwner: { read: () => ({ id: 'snap-b' }) } } as unknown as never
        ]
      ])
    }

    syncRemotePoolEnvironments(state, [
      makeEnv('web-primary', 'Primary', 'ws://127.0.0.1:6770'),
      makeEnv('env-a', '119ubuntu', 'ws://10.166.166.119:6768', 1),
      makeEnv('env-c', 'new-host', 'ws://10.166.166.13:6768', 1)
    ])

    expect(closeA).not.toHaveBeenCalled()
    expect(closeB).toHaveBeenCalledTimes(1)
    expect([...state.remoteEnvironments.keys()]).toEqual(['env-a', 'env-c'])
    expect(findRemotePoolEnvironment(state, '119ubuntu')?.id).toBe('env-a')
    expect(findRemotePoolEnvironment(state, 'env-c')?.name).toBe('new-host')

    upsertRemotePoolEnvironment(state, makeEnv('env-a', '119ubuntu', 'ws://10.166.166.119:6768', 2))
    expect(closeA).toHaveBeenCalledTimes(1)

    const snapshots = collectPoolStatusSnapshots(
      { statusOwner: { read: () => ({ id: 'snap-primary' }) } },
      [{ statusOwner: { read: () => ({ id: 'snap-remote' }) } }]
    )
    expect(snapshots).toEqual([{ id: 'snap-primary' }, { id: 'snap-remote' }])

    removeRemotePoolEnvironment(state, 'env-c')
    expect([...state.remoteEnvironments.keys()]).toEqual(['env-a'])
  })
})
