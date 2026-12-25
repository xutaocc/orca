import { encodePairingQrDataUrl } from '@/lib/remote-pairing/pairing-qr-data-url'
import type { PreloadApi } from '../../../../../preload/api-types'
import type { RuntimeAccessGrant } from '../../../../../shared/remote-runtime/host-catalog/runtime-access-grants'
import {
  XT_WEB_ADMIN_SHARING_GET_MOBILE_OFFER_RPC,
  XT_WEB_ADMIN_SHARING_GET_PAIRING_URL_RPC,
  XT_WEB_ADMIN_SHARING_LIST_GRANTS_RPC,
  XT_WEB_ADMIN_SHARING_LIST_INTERFACES_RPC,
  XT_WEB_ADMIN_SHARING_LIST_MOBILE_DEVICES_RPC,
  XT_WEB_ADMIN_SHARING_REISSUE_GRANT_RPC,
  XT_WEB_ADMIN_SHARING_REVOKE_GRANT_RPC,
  XT_WEB_ADMIN_SHARING_REVOKE_MOBILE_DEVICE_RPC,
  type XtWebAdminGetMobilePairingOfferResult,
  type XtWebAdminGetRuntimePairingUrlResult,
  type XtWebAdminMobileDevice,
  type XtWebAdminNetworkInterface
} from '../../../../../shared/xt-web-admin/xt-web-admin-types'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import { noopUnsubscribe } from '../web-storage'

type MobileApi = PreloadApi['mobile']

const getPairingQR: MobileApi['getPairingQR'] = async (args) => {
  const offer = await callRuntimeResult<XtWebAdminGetMobilePairingOfferResult>(
    XT_WEB_ADMIN_SHARING_GET_MOBILE_OFFER_RPC,
    {
      ...(args?.address ? { address: args.address } : {}),
      ...(args?.connectionMode ? { connectionMode: args.connectionMode } : {}),
      ...(args?.localPath !== undefined ? { localPath: args.localPath } : {}),
      ...(args?.rotate ? { rotate: true } : {})
    },
    15_000
  ).catch(() => ({ available: false as const }))
  if (!offer.available) {
    return offer
  }
  const qr = await encodePairingQrDataUrl(offer.pairingUrl)
  return {
    available: true,
    ...qr,
    ...(qr.qrDataUrl === null ? { qrError: 'encoding_failed' as const } : {}),
    pairingUrl: offer.pairingUrl,
    endpoint: offer.endpoint,
    deviceId: offer.deviceId,
    connectionMode: offer.connectionMode,
    expiresAt: offer.expiresAt
  }
}

const listDevices: MobileApi['listDevices'] = async () =>
  callRuntimeResult<{ devices: XtWebAdminMobileDevice[] }>(
    XT_WEB_ADMIN_SHARING_LIST_MOBILE_DEVICES_RPC,
    undefined,
    10_000
  ).catch(() => ({ devices: [] }))

const revokeDevice: MobileApi['revokeDevice'] = async ({ deviceId }) =>
  callRuntimeResult<{
    revoked: boolean
    alreadyRevoked?: boolean
    relayCleanupFailed?: boolean
  }>(XT_WEB_ADMIN_SHARING_REVOKE_MOBILE_DEVICE_RPC, { deviceId }, 10_000).catch(() => ({
    revoked: false
  }))

export function createWebMobileApi(): Partial<PreloadApi> {
  return {
    mobile: {
      listNetworkInterfaces: async () =>
        callRuntimeResult<{ interfaces: XtWebAdminNetworkInterface[] }>(
          XT_WEB_ADMIN_SHARING_LIST_INTERFACES_RPC,
          undefined,
          10_000
        ).catch(() => ({ interfaces: [] })),
      getPairingQR,
      getWindowsFirewallStatus: () => Promise.resolve({ supported: false }),
      repairWindowsFirewall: () => Promise.resolve({ ok: false, reason: 'unsupported' }),
      openWindowsNetworkSettings: () => Promise.resolve(false),
      getRuntimePairingUrl: async (args) =>
        callRuntimeResult<XtWebAdminGetRuntimePairingUrlResult>(
          XT_WEB_ADMIN_SHARING_GET_PAIRING_URL_RPC,
          args,
          15_000
        ).catch(() => ({ available: false as const })),
      listDevices,
      revokeDevice,
      listRuntimeAccessGrants: async () =>
        callRuntimeResult<{ grants: RuntimeAccessGrant[] }>(
          XT_WEB_ADMIN_SHARING_LIST_GRANTS_RPC,
          undefined,
          10_000
        ).catch(() => ({ grants: [] })),
      revokeRuntimeAccess: async ({ deviceId }) =>
        callRuntimeResult<{ revoked: boolean; alreadyRevoked?: boolean }>(
          XT_WEB_ADMIN_SHARING_REVOKE_GRANT_RPC,
          { deviceId },
          10_000
        ).catch(() => ({ revoked: false })),
      reissueRuntimeAccessLink: async (args) =>
        callRuntimeResult<XtWebAdminGetRuntimePairingUrlResult>(
          XT_WEB_ADMIN_SHARING_REISSUE_GRANT_RPC,
          args,
          15_000
        ).catch(() => ({ available: false as const })),
      getRelayStatus: () => Promise.resolve({ status: 'offline' as const }),
      onRelayStatusChanged: () => noopUnsubscribe,
      onDevicesChanged: () => noopUnsubscribe,
      consumePendingUnpairedDeviceAuthFailure: () => Promise.resolve(false),
      onUnpairedDeviceAuthFailure: () => noopUnsubscribe,
      consumePendingPairingNotifications: () => Promise.resolve([]),
      onPairingNotification: () => noopUnsubscribe
    }
  }
}
