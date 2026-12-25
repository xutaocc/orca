import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import { translateHostDisplayLabel } from '../../../../runtime/hosts/display/execution-host-label'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import type { RuntimeEnvironmentStatus } from '../../../../../../shared/remote-runtime/host-status/runtime-host-status'

export function isWebPrimaryRuntimeHostId(hostId: ExecutionHostId): boolean {
  return isWebClientLocation() && hostId.startsWith('runtime:web-')
}

export function resolveWebPrimaryHostFields(
  hostId: ExecutionHostId,
  runtimeStatusByEnvironmentId: ReadonlyMap<string, RuntimeEnvironmentStatus> | undefined,
  t?: Translate
): { label: string; detail: string } | null {
  if (!isWebPrimaryRuntimeHostId(hostId)) {
    return null
  }
  const envId = hostId.slice('runtime:'.length)
  const status = runtimeStatusByEnvironmentId?.get(envId)?.status
  const machineName = status?.machineName?.trim()
  const platformFallback =
    status?.platform === 'win32'
      ? 'Local Windows'
      : status?.platform === 'linux'
        ? 'Local Linux'
        : 'Local Mac'
  const label = machineName || translateHostDisplayLabel(platformFallback, t)
  const detail = (t ?? translate)(
    'auto.components.settings.serverList.thisComputer',
    'This computer'
  )
  return { label, detail }
}
