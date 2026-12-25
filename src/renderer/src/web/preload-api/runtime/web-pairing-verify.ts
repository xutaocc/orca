import { translate } from '@/i18n/i18n'
import { translateHostAccessLinkError } from '@/lib/remote-pairing/remote-pairing-copy'
import { pairedRuntimeConnectionFromOffer } from '../../../../../shared/remote-runtime/pairing/paired-runtime-connection'
import { parseHostAccessLink } from '../../../../../shared/remote-runtime/pairing/remote-pairing-address'
import { verifyRemotePairingRuntimeStatus } from '../../../../../shared/remote-runtime/pairing/remote-pairing-verification'
import type { RuntimeRpcResponse } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import type { RuntimeStatus } from '../../../../../shared/remote-runtime/session-graph/runtime-session-contracts'
import type { WebPairingOffer } from '../../pairing/web-pairing'
import { WebRuntimeClient } from '../../runtime/client/web-runtime-client'
import { isWebRuntimeUnauthorizedError } from '../../runtime/client/web-runtime-client-error'

export type VerifiedWebPairingResult =
  | {
      ok: true
      offer: WebPairingOffer
      usesSshTunnel: boolean
      runtimeStatus: RuntimeStatus
    }
  | {
      ok: false
      kind:
        | 'access-link-invalid'
        | 'host-unreachable'
        | 'connection-interrupted'
        | 'host-protocol-incompatible'
      message: string
    }

export async function verifyWebPairingAccessLink(
  pairingCode: string,
  allowLoopback?: boolean
): Promise<VerifiedWebPairingResult> {
  const parsed = parseHostAccessLink(pairingCode)
  if (!parsed.ok) {
    return {
      ok: false,
      kind: 'access-link-invalid',
      message: translateHostAccessLinkError(parsed.kind)
    }
  }
  if (parsed.value.endpointKind === 'loopback' && !allowLoopback) {
    return {
      ok: false,
      kind: 'host-unreachable',
      message: translate(
        'auto.web.webPreloadApi.loopbackPairingBlocked',
        'This access link points back to this device.'
      )
    }
  }
  let client: WebRuntimeClient | null = null
  try {
    client = new WebRuntimeClient(pairedRuntimeConnectionFromOffer(parsed.value.pairing))
    const response = (await client.call('status.get', undefined, {
      timeoutMs: 15_000
    })) as RuntimeRpcResponse<RuntimeStatus>
    if (!response.ok) {
      return {
        ok: false,
        kind: 'connection-interrupted',
        message: response.error.message
      }
    }
    const statusVerification = verifyRemotePairingRuntimeStatus(response.result)
    if (!statusVerification.ok) {
      return statusVerification
    }
    return {
      ok: true,
      offer: parsed.value.pairing,
      usesSshTunnel: parsed.value.endpointKind === 'loopback' && allowLoopback === true,
      runtimeStatus: statusVerification.runtimeStatus
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Invalid public key')) {
      return {
        ok: false,
        kind: 'access-link-invalid',
        message: translate(
          'auto.web.webPreloadApi.remotePairingInvalidDetails',
          'This access link contains invalid connection details.'
        )
      }
    }
    if (
      isWebRuntimeUnauthorizedError(error) ||
      (error instanceof Error && error.message.startsWith('Unauthorized.'))
    ) {
      return {
        ok: false,
        kind: 'access-link-invalid',
        message: error.message
      }
    }
    return {
      ok: false,
      kind: 'host-unreachable',
      message: translate(
        'auto.web.webPreloadApi.remotePairingUnreachable',
        'Cannot reach Orca at {{endpoint}}.',
        { endpoint: parsed.value.displayEndpoint }
      )
    }
  } finally {
    client?.close()
  }
}
