import { resolve } from 'node:path'

export const deploymentDefaults = {
  workspaceDataDirectory: 'data',
  githubAuthorizeUrl: 'https://github.com/login/oauth/authorize',
  githubTokenUrl: 'https://github.com/login/oauth/access_token',
  githubApiUrl: 'https://api.github.com',
} as const

export function configuredDirectory(
  value: string | undefined,
  fallback: string,
  workingDirectory: string,
  name: string,
): string {
  const selected = value === undefined ? fallback : value.trim()
  if (!selected || selected.includes('\0'))
    throw new Error(`${name} is invalid`)
  if (selected === ':memory:') return selected
  return resolve(workingDirectory, selected)
}

export function configuredUrl(
  value: string | undefined,
  fallback: string,
  name: string,
): string {
  const selected = value === undefined ? fallback : value.trim()
  const url = new URL(selected)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`${name} must use HTTP or HTTPS`)
  }
  return url.href.replace(/\/$/, '')
}

export function optionalPublicUrl(
  value: string | undefined,
): string | undefined {
  if (value === undefined) return undefined
  return configuredUrl(value, value, 'FREEFLOW_PUBLIC_URL')
}

export function githubOAuthSettings(env: NodeJS.ProcessEnv) {
  const clientId = env.FREEFLOW_GITHUB_CLIENT_ID?.trim()
  const clientSecret = env.FREEFLOW_GITHUB_CLIENT_SECRET?.trim()
  if (!clientId && !clientSecret) return undefined
  if (!clientId || !clientSecret) {
    throw new Error(
      'FREEFLOW_GITHUB_CLIENT_ID and FREEFLOW_GITHUB_CLIENT_SECRET must be configured together',
    )
  }
  return {
    clientId,
    clientSecret,
    authorizeUrl: configuredUrl(
      env.FREEFLOW_GITHUB_AUTHORIZE_URL,
      deploymentDefaults.githubAuthorizeUrl,
      'FREEFLOW_GITHUB_AUTHORIZE_URL',
    ),
    tokenUrl: configuredUrl(
      env.FREEFLOW_GITHUB_TOKEN_URL,
      deploymentDefaults.githubTokenUrl,
      'FREEFLOW_GITHUB_TOKEN_URL',
    ),
    apiUrl: configuredUrl(
      env.FREEFLOW_GITHUB_API_URL,
      deploymentDefaults.githubApiUrl,
      'FREEFLOW_GITHUB_API_URL',
    ),
  }
}
