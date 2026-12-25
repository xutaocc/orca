import { getAppEnvironment } from '../../shared/app-lifecycle/app-environment'
import { defineMethod } from '../runtime/rpc/core'
import {
  addOrUpdateEnvironmentFromPairingCode,
  listEnvironments,
  parseRemotePairingCode,
  removeEnvironment,
  replaceEnvironmentPairing
} from '../../shared/remote-runtime/host-store/runtime-environment-store'
import {
  XT_WEB_ADMIN_ENVIRONMENTS_LIST_RPC,
  XT_WEB_ADMIN_ENVIRONMENTS_REMOVE_RPC,
  XT_WEB_ADMIN_ENVIRONMENTS_REPAIR_RPC,
  XT_WEB_ADMIN_ENVIRONMENTS_UPSERT_RPC,
  XT_WEB_ADMIN_SHARING_GET_MOBILE_OFFER_RPC,
  XT_WEB_ADMIN_SHARING_GET_PAIRING_URL_RPC,
  XT_WEB_ADMIN_SHARING_LIST_GRANTS_RPC,
  XT_WEB_ADMIN_SHARING_LIST_INTERFACES_RPC,
  XT_WEB_ADMIN_SHARING_LIST_MOBILE_DEVICES_RPC,
  XT_WEB_ADMIN_SHARING_REISSUE_GRANT_RPC,
  XT_WEB_ADMIN_SHARING_REVOKE_GRANT_RPC,
  XT_WEB_ADMIN_SHARING_REVOKE_MOBILE_DEVICE_RPC,
  XtWebAdminGetMobilePairingOfferParamsSchema,
  XtWebAdminGetRuntimePairingUrlParamsSchema,
  XtWebAdminReissueRuntimeAccessLinkParamsSchema,
  XtWebAdminRemoveEnvironmentParamsSchema,
  XtWebAdminRepairEnvironmentParamsSchema,
  XtWebAdminRevokeMobileDeviceParamsSchema,
  XtWebAdminRevokeRuntimeAccessParamsSchema,
  XtWebAdminUpsertEnvironmentParamsSchema
} from '../../shared/xt-web-admin/xt-web-admin-types'

const userDataPath = (): string => getAppEnvironment().getPath('userData')

export const XT_WEB_ADMIN_METHODS = [
  defineMethod({
    name: XT_WEB_ADMIN_ENVIRONMENTS_LIST_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async () => ({
      environments: await listEnvironments(userDataPath())
    })
  }),
  defineMethod({
    name: XT_WEB_ADMIN_ENVIRONMENTS_UPSERT_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: XtWebAdminUpsertEnvironmentParamsSchema,
    handler: async (params) => {
      const outcome = await addOrUpdateEnvironmentFromPairingCode(userDataPath(), {
        name: params.name,
        pairingCode: params.pairingCode,
        ...(params.connectionDependency
          ? { connectionDependency: params.connectionDependency }
          : {}),
        ...(params.hostPlatform ? { hostPlatform: params.hostPlatform as NodeJS.Platform } : {}),
        ...(params.runtimeId ? { runtimeId: params.runtimeId } : {})
      })
      return {
        environment: outcome.environment,
        updatedExisting: outcome.updatedExisting
      }
    }
  }),
  defineMethod({
    name: XT_WEB_ADMIN_ENVIRONMENTS_REPAIR_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: XtWebAdminRepairEnvironmentParamsSchema,
    handler: async (params) => {
      const dir = userDataPath()
      const offer = await parseRemotePairingCode(dir, params.pairingCode)
      const environment = await replaceEnvironmentPairing(dir, params.selector, offer, {
        now: Date.now(),
        ...(params.connectionDependency
          ? { connectionDependency: params.connectionDependency }
          : {}),
        ...(params.hostPlatform ? { hostPlatform: params.hostPlatform as NodeJS.Platform } : {}),
        ...(params.runtimeId ? { runtimeId: params.runtimeId } : {})
      })
      return { environment }
    }
  }),
  defineMethod({
    name: XT_WEB_ADMIN_ENVIRONMENTS_REMOVE_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: XtWebAdminRemoveEnvironmentParamsSchema,
    handler: async (params) => ({
      removed: await removeEnvironment(userDataPath(), params.selector)
    })
  }),
  defineMethod({
    name: XT_WEB_ADMIN_SHARING_LIST_INTERFACES_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: async (_params, ctx) => {
      if (!ctx.webAdminSharing) {
        return { interfaces: [] }
      }
      return await ctx.webAdminSharing.listNetworkInterfaces()
    }
  }),
  defineMethod({
    name: XT_WEB_ADMIN_SHARING_GET_PAIRING_URL_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: XtWebAdminGetRuntimePairingUrlParamsSchema,
    handler: async (params, ctx) => {
      if (!ctx.webAdminSharing) {
        return { available: false as const }
      }
      return await ctx.webAdminSharing.getRuntimePairingUrl(params)
    }
  }),
  defineMethod({
    name: XT_WEB_ADMIN_SHARING_LIST_GRANTS_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: (_params, ctx) => {
      if (!ctx.webAdminSharing) {
        return { grants: [] }
      }
      return ctx.webAdminSharing.listRuntimeAccessGrants()
    }
  }),
  defineMethod({
    name: XT_WEB_ADMIN_SHARING_REVOKE_GRANT_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: XtWebAdminRevokeRuntimeAccessParamsSchema,
    handler: (params, ctx) => {
      if (!ctx.webAdminSharing) {
        return { revoked: false }
      }
      return ctx.webAdminSharing.revokeRuntimeAccess(params.deviceId)
    }
  }),
  defineMethod({
    name: XT_WEB_ADMIN_SHARING_REISSUE_GRANT_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: XtWebAdminReissueRuntimeAccessLinkParamsSchema,
    handler: async (params, ctx) => {
      if (!ctx.webAdminSharing) {
        return { available: false as const }
      }
      return await ctx.webAdminSharing.reissueRuntimeAccessLink(params)
    }
  }),
  defineMethod({
    name: XT_WEB_ADMIN_SHARING_GET_MOBILE_OFFER_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: XtWebAdminGetMobilePairingOfferParamsSchema,
    handler: async (params, ctx) => {
      if (!ctx.webAdminSharing) {
        return { available: false as const }
      }
      return await ctx.webAdminSharing.getMobilePairingOffer(params)
    }
  }),
  defineMethod({
    name: XT_WEB_ADMIN_SHARING_LIST_MOBILE_DEVICES_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    handler: (_params, ctx) => {
      if (!ctx.webAdminSharing) {
        return { devices: [] }
      }
      return ctx.webAdminSharing.listMobileDevices()
    }
  }),
  defineMethod({
    name: XT_WEB_ADMIN_SHARING_REVOKE_MOBILE_DEVICE_RPC,
    permission: 'workspace',
    share: 'not-shared',
    params: XtWebAdminRevokeMobileDeviceParamsSchema,
    handler: async (params, ctx) => {
      if (!ctx.webAdminSharing) {
        return { revoked: false }
      }
      return await ctx.webAdminSharing.revokeMobileDevice(params.deviceId)
    }
  })
]
