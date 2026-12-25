import { z } from 'zod'
import type { KnownRuntimeEnvironment } from '../remote-runtime/host-catalog/runtime-environments'
import type { RuntimeAccessGrant } from '../remote-runtime/host-catalog/runtime-access-grants'
import type { RuntimePairingReach } from '../remote-runtime/pairing/runtime-pairing-reach'
import type { MobilePairingConnectionMode } from '../remote-runtime/pairing/mobile-pairing-connection-mode'

export const XT_WEB_ADMIN_ENVIRONMENTS_LIST_RPC = 'xtWebAdmin.environments.list'
export const XT_WEB_ADMIN_ENVIRONMENTS_UPSERT_RPC = 'xtWebAdmin.environments.upsertFromPairingCode'
export const XT_WEB_ADMIN_ENVIRONMENTS_REPAIR_RPC = 'xtWebAdmin.environments.repairFromPairingCode'
export const XT_WEB_ADMIN_ENVIRONMENTS_REMOVE_RPC = 'xtWebAdmin.environments.remove'

export const XT_WEB_ADMIN_SHARING_LIST_INTERFACES_RPC = 'xtWebAdmin.sharing.listNetworkInterfaces'
export const XT_WEB_ADMIN_SHARING_GET_PAIRING_URL_RPC = 'xtWebAdmin.sharing.getRuntimePairingUrl'
export const XT_WEB_ADMIN_SHARING_LIST_GRANTS_RPC = 'xtWebAdmin.sharing.listRuntimeAccessGrants'
export const XT_WEB_ADMIN_SHARING_REVOKE_GRANT_RPC = 'xtWebAdmin.sharing.revokeRuntimeAccess'
export const XT_WEB_ADMIN_SHARING_REISSUE_GRANT_RPC = 'xtWebAdmin.sharing.reissueRuntimeAccessLink'
export const XT_WEB_ADMIN_SHARING_GET_MOBILE_OFFER_RPC = 'xtWebAdmin.sharing.getMobilePairingOffer'
export const XT_WEB_ADMIN_SHARING_LIST_MOBILE_DEVICES_RPC = 'xtWebAdmin.sharing.listMobileDevices'
export const XT_WEB_ADMIN_SHARING_REVOKE_MOBILE_DEVICE_RPC = 'xtWebAdmin.sharing.revokeMobileDevice'

export const XtWebAdminUpsertEnvironmentParamsSchema = z.object({
  name: z.string().min(1),
  pairingCode: z.string().min(1),
  connectionDependency: z.literal('ssh-tunnel').optional(),
  hostPlatform: z.string().min(1).optional(),
  runtimeId: z.string().min(1).optional()
})

export const XtWebAdminRepairEnvironmentParamsSchema = z.object({
  selector: z.string().min(1),
  pairingCode: z.string().min(1),
  connectionDependency: z.literal('ssh-tunnel').optional(),
  hostPlatform: z.string().min(1).optional(),
  runtimeId: z.string().min(1).optional()
})

export const XtWebAdminRemoveEnvironmentParamsSchema = z.object({
  selector: z.string().min(1)
})

export const XtWebAdminGetRuntimePairingUrlParamsSchema = z
  .object({
    address: z.string().optional(),
    rotate: z.boolean().optional(),
    reach: z.enum(['this-computer', 'network', 'relay']).optional()
  })
  .optional()

export const XtWebAdminRevokeRuntimeAccessParamsSchema = z.object({
  deviceId: z.string().min(1)
})

export const XtWebAdminReissueRuntimeAccessLinkParamsSchema = z.object({
  deviceId: z.string().min(1),
  address: z.string().optional()
})

export const XtWebAdminGetMobilePairingOfferParamsSchema = z
  .object({
    address: z.string().optional(),
    connectionMode: z.enum(['automatic', 'local-only']).optional(),
    localPath: z.boolean().optional(),
    rotate: z.boolean().optional()
  })
  .optional()

export const XtWebAdminRevokeMobileDeviceParamsSchema = z.object({
  deviceId: z.string().min(1)
})

export type XtWebAdminMobileDevice = {
  deviceId: string
  name: string
  pairedAt: number
  lastSeenAt: number
  usesLegacyEncryption: boolean
  signedIn?: true
  olderPairingMethod?: true
  keyFingerprint?: string
}

export type XtWebAdminGetMobilePairingOfferResult =
  | {
      available: true
      pairingUrl: string
      endpoint: string | null
      deviceId: string
      connectionMode: MobilePairingConnectionMode
      expiresAt: number | null
    }
  | {
      available: false
      reason?: string
      guidance?: string
    }

export type XtWebAdminNetworkInterface = {
  name: string
  address: string
  tailscale?: boolean
}

export type XtWebAdminGetRuntimePairingUrlResult =
  | {
      available: true
      pairingUrl: string
      webClientUrl?: string
      endpoint: string
      deviceId: string
      expiresAt: number | null
    }
  | {
      available: false
      reason?: string
      guidance?: string
    }

export type XtWebAdminSharingRpcContext = {
  listNetworkInterfaces(): Promise<{ interfaces: XtWebAdminNetworkInterface[] }>
  getRuntimePairingUrl(args?: {
    address?: string
    rotate?: boolean
    reach?: RuntimePairingReach
  }): Promise<XtWebAdminGetRuntimePairingUrlResult>
  listRuntimeAccessGrants(): { grants: RuntimeAccessGrant[] }
  revokeRuntimeAccess(deviceId: string): { revoked: boolean; alreadyRevoked?: boolean }
  reissueRuntimeAccessLink(args: {
    deviceId: string
    address?: string
  }): Promise<XtWebAdminGetRuntimePairingUrlResult>
  getMobilePairingOffer(args?: {
    address?: string
    connectionMode?: MobilePairingConnectionMode
    localPath?: boolean
    rotate?: boolean
  }): Promise<XtWebAdminGetMobilePairingOfferResult>
  listMobileDevices(): { devices: XtWebAdminMobileDevice[] }
  revokeMobileDevice(deviceId: string): Promise<{
    revoked: boolean
    alreadyRevoked?: boolean
    relayCleanupFailed?: boolean
  }>
}

export type XtWebAdminListEnvironmentsResult = {
  environments: KnownRuntimeEnvironment[]
}

export type XtWebAdminUpsertEnvironmentResult = {
  environment: KnownRuntimeEnvironment
  updatedExisting: boolean
}

export type XtWebAdminRepairEnvironmentResult = {
  environment: KnownRuntimeEnvironment
}

export type XtWebAdminRemoveEnvironmentResult = {
  removed: KnownRuntimeEnvironment
}
