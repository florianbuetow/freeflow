import type { OidcConfiguration } from './oidc.js'
import type { BillingHandler } from '../billing/contracts.js'

export interface PortalPluginOptions {
  dataDirectory?: string
  supportOperatorUserId?: number
  billing?: BillingHandler
  now?: () => number
  publicUrl?: string
  mailFrom?: string
  smtpUrl?: string
  mailSpoolDirectory?: string
  oidc?: OidcConfiguration
  github?: {
    clientId: string
    clientSecret: string
    authorizeUrl?: string
    tokenUrl?: string
    apiUrl?: string
  }
}
