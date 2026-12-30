import { generateKeyPairSync, sign } from 'node:crypto'
import { expect, it } from 'vitest'
import { configuredOidc, oidcIdentity } from './oidc'

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
})
const issuer = 'https://identity.example.test'
const env = {
  FREEFLOW_OIDC_ISSUER: issuer,
  FREEFLOW_OIDC_AUTHORIZATION_URL: issuer + '/authorize',
  FREEFLOW_OIDC_TOKEN_URL: issuer + '/token',
  FREEFLOW_OIDC_CLIENT_ID: 'test-portal',
  FREEFLOW_OIDC_CLIENT_SECRET: 'test-secret',
  FREEFLOW_OIDC_PUBLIC_KEY: publicKey
    .export({ type: 'spki', format: 'pem' })
    .toString(),
}
const settings = {
  issuer,
  authorizationUrl: env.FREEFLOW_OIDC_AUTHORIZATION_URL,
  tokenUrl: env.FREEFLOW_OIDC_TOKEN_URL,
  clientId: env.FREEFLOW_OIDC_CLIENT_ID,
  clientSecret: env.FREEFLOW_OIDC_CLIENT_SECRET,
  publicKey: env.FREEFLOW_OIDC_PUBLIC_KEY,
}
const claims = {
  iss: issuer,
  aud: settings.clientId,
  sub: 'person-9',
  exp: 151,
  iat: 100,
  nonce: 'browser-nonce',
  email: 'person@example.test',
  email_verified: true,
}
function providerToken(payload: unknown, header: unknown = { alg: 'RS256' }) {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  const signed = encode(header) + '.' + encode(payload)
  return (
    signed +
    '.' +
    sign('RSA-SHA256', Buffer.from(signed), privateKey).toString('base64url')
  )
}

it('keeps OIDC absent by default and loads only complete HTTPS provider registrations', () => {
  expect(configuredOidc({})).toBeUndefined()
  expect(configuredOidc(env)).toEqual(settings)
  for (const key of Object.keys(env)) {
    expect(() => configuredOidc({ ...env, [key]: undefined })).toThrow(
      'All six',
    )
  }
  for (const url of [
    'http://identity.example.test',
    'https://an-account@identity.example.test',
    'https://:password@identity.example.test',
    issuer + '#fragment',
  ]) {
    expect(() =>
      configuredOidc({ ...env, FREEFLOW_OIDC_TOKEN_URL: url }),
    ).toThrow('HTTPS')
  }
  const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' }).publicKey
  expect(() =>
    configuredOidc({
      ...env,
      FREEFLOW_OIDC_PUBLIC_KEY: ec
        .export({ type: 'spki', format: 'pem' })
        .toString(),
    }),
  ).toThrow('RSA public key')
})

it('loads names and validates identity claims from the configured provider', () => {
  const identity = (token: string) =>
    oidcIdentity(token, settings, claims.nonce, 100_000)
  expect(identity(providerToken(claims))).toEqual({
    subject: claims.sub,
    email: claims.email,
    name: claims.email,
  })
  expect(
    identity(
      providerToken({
        ...claims,
        aud: [settings.clientId],
        azp: settings.clientId,
        nbf: 100,
        name: 'Person',
      }),
    ).name,
  ).toBe('Person')
  for (const overrides of [
    { iss: 'https://other.example.test' },
    { aud: [] },
    { aud: 'other' },
    { azp: 'other' },
    { nonce: 'another-session' },
    { exp: '151' },
    { exp: 99 },
    { iat: null },
    { iat: 161 },
    { nbf: 'now' },
    { nbf: 101 },
    { sub: 8 },
    { sub: '' },
    { sub: 'a'.repeat(256) },
    { email_verified: false },
    { email: null },
  ]) {
    expect(() => identity(providerToken({ ...claims, ...overrides }))).toThrow(
      'token claims are invalid',
    )
  }
  const otherKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey
  expect(() =>
    oidcIdentity(
      providerToken(claims),
      {
        ...settings,
        publicKey: otherKey.export({ type: 'spki', format: 'pem' }).toString(),
      },
      claims.nonce,
      100_000,
    ),
  ).toThrow('signature')
})

it('rejects malformed or unsupported token metadata from the provider', () => {
  const identity = (token: string) =>
    oidcIdentity(token, settings, claims.nonce, 100_000)
  for (const value of [
    'invalid',
    'bad.*.value',
    providerToken([]),
    providerToken(null),
    providerToken('claims'),
  ]) {
    expect(() => identity(value)).toThrow('Invalid OpenID Connect token')
  }
  expect(() => identity(providerToken(claims, { alg: 'RS512' }))).toThrow(
    'signature',
  )
  expect(() =>
    identity(providerToken(claims, { alg: 'RS256', crit: ['unsupported'] })),
  ).toThrow('signature')
})
