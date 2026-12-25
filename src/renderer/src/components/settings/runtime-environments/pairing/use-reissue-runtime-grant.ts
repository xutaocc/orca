import { useState, type MutableRefObject } from 'react'
import { toast } from 'sonner'
import type { RuntimeAccessGrant } from '../../../../../../shared/remote-runtime/host-catalog/runtime-access-grants'
import { readIpcErrorDetail } from '@/runtime/errors/ipc-error'

export type RuntimeGrantCopyKind = 'pairing' | 'web'

export function useReissueRuntimeGrant(args: {
  selectedAddress: string
  mountedRef: MutableRefObject<boolean>
  loadRuntimeAccessGrants: () => Promise<void>
}): {
  copyingGrantKey: string | null
  reissueAndCopyGrant: (grant: RuntimeAccessGrant, kind: RuntimeGrantCopyKind) => Promise<void>
} {
  const { selectedAddress, mountedRef, loadRuntimeAccessGrants } = args
  const [copyingGrantKey, setCopyingGrantKey] = useState<string | null>(null)

  const reissueAndCopyGrant = async (
    grant: RuntimeAccessGrant,
    kind: RuntimeGrantCopyKind
  ): Promise<void> => {
    const reissue = window.api.mobile.reissueRuntimeAccessLink
    if (!reissue) {
      toast.error('当前服务端暂不支持二次复制链接')
      return
    }
    const key = `${grant.deviceId}:${kind}`
    setCopyingGrantKey(key)
    try {
      const result = await reissue({
        deviceId: grant.deviceId,
        ...(selectedAddress.trim() ? { address: selectedAddress.trim() } : {})
      })
      if (!result.available) {
        toast.error(result.guidance ?? '无法生成可用的分享链接，请重试')
        return
      }
      const value = kind === 'web' ? result.webClientUrl : result.pairingUrl
      if (!value) {
        toast.error('当前服务端未开启 Web 客户端入口，请改用「复制链接」')
        return
      }
      await navigator.clipboard.writeText(value)
      toast.success(
        kind === 'web' ? '已复制新的 Web 登录链接' : '已复制新的访问链接（orca://pair）'
      )
      await loadRuntimeAccessGrants()
    } catch (error) {
      toast.error(readIpcErrorDetail(error) ?? '复制分享链接失败')
    } finally {
      if (mountedRef.current) {
        setCopyingGrantKey((current) => (current === key ? null : current))
      }
    }
  }

  return { copyingGrantKey, reissueAndCopyGrant }
}
