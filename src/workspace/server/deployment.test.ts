import { describe, expect, it } from 'vitest'
import {
  configuredDirectory,
  configuredUrl,
  deploymentDefaults,
  githubOAuthSettings,
  optionalPublicUrl,
} from './deployment'

describe('deployment settings', () => {
  it('uses checked-in paths and validates explicit directory overrides', () => {
    expect(
      configuredDirectory(
        undefined,
        deploymentDefaults.workspaceDataDirectory,
        '/srv/freeflow',
        'FREEFLOW_DATA_DIR',
      ),
    ).toBe('/srv/freeflow/data')
    expect(
      configuredDirectory(':memory:', 'ignored', '/srv/freeflow', 'database'),
    ).toBe(':memory:')
    expect(() => configuredDirectory(' ', 'ignored', '/', 'database')).toThrow(
      'invalid',
    )
  })

  it('requires complete GitHub credentials and validates endpoint overrides', () => {
    expect(githubOAuthSettings({})).toBeUndefined()
    expect(() =>
      githubOAuthSettings({ FREEFLOW_GITHUB_CLIENT_ID: 'client' }),
    ).toThrow('configured together')
    expect(
      githubOAuthSettings({
        FREEFLOW_GITHUB_CLIENT_ID: 'client',
        FREEFLOW_GITHUB_CLIENT_SECRET: 'secret',
      }),
    ).toMatchObject({
      authorizeUrl: deploymentDefaults.githubAuthorizeUrl,
      tokenUrl: deploymentDefaults.githubTokenUrl,
      apiUrl: deploymentDefaults.githubApiUrl,
    })
    expect(() =>
      configuredUrl('file:///tmp/token', 'https://x', 'URL'),
    ).toThrow('HTTP or HTTPS')
    expect(optionalPublicUrl(undefined)).toBeUndefined()
    expect(optionalPublicUrl('https://flow.example/')).toBe(
      'https://flow.example',
    )
  })
})
