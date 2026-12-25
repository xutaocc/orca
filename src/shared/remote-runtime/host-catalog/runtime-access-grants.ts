import type { RuntimePairingReach } from '../pairing/runtime-pairing-reach'

export type RuntimeAccessGrant = {
  deviceId: string
  name: string
  createdAt: number
  lastSeenAt: number | null
  /** Null/absent means the grant never expires (already paired or permanent offer). */
  expiresAt?: number | null
  reach?: RuntimePairingReach
  /** The link's last sign-in used the older E2EE framing; absent from older hosts. */
  usesLegacyEncryption?: boolean
  // Signed in with the link but never swapped it for its own credential (an older Orca).
  olderPairingMethod?: true
}
