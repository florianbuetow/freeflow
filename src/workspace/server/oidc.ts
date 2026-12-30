import { createPublicKey, verify } from 'node:crypto'

export interface OidcConfiguration {
  issuer: string
  authorizationUrl: string
  tokenUrl: string
  clientId: string
  clientSecret: string
  publicKey: string
}

export function configuredOidc(
  env: NodeJS.ProcessEnv,
): OidcConfiguration | undefined {
  const values = {
    issuer: env.FREEFLOW_OIDC_ISSUER,
    authorizationUrl: env.FREEFLOW_OIDC_AUTHORIZATION_URL,
    tokenUrl: env.FREEFLOW_OIDC_TOKEN_URL,
    clientId: env.FREEFLOW_OIDC_CLIENT_ID,
    clientSecret: env.FREEFLOW_OIDC_CLIENT_SECRET,
    publicKey: env.FREEFLOW_OIDC_PUBLIC_KEY,
  }
  if (Object.values(values).every((value) => value === undefined)) return
  const {
    issuer,
    authorizationUrl,
    tokenUrl,
    clientId,
    clientSecret,
    publicKey,
  } = values
  if (
    !issuer ||
    !authorizationUrl ||
    !tokenUrl ||
    !clientId ||
    !clientSecret ||
    !publicKey
  )
    throw new Error('All six FREEFLOW_OIDC settings are required')
  for (const address of [issuer, authorizationUrl, tokenUrl]) {
    const url = new URL(address)
    if (url.protocol !== 'https:' || url.username || url.password || url.hash)
      throw new Error('Freeflow OpenID Connect addresses must use HTTPS')
  }
  if (createPublicKey(publicKey).asymmetricKeyType !== 'rsa')
    throw new Error('Freeflow OpenID Connect requires an RSA public key')
  return {
    issuer,
    authorizationUrl,
    tokenUrl,
    clientId,
    clientSecret,
    publicKey,
  }
}

function jsonObject(encoded: string): Record<string, unknown> {
  const value: unknown = JSON.parse(
    Buffer.from(encoded, 'base64url').toString('utf8'),
  )
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid OpenID Connect token')
  return value as Record<string, unknown>
}

export function oidcIdentity(
  token: string,
  config: OidcConfiguration,
  nonce: string,
  now: number,
) {
  const parts = token.split('.')
  if (parts.length !== 3 || parts.some((part) => !/^[\w-]+$/.test(part)))
    throw new Error('Invalid OpenID Connect token')
  const [headerPart, claimsPart, signature] = parts
  const header = jsonObject(headerPart)
  if (
    header.alg !== 'RS256' ||
    header.crit !== undefined ||
    !verify(
      'RSA-SHA256',
      Buffer.from(headerPart + '.' + claimsPart),
      config.publicKey,
      Buffer.from(signature, 'base64url'),
    )
  )
    throw new Error('Invalid OpenID Connect signature')
  const claims = jsonObject(claimsPart)
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  const seconds = Math.floor(now / 1000)
  if (
    claims.iss !== config.issuer ||
    audience.length !== 1 ||
    audience[0] !== config.clientId ||
    (claims.azp !== undefined && claims.azp !== config.clientId) ||
    claims.nonce !== nonce ||
    typeof claims.exp !== 'number' ||
    claims.exp <= seconds ||
    typeof claims.iat !== 'number' ||
    claims.iat > seconds + 60 ||
    (claims.nbf !== undefined &&
      (typeof claims.nbf !== 'number' || claims.nbf > seconds)) ||
    typeof claims.sub !== 'string' ||
    !claims.sub ||
    claims.sub.length > 255 ||
    claims.email_verified !== true ||
    typeof claims.email !== 'string'
  )
    throw new Error('OpenID Connect token claims are invalid')
  return {
    subject: claims.sub,
    email: claims.email,
    name: typeof claims.name === 'string' ? claims.name : claims.email,
  }
}
