import type { RuntimeAccessGrant } from '../../shared/remote-runtime/host-catalog/runtime-access-grants'
import type { XtWebAdminSharingRpcContext } from '../../shared/xt-web-admin/xt-web-admin-types'
import {
  isPairedMobileDevice,
  isSupersededMobileTokenRow,
  type DeviceEntry
} from '../runtime/rpc/server/pairing/device-entry'
import { formatDeviceKeyFingerprint } from '../runtime/rpc/server/pairing/device-key-fingerprint'
import { usesLegacyE2EE } from '../runtime/rpc/server/pairing/device-sighting'
import { getPairingNetworkInterfaces } from '../runtime/rpc/server/pairing/network/pairing-network-interfaces'
import { getWindowsDefaultRouteInterfaceNames } from '../runtime/rpc/server/pairing/network/windows-default-route-interfaces'
import {
  MOBILE_PAIRING_OFFER_TTL_MS,
  RUNTIME_PAIRING_OFFER_TTL_MS
} from '../runtime/rpc/server/pairing/pairing-offer-expiry'
import {
  requestMobilePairingOffer,
  requestRuntimePairingOffer,
  type PairingOfferServer
} from '../runtime/rpc/server/pairing/pairing-offer-requests'
import { usesOlderPairingMethod } from '../runtime/rpc/server/pairing/pairing-ticket-exchange'

type WebAdminSharingServer = PairingOfferServer &
  Parameters<typeof requestMobilePairingOffer>[0] & {
    getDeviceRegistry(): {
      isReadable(): boolean
      listDevices(options?: { fresh?: boolean }): readonly DeviceEntry[]
    } | null
    revokeRuntimeAccess(deviceId: string): boolean
    revokeMobileDevice(
      deviceId: string
    ): Promise<{ revoked: boolean; relayCleanupFailed?: boolean }>
  }

function toRuntimeAccessGrant(
  device: DeviceEntry,
  devices: readonly DeviceEntry[]
): RuntimeAccessGrant {
  return {
    deviceId: device.deviceId,
    name: device.name,
    createdAt: device.pairedAt,
    lastSeenAt: device.lastSeenAt > 0 ? device.lastSeenAt : null,
    expiresAt: device.offerExpiresAt ?? null,
    ...(device.pairingReach ? { reach: device.pairingReach } : {}),
    usesLegacyEncryption: usesLegacyE2EE(device),
    ...(usesOlderPairingMethod(device, devices) ? { olderPairingMethod: true as const } : {})
  }
}

export async function reissueRuntimeAccessLinkForServer(
  server: PairingOfferServer &
    Pick<WebAdminSharingServer, 'getDeviceRegistry' | 'revokeRuntimeAccess'>,
  args: { deviceId: string; address?: string }
) {
  const registry = server.getDeviceRegistry()
  const existing = registry
    ?.listDevices({ fresh: true })
    .find((device) => device.deviceId === args.deviceId)
  const reach = existing?.pairingReach ?? 'network'
  // Replace unused/expired offers in place; preserve already-connected devices without disconnecting them.
  if (existing && existing.lastSeenAt <= 0) {
    server.revokeRuntimeAccess(existing.deviceId)
  }
  const offer = await requestRuntimePairingOffer(
    server,
    {
      address: args.address,
      reach,
      rotate: true,
      offerTtlMs: RUNTIME_PAIRING_OFFER_TTL_MS
    },
    getWindowsDefaultRouteInterfaceNames
  )
  if (!offer.available) {
    return offer.reason === 'network_exposure_failed'
      ? { available: false as const, reason: offer.reason, guidance: offer.guidance }
      : { available: false as const }
  }
  return {
    available: true as const,
    pairingUrl: offer.pairingUrl,
    ...(offer.webClientUrl ? { webClientUrl: offer.webClientUrl } : {}),
    endpoint: offer.endpoint,
    deviceId: offer.deviceId,
    expiresAt: offer.offerExpiresAt
  }
}

export function createWebAdminSharingContext(
  server: WebAdminSharingServer
): XtWebAdminSharingRpcContext {
  return {
    listNetworkInterfaces: async () => ({
      interfaces: await getPairingNetworkInterfaces(
        server.getNetworkExposureBindHost(),
        getWindowsDefaultRouteInterfaceNames
      )
    }),
    getRuntimePairingUrl: async (args) => {
      const offer = await requestRuntimePairingOffer(
        server,
        {
          address: args?.address,
          rotate: args?.rotate,
          reach: args?.reach,
          offerTtlMs: RUNTIME_PAIRING_OFFER_TTL_MS
        },
        getWindowsDefaultRouteInterfaceNames
      )
      if (!offer.available) {
        return offer.reason === 'network_exposure_failed'
          ? { available: false as const, reason: offer.reason, guidance: offer.guidance }
          : { available: false as const }
      }
      return {
        available: true as const,
        pairingUrl: offer.pairingUrl,
        ...(offer.webClientUrl ? { webClientUrl: offer.webClientUrl } : {}),
        endpoint: offer.endpoint,
        deviceId: offer.deviceId,
        expiresAt: offer.offerExpiresAt
      }
    },
    listRuntimeAccessGrants: () => {
      const registry = server.getDeviceRegistry()
      if (!registry) {
        return { grants: [] }
      }
      const all = registry.listDevices({ fresh: true })
      return {
        grants: all
          .filter((d) => d.scope === 'runtime' && d.parentDeviceId === undefined)
          .sort((a, b) => b.pairedAt - a.pairedAt)
          .map((d) => toRuntimeAccessGrant(d, all))
      }
    },
    revokeRuntimeAccess: (deviceId) => {
      const registry = server.getDeviceRegistry()
      if (!registry) {
        return { revoked: false }
      }
      const revoked = server.revokeRuntimeAccess(deviceId)
      if (
        !revoked &&
        registry.isReadable() &&
        !registry.listDevices({ fresh: true }).some((device) => device.deviceId === deviceId)
      ) {
        return { revoked: false, alreadyRevoked: true }
      }
      return { revoked }
    },
    reissueRuntimeAccessLink: (args) => reissueRuntimeAccessLinkForServer(server, args),
    getMobilePairingOffer: async (args) => {
      const offer = await requestMobilePairingOffer(
        server,
        {
          address: args?.address,
          connectionMode: args?.connectionMode,
          localPath: args?.localPath,
          rotate: args?.rotate,
          offerTtlMs: MOBILE_PAIRING_OFFER_TTL_MS
        },
        getWindowsDefaultRouteInterfaceNames
      )
      if (!offer.available) {
        return {
          available: false as const,
          ...(offer.reason ? { reason: offer.reason } : {}),
          ...(offer.guidance ? { guidance: offer.guidance } : {})
        }
      }
      return {
        available: true as const,
        pairingUrl: offer.pairingUrl,
        endpoint: offer.endpoint,
        deviceId: offer.deviceId,
        connectionMode: offer.connectionMode,
        expiresAt: offer.offerExpiresAt
      }
    },
    listMobileDevices: () => {
      const registry = server.getDeviceRegistry()
      if (!registry) {
        return { devices: [] }
      }
      const all = registry.listDevices({ fresh: true })
      return {
        devices: all
          .filter((d) => isPairedMobileDevice(d) && !isSupersededMobileTokenRow(d, all))
          .map((d) => {
            const keyFingerprint = formatDeviceKeyFingerprint(d.devicePublicKeyB64)
            return {
              deviceId: d.deviceId,
              name: d.name,
              pairedAt: d.pairedAt,
              lastSeenAt: d.lastSeenAt,
              usesLegacyEncryption: usesLegacyE2EE(d),
              ...(d.accountPhone ? { signedIn: true as const } : {}),
              ...(usesOlderPairingMethod(d, all) ? { olderPairingMethod: true as const } : {}),
              ...(keyFingerprint ? { keyFingerprint } : {})
            }
          })
      }
    },
    revokeMobileDevice: async (deviceId) => {
      const registry = server.getDeviceRegistry()
      if (!registry) {
        return { revoked: false }
      }
      const { revoked, ...rest } = await server.revokeMobileDevice(deviceId)
      if (
        !revoked &&
        registry.isReadable() &&
        !registry.listDevices({ fresh: true }).some((device) => device.deviceId === deviceId)
      ) {
        return { revoked: false, alreadyRevoked: true }
      }
      return { revoked, ...rest }
    }
  }
}
