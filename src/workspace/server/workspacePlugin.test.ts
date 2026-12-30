import { generateKeyPairSync, sign } from 'node:crypto'
import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import {
  mkdtempSync,
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PortalDatabase } from './database'
import { createWorkspaceMiddleware } from './workspacePlugin'
import type { BillingHandler } from '../billing/contracts'

const origin = 'http://portal.test'
const temporaryDirectories: string[] = []
type RecordValue = Record<string, any>

afterEach(() => {
  vi.unstubAllEnvs()
  for (const directory of temporaryDirectories.splice(0)) {
    expect(directory.startsWith(tmpdir())).toBe(true)
    rmSync(directory, { recursive: true, force: true })
  }
})

describe('Workspace portal API', () => {
  it('reserves one seat per pending email and releases it on expiry', async () => {
    let now = 1_000
    const database = new PortalDatabase({
      dataDirectory: ':memory:',
      now: () => now,
    })
    const middleware = createWorkspaceMiddleware(database, {
      billing: billingHandler(),
    })
    const owner = await signup(middleware, 'owner@example.test', 'Owner')
    const teamId = Number(owner.body.organizations[0].id)
    await request(
      middleware,
      'POST',
      `/api/workspace/billing/change?teamId=${teamId}`,
      {},
      owner.cookie,
    )
    const endpoint = `/api/workspace/organizations/${teamId}/invitations`

    const invite = await request(
      middleware,
      'POST',
      endpoint,
      { email: 'Member@example.test' },
      owner.cookie,
    )
    expect(invite.status).toBe(201)
    expect(
      await request(
        middleware,
        'POST',
        endpoint,
        { email: 'member@example.test' },
        owner.cookie,
      ),
    ).toMatchObject({
      status: 409,
      body: { error: 'This email already has a pending invitation' },
    })
    expect(
      await request(
        middleware,
        'POST',
        endpoint,
        { email: owner.body.user.email },
        owner.cookie,
      ),
    ).toMatchObject({
      status: 409,
      body: { error: 'This email already belongs to a team member' },
    })
    expect(
      await request(middleware, 'GET', endpoint, undefined, owner.cookie),
    ).toMatchObject({
      status: 200,
      body: { invitations: [{ email: 'member@example.test' }] },
    })
    now = Number(invite.body.expiresAt)
    const signedIn = await request(
      middleware,
      'POST',
      '/api/workspace/auth/login',
      {
        email: owner.body.user.email,
        password: password('Owner'),
      },
    )
    expect(signedIn.status).toBe(200)
    expect(signedIn.cookie).toMatch(/^freeflow_workspace_session=/)
    expect(
      await request(middleware, 'GET', endpoint, undefined, signedIn.cookie),
    ).toMatchObject({
      status: 200,
      body: { invitations: [] },
    })
    const replacement = await request(
      middleware,
      'POST',
      endpoint,
      { email: 'member@example.test' },
      signedIn.cookie,
    )
    expect(replacement.status).toBe(201)
    expect(replacement.body.acceptToken).not.toBe(invite.body.acceptToken)
  })

  it('enforces account, invitation, tenant, support, and billing lifecycles', async () => {
    const spool = mkdtempSync(join(tmpdir(), 'freeflow-notifications-'))
    temporaryDirectories.push(spool)
    const database = new PortalDatabase({
      dataDirectory: ':memory:',
      now: () => 1_000,
    })
    const billing = billingHandler()
    const middleware = createWorkspaceMiddleware(database, {
      supportOperatorUserId: 3,
      billing,
      mailFrom: 'support@portal.test',
      mailSpoolDirectory: spool,
      now: () => 1_000,
    })

    const alice = await signup(middleware, 'alice@example.com', 'Alice')
    expect(alice.body.user).toMatchObject({ id: 1, email: 'alice@example.com' })
    expect(alice.body.user.operator).toBe(false)
    expect(alice.body.organizations[0]).toMatchObject({
      ownerId: 1,
      seatLimit: 1,
      role: 'owner',
      plan: 'solo',
      status: 'active',
    })
    const teamId = Number(alice.body.organizations[0].id)
    const bob = await signup(middleware, 'bob@example.com', 'Bob')
    const operator = await signup(
      middleware,
      'operator@example.com',
      'Operator',
    )
    const outsider = await signup(
      middleware,
      'outsider@example.com',
      'Outsider',
    )
    expect(operator.body.user.id).toBe(3)
    expect(operator.body.user.operator).toBe(true)

    const blockedInvite = await request(
      middleware,
      'POST',
      `/api/workspace/organizations/${teamId}/invitations`,
      { email: 'bob@example.com' },
      alice.cookie,
    )
    expect(blockedInvite).toMatchObject({
      status: 409,
      body: { error: 'Team seat limit reached' },
    })

    const upgraded = await request(
      middleware,
      'POST',
      `/api/workspace/billing/change?teamId=${teamId}`,
      {},
      alice.cookie,
    )
    expect(upgraded.body).toMatchObject({ applied: true, seatLimit: 2 })

    const invitation = await request(
      middleware,
      'POST',
      `/api/workspace/organizations/${teamId}/invitations`,
      { email: 'bob@example.com' },
      alice.cookie,
    )
    expect(invitation.status).toBe(201)
    expect(invitation.body.acceptToken).toEqual(expect.any(String))
    expect(
      mailTexts(spool).some((value) =>
        value.includes('/workspace/invite?token='),
      ),
    ).toBe(true)
    const wrongAccount = await request(
      middleware,
      'POST',
      `/api/workspace/invitations/${invitation.body.acceptToken}/accept`,
      {},
      outsider.cookie,
    )
    expect(wrongAccount.status).toBe(403)
    const accepted = await request(
      middleware,
      'POST',
      `/api/workspace/invitations/${invitation.body.acceptToken}/accept`,
      {},
      bob.cookie,
    )
    expect(accepted.body.members).toHaveLength(2)

    const forbiddenInvites = await request(
      middleware,
      'GET',
      `/api/workspace/organizations/${teamId}/invitations`,
      undefined,
      bob.cookie,
    )
    expect(forbiddenInvites.status).toBe(403)

    const support = await request(
      middleware,
      'POST',
      `/api/workspace/organizations/${teamId}/support`,
      {
        subject: 'Prioritize issue',
        body: 'Please help triage this regression.',
        kind: 'priority_issue',
        githubIssueUrl: 'https://github.com/acme/flow/issues/42',
      },
      bob.cookie,
    )
    expect(support.body).toMatchObject({
      team_id: teamId,
      kind: 'priority_issue',
    })
    expect(
      (
        await request(
          middleware,
          'POST',
          `/api/workspace/organizations/${teamId}/support`,
          {
            subject: 'Invalid channel',
            body: 'Priority requests do not start calls.',
            kind: 'priority_issue',
            githubIssueUrl: 'https://github.com/acme/flow/issues/43',
            channel: 'video',
          },
          bob.cookie,
        )
      ).body,
    ).toEqual({
      error: 'Voice and video channels require a technical support request',
    })
    const ticketId = Number(support.body.id)
    expect(mailTexts(spool)).toContain(
      `Open ${origin}/workspace/support?ticket=${ticketId}`,
    )
    const tenantDenied = await request(
      middleware,
      'GET',
      `/api/workspace/support/${ticketId}`,
      undefined,
      outsider.cookie,
    )
    expect(tenantDenied.status).toBe(403)
    const reply = await request(
      middleware,
      'POST',
      `/api/workspace/support/${ticketId}/replies`,
      { body: 'We can reproduce it.' },
      bob.cookie,
    )
    expect(reply.status).toBe(201)
    const queue = await request(
      middleware,
      'GET',
      '/api/workspace/operator/support',
      undefined,
      operator.cookie,
    )
    expect(queue.body.tickets).toHaveLength(1)
    const summary = await request(
      middleware,
      'GET',
      `/api/workspace/benefits/organizations/${teamId}/summary`,
      undefined,
      alice.cookie,
    )
    expect(summary.body).toMatchObject({
      usedMinutes: 0,
      introCallStatus: 'available',
    })
    const ledger = await request(
      middleware,
      'POST',
      `/api/workspace/benefits/organizations/${teamId}/ledger`,
      {
        minutes: 15,
        note: 'Investigated graph issue',
        idempotencyKey: 'work-1',
      },
      operator.cookie,
    )
    expect(ledger).toMatchObject({
      status: 201,
      body: { summary: { usedMinutes: 15 } },
    })
    const introTicket = await request(
      middleware,
      'POST',
      `/api/workspace/organizations/${teamId}/support`,
      {
        subject: 'Introduction',
        body: 'Meet our implementation team.',
        kind: 'intro_call',
      },
      alice.cookie,
    )
    const intro = await request(
      middleware,
      'POST',
      `/api/workspace/benefits/organizations/${teamId}/intro`,
      { ticketId: introTicket.body.id },
      alice.cookie,
    )
    const introId = Number(intro.body.intro.id)
    await request(
      middleware,
      'PATCH',
      `/api/workspace/benefits/operator/intro/${introId}`,
      {
        status: 'scheduled',
        startsAt: 1_000 + 86_400_000,
        durationMinutes: 30,
        meetingUrl: 'https://meet.example.test/freeflow',
      },
      operator.cookie,
    )
    const calendar = await request(
      middleware,
      'GET',
      `/api/workspace/benefits/intro/${introId}/calendar`,
      undefined,
      bob.cookie,
    )
    expect(calendar.headers['content-type']).toContain('text/calendar')
    const tenantBenefit = await request(
      middleware,
      'GET',
      `/api/workspace/benefits/organizations/${teamId}/summary`,
      undefined,
      outsider.cookie,
    )
    expect(tenantBenefit.status).toBe(403)
    const priority = await request(
      middleware,
      'POST',
      `/api/workspace/benefits/operator/priority/${ticketId}`,
      { action: 'prioritize', idempotencyKey: 'priority-1' },
      operator.cookie,
    )
    expect(priority.body.fulfillment.status).toBe('manual')
    await request(
      middleware,
      'POST',
      `/api/workspace/support/${ticketId}/replies`,
      { body: 'Operator response' },
      operator.cookie,
    )
    const thread = await request(
      middleware,
      'GET',
      `/api/workspace/support/${ticketId}`,
      undefined,
      alice.cookie,
    )
    expect(thread.body.replies.at(-1)).toMatchObject({
      name: 'Operator',
      operator: true,
    })
    expect(
      mailTexts(spool).filter(
        (value) =>
          value === `Open ${origin}/workspace/support?ticket=${ticketId}`,
      ),
    ).toHaveLength(2)
    const nonOperator = await request(
      middleware,
      'GET',
      '/api/workspace/operator/support',
      undefined,
      alice.cookie,
    )
    expect(nonOperator.status).toBe(403)

    const occupied = await request(
      middleware,
      'DELETE',
      '/api/workspace/account',
      { password: password('Alice') },
      alice.cookie,
    )
    expect(occupied.body.error).toContain('members')
    await request(
      middleware,
      'DELETE',
      `/api/workspace/organizations/${teamId}/members/${bob.body.user.id}`,
      undefined,
      alice.cookie,
    )
    const subscribed = await request(
      middleware,
      'DELETE',
      '/api/workspace/account',
      { password: password('Alice') },
      alice.cookie,
    )
    expect(subscribed.body.error).toContain('subscription')

    const canceled = await request(
      middleware,
      'POST',
      `/api/workspace/billing/cancel?teamId=${teamId}`,
      {},
      alice.cookie,
    )
    expect(canceled.body).toMatchObject({ applied: true, seatLimit: 1 })
    const deleted = await request(
      middleware,
      'DELETE',
      '/api/workspace/account',
      { password: password('Alice') },
      alice.cookie,
    )
    expect(deleted).toMatchObject({ status: 200, body: { deleted: true } })
    database.close()
  })

  it('persists accounts, rotates sessions, applies idempotent billing, and checks origin', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'freeflow-portal-'))
    temporaryDirectories.push(directory)
    const first = new PortalDatabase({
      dataDirectory: directory,
      now: () => 10_000,
    })
    const billing = billingHandler()
    const firstMiddleware = createWorkspaceMiddleware(first, {
      billing,
      now: () => 10_000,
    })
    const account = await signup(
      firstMiddleware,
      'persist@example.com',
      'Persist',
    )
    first.close()
    expect(existsSync(join(directory, 'workspace.sqlite'))).toBe(true)

    const reopened = new PortalDatabase({
      dataDirectory: directory,
      now: () => 11_000,
    })
    const middleware = createWorkspaceMiddleware(reopened, {
      billing,
      now: () => 11_000,
    })
    const login = await request(
      middleware,
      'POST',
      '/api/workspace/auth/login',
      {
        email: 'persist@example.com',
        password: password('Persist'),
      },
    )
    expect(login.status).toBe(200)
    const changed = await request(
      middleware,
      'POST',
      '/api/workspace/account/password',
      {
        currentPassword: password('Persist'),
        newPassword: 'a newer secure password',
      },
      login.cookie,
    )
    expect(changed.body.changed).toBe(true)
    const staleSession = await request(
      middleware,
      'GET',
      '/api/workspace/account',
      undefined,
      account.cookie,
    )
    expect(staleSession.status).toBe(401)
    const foreignOrigin = await request(
      middleware,
      'PATCH',
      '/api/workspace/account',
      { name: 'Cross-site' },
      changed.cookie,
      'https://evil.example',
    )
    expect(foreignOrigin.status).toBe(403)
    const plans = await request(
      middleware,
      'GET',
      '/api/workspace/billing/plans',
    )
    expect(plans.body.plans).toHaveLength(3)
    const teamId = Number(login.body.organizations[0].id)
    const binding = await request(
      middleware,
      'POST',
      `/api/workspace/billing/bind?teamId=${teamId}`,
      {},
      changed.cookie,
    )
    expect(binding.body).toEqual({ customerId: 'customer-1' })
    const firstEvent = await request(
      middleware,
      'POST',
      `/api/workspace/billing/change?teamId=${teamId}&event=fixed-event&created=12000`,
      {},
      changed.cookie,
    )
    const duplicate = await request(
      middleware,
      'POST',
      `/api/workspace/billing/change?teamId=${teamId}&event=fixed-event&created=12000`,
      {},
      changed.cookie,
    )
    expect(firstEvent.body.applied).toBe(true)
    expect(duplicate.body.applied).toBe(false)
    const staleEvent = await request(
      middleware,
      'POST',
      `/api/workspace/billing/change?teamId=${teamId}&event=older-event&created=11500&plan=team`,
      {},
      changed.cookie,
    )
    expect(staleEvent.body.applied).toBe(false)
    const persisted = await request(
      middleware,
      'GET',
      `/api/workspace/organizations/${teamId}`,
      undefined,
      changed.cookie,
    )
    expect(persisted.body.organization).toMatchObject({
      plan: 'pair',
      seatLimit: 2,
    })
    const secondTeam = await request(
      middleware,
      'POST',
      '/api/workspace/organizations',
      { name: 'Another team' },
      changed.cookie,
    )
    const conflict = await request(
      middleware,
      'POST',
      `/api/workspace/billing/change?teamId=${secondTeam.body.organization.id}&event=conflict&created=13000`,
      {},
      changed.cookie,
    )
    expect(conflict).toMatchObject({
      status: 409,
      body: { error: 'Billing customer belongs to another team' },
    })
    reopened.close()
  })

  it('does not touch disk until a portal endpoint is used', () => {
    const directory = join(tmpdir(), `freeflow-lazy-${crypto.randomUUID()}`)
    const database = new PortalDatabase({ dataDirectory: directory })
    createWorkspaceMiddleware(database)
    expect(existsSync(directory)).toBe(false)
  })

  it('rate limits repeated login failures by account and address', async () => {
    const database = new PortalDatabase({
      dataDirectory: ':memory:',
      now: () => 50_000,
    })
    const middleware = createWorkspaceMiddleware(database, {
      now: () => 50_000,
    })
    await signup(middleware, 'limited@example.com', 'Limited')
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const failed = await request(
        middleware,
        'POST',
        '/api/workspace/auth/login',
        {
          email: 'limited@example.com',
          password: 'this password is incorrect',
        },
      )
      expect(failed.status).toBe(401)
    }
    const blocked = await request(
      middleware,
      'POST',
      '/api/workspace/auth/login',
      {
        email: 'limited@example.com',
        password: password('Limited'),
      },
    )
    expect(blocked).toMatchObject({ status: 429 })
    database.close()
  })

  it('never reuses deleted account or organization identifiers', async () => {
    const database = new PortalDatabase({ dataDirectory: ':memory:' })
    const middleware = createWorkspaceMiddleware(database)
    await signup(middleware, 'first-id@example.com', 'First Id')
    const removed = await signup(
      middleware,
      'removed-id@example.com',
      'Removed Id',
    )
    const removedUserId = Number(removed.body.user.id)
    const removedTeamId = Number(removed.body.organizations[0].id)
    await request(
      middleware,
      'DELETE',
      '/api/workspace/account',
      { password: password('Removed Id') },
      removed.cookie,
    )
    const replacement = await signup(
      middleware,
      'replacement@example.com',
      'Replacement',
    )
    expect(Number(replacement.body.user.id)).toBeGreaterThan(removedUserId)
    expect(Number(replacement.body.organizations[0].id)).toBeGreaterThan(
      removedTeamId,
    )
    database.close()
  })

  it('rejects an HTTP origin on a TLS request and marks TLS sessions secure', async () => {
    const database = new PortalDatabase({ dataDirectory: ':memory:' })
    const middleware = createWorkspaceMiddleware(database)
    const mismatch = await request(
      middleware,
      'POST',
      '/api/workspace/auth/signup',
      {
        email: 'secure@example.com',
        name: 'Secure',
        password: password('Secure'),
      },
      undefined,
      'http://portal.test',
      true,
    )
    expect(mismatch.status).toBe(403)
    const secure = await request(
      middleware,
      'POST',
      '/api/workspace/auth/signup',
      {
        email: 'secure@example.com',
        name: 'Secure',
        password: password('Secure'),
      },
      undefined,
      'https://portal.test',
      true,
    )
    expect(secure.setCookie).toContain('; Secure')
    database.close()

    const proxyDatabase = new PortalDatabase({ dataDirectory: ':memory:' })
    const proxy = createWorkspaceMiddleware(proxyDatabase, {
      publicUrl: 'https://public.portal.test',
    })
    const proxied = await request(
      proxy,
      'POST',
      '/api/workspace/auth/signup',
      {
        email: 'proxy@example.com',
        name: 'Proxy',
        password: password('Proxy'),
      },
      undefined,
      'https://public.portal.test',
    )
    expect(proxied.setCookie).toContain('; Secure')
    proxyDatabase.close()
  })

  it('discovers and consumes single-use email sign-in and password reset links', async () => {
    const spool = mkdtempSync(join(tmpdir(), 'freeflow-mail-'))
    temporaryDirectories.push(spool)
    const database = new PortalDatabase({
      dataDirectory: ':memory:',
      now: () => 70_000,
    })
    const middleware = createWorkspaceMiddleware(database, {
      mailFrom: 'support@portal.test',
      mailSpoolDirectory: spool,
      now: () => 70_000,
    })
    const account = await signup(middleware, 'links@example.com', 'Links')
    const providers = await request(
      middleware,
      'GET',
      '/api/workspace/auth/providers',
    )
    expect(providers.body).toEqual({
      password: true,
      email: true,
      github: false,
    })
    const started = await request(
      middleware,
      'POST',
      '/api/workspace/auth/email/start',
      {
        email: 'links@example.com',
      },
    )
    expect(started.body).toEqual({ sent: true })
    const signInToken = mailToken(spool, 'email-signin')
    const wrongBrowser = await request(
      middleware,
      'POST',
      '/api/workspace/auth/email/complete',
      { token: signInToken },
    )
    expect(wrongBrowser.status).toBe(403)
    const completed = await request(
      middleware,
      'POST',
      '/api/workspace/auth/email/complete',
      { token: signInToken },
      started.cookie,
    )
    expect(completed.body.user.email).toBe('links@example.com')
    const reused = await request(
      middleware,
      'POST',
      '/api/workspace/auth/email/complete',
      { token: signInToken },
      started.cookie,
    )
    expect(reused.status).toBe(403)

    await request(middleware, 'POST', '/api/workspace/auth/password/forgot', {
      email: 'links@example.com',
    })
    const subjects = readdirSync(spool).map(
      (file) => JSON.parse(readFileSync(join(spool, file), 'utf8')).subject,
    )
    expect(subjects).toEqual(
      expect.arrayContaining([
        'Sign in to Freeflow',
        'Reset your Freeflow password',
      ]),
    )
    const resetToken = mailToken(spool, 'reset-password')
    const reset = await request(
      middleware,
      'POST',
      '/api/workspace/auth/password/reset',
      { token: resetToken, newPassword: 'a replaced secure password' },
    )
    expect(reset.body.changed).toBe(true)
    const login = await request(
      middleware,
      'POST',
      '/api/workspace/auth/login',
      {
        email: 'links@example.com',
        password: 'a replaced secure password',
      },
    )
    expect(login.status).toBe(200)
    expect(account.cookie).toBeTruthy()
    database.close()
  })

  it('accepts one identity across three independently configured relying parties', async () => {
    const { publicKey, privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    })
    const issuer = 'https://identity.example.test'
    for (const product of ['react', 'svelte', 'vue']) {
      let now = 90_000
      const database = new PortalDatabase({
        dataDirectory: ':memory:',
        now: () => now,
      })
      try {
        const config = {
          issuer,
          clientId: product,
          clientSecret: 'controlled-test-secret',
          authorizationUrl: issuer + '/authorize',
          tokenUrl: issuer + '/token',
          publicKey: publicKey
            .export({ type: 'spki', format: 'pem' })
            .toString(),
        }
        const middleware = createWorkspaceMiddleware(database, {
          oidc: config,
        })
        async function signIn(
          overrides: Record<string, unknown> = {},
          advance = 0,
          session?: string,
        ) {
          const started = await request(
            middleware,
            'GET',
            '/api/workspace/auth/oidc/start?returnTo=%2Fworkspace%2Fdashboard',
            undefined,
            session,
          )
          expect(started.status).toBe(302)
          const authorization = new URL(String(started.headers.location))
          expect(authorization.searchParams.get('client_id')).toBe(product)
          const claims = {
            iss: issuer,
            sub: 'person-1',
            aud: product,
            iat: 90,
            exp: 150,
            nonce: authorization.searchParams.get('nonce'),
            email: 'shared@example.test',
            email_verified: true,
            ...overrides,
          }
          const encoded = (data: unknown) =>
            Buffer.from(JSON.stringify(data)).toString('base64url')
          const input = encoded({ alg: 'RS256' }) + '.' + encoded(claims)
          const token =
            input +
            '.' +
            sign('RSA-SHA256', Buffer.from(input), privateKey).toString(
              'base64url',
            )
          vi.stubGlobal(
            'fetch',
            vi
              .fn<typeof fetch>()
              .mockResolvedValue(Response.json({ id_token: token })),
          )
          now += advance
          return request(
            middleware,
            'GET',
            '/api/workspace/auth/oidc/callback?' +
              new URLSearchParams({
                state: String(authorization.searchParams.get('state')),
                code: 'authorized-code',
              }),
            undefined,
            started.cookie,
          )
        }
        expect(
          (await signIn({ iss: 'https://other.example.test' })).status,
        ).toBe(403)
        expect((await signIn({ exp: 89 })).status).toBe(403)
        const callback = await signIn()
        expect(callback.status).toBe(302)
        expect(callback.headers.location).toBe('/workspace/dashboard')
        const account = await request(
          middleware,
          'GET',
          '/api/workspace/account',
          undefined,
          callback.cookie,
        )
        expect(account.body.user.email).toBe('shared@example.test')
        expect(account.body.sharedIdentity).toEqual({ linked: true })
        const collision = await signup(
          middleware,
          'local@example.test',
          'Local Account',
        )
        expect(
          (
            await signIn({
              sub: 'unlinked-subject',
              email: 'local@example.test',
            })
          ).status,
        ).toBe(409)
        expect(
          (
            await request(
              middleware,
              'GET',
              '/api/workspace/organizations/' +
                collision.body.organizations[0].id,
              undefined,
              callback.cookie,
            )
          ).status,
        ).toBe(403)
        expect(
          (
            await request(
              middleware,
              'DELETE',
              '/api/workspace/account/oidc',
              undefined,
              callback.cookie,
            )
          ).status,
        ).toBe(409)
        const linkingClaims = {
          sub: 'unlinked-subject',
          email: 'local@example.test',
        }
        const linked = await signIn(linkingClaims, 0, collision.cookie)
        expect(linked.status).toBe(302)
        const unlinked = await request(
          middleware,
          'DELETE',
          '/api/workspace/account/oidc',
          undefined,
          linked.cookie,
        )
        expect(unlinked.status).toBe(200)
        expect(
          (
            await request(
              middleware,
              'GET',
              '/api/workspace/account',
              undefined,
              linked.cookie,
            )
          ).status,
        ).toBe(401)
        expect((await signIn(linkingClaims)).status).toBe(409)
        expect(
          (
            await request(
              middleware,
              'POST',
              '/api/workspace/auth/logout',
              {},
              callback.cookie,
            )
          ).status,
        ).toBe(200)
        expect(
          (
            await request(
              middleware,
              'GET',
              '/api/workspace/account',
              undefined,
              callback.cookie,
            )
          ).status,
        ).toBe(401)
        expect((await signIn({}, 16 * 60 * 1000)).status).toBe(403)
      } finally {
        database.close()
      }
    }
  })

  it('uses browser-bound GitHub state and protects existing email accounts', async () => {
    const database = new PortalDatabase({
      dataDirectory: ':memory:',
      now: () => 90_000,
    })
    const github = {
      clientId: 'client-id',
      clientSecret: 'client-secret',
      authorizeUrl: 'https://github.test/authorize',
      tokenUrl: 'https://github.test/token',
      apiUrl: 'https://api.github.test',
    }
    const middleware = createWorkspaceMiddleware(database, {
      github,
      now: () => 90_000,
    })
    const providers = await request(
      middleware,
      'GET',
      '/api/workspace/auth/providers',
    )
    expect(providers.body.github).toBe(true)
    const started = await request(
      middleware,
      'GET',
      '/api/workspace/auth/github/start',
    )
    const authorization = new URL(String(started.headers.location))
    expect(authorization.searchParams.get('code_challenge')).toEqual(
      expect.any(String),
    )
    const state = authorization.searchParams.get('state')
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json({ access_token: 'token' }))
        .mockResolvedValueOnce(Response.json({ id: 100, login: 'octocat' }))
        .mockResolvedValueOnce(
          Response.json([
            { email: 'github@example.com', primary: true, verified: true },
          ]),
        ),
    )
    const callback = await request(
      middleware,
      'GET',
      `/api/workspace/auth/github/callback?code=code&state=${state}`,
      undefined,
      started.cookie,
    )
    expect(callback).toMatchObject({ status: 302 })
    const session = await request(
      middleware,
      'GET',
      '/api/workspace/account',
      undefined,
      callback.cookie,
    )
    expect(session.body.user.email).toBe('github@example.com')

    const passwordAccount = await signup(
      middleware,
      'collision@example.com',
      'Collision',
    )
    const collisionStart = await request(
      middleware,
      'GET',
      '/api/workspace/auth/github/start',
    )
    const collisionState = new URL(
      String(collisionStart.headers.location),
    ).searchParams.get('state')
    vi.mocked(fetch)
      .mockResolvedValueOnce(Response.json({ access_token: 'other-token' }))
      .mockResolvedValueOnce(Response.json({ id: 200, login: 'collision' }))
      .mockResolvedValueOnce(
        Response.json([
          { email: 'collision@example.com', primary: true, verified: true },
        ]),
      )
    const collision = await request(
      middleware,
      'GET',
      `/api/workspace/auth/github/callback?code=code&state=${collisionState}`,
      undefined,
      collisionStart.cookie,
    )
    expect(collision).toMatchObject({ status: 409 })
    const linkStart = await request(
      middleware,
      'GET',
      '/api/workspace/auth/github/start',
      undefined,
      passwordAccount.cookie,
    )
    const linkState = new URL(
      String(linkStart.headers.location),
    ).searchParams.get('state')
    vi.mocked(fetch)
      .mockResolvedValueOnce(Response.json({ access_token: 'linked-token' }))
      .mockResolvedValueOnce(Response.json({ id: 200, login: 'collision' }))
      .mockResolvedValueOnce(
        Response.json([
          { email: 'collision@example.com', primary: true, verified: true },
        ]),
      )
    const linked = await request(
      middleware,
      'GET',
      `/api/workspace/auth/github/callback?code=code&state=${linkState}`,
      undefined,
      `${passwordAccount.cookie}; ${linkStart.cookie}`,
    )
    expect(linked.status).toBe(302)
    vi.unstubAllGlobals()
    database.close()
  })

  it('serves workspace ledgers, introduction calls, and manual issue fulfillment', async () => {
    const database = new PortalDatabase({
      dataDirectory: ':memory:',
      now: () => Date.UTC(2026, 11, 3, 10),
    })
    const middleware = createWorkspaceMiddleware(database, {
      billing: billingHandler(),
      supportOperatorUserId: 2,
      now: () => Date.UTC(2026, 11, 3, 10),
    })
    const member = await signup(middleware, 'benefits@example.com', 'Benefits')
    const operator = await signup(
      middleware,
      'operator@example.com',
      'Operator',
    )
    const teamId = Number(member.body.organizations[0].id)
    await request(
      middleware,
      'POST',
      `/api/workspace/billing/change?teamId=${teamId}&plan=team`,
      {},
      member.cookie,
    )
    const summary = await request(
      middleware,
      'GET',
      `/api/workspace/benefits/organizations/${teamId}/summary`,
      undefined,
      member.cookie,
    )
    expect(summary.body).toMatchObject({
      usedMinutes: 0,
      introCallStatus: 'available',
    })
    const usage = await request(
      middleware,
      'POST',
      `/api/workspace/benefits/organizations/${teamId}/ledger`,
      {
        minutes: 15,
        note: 'Reviewed a rendering issue',
        idempotencyKey: 'integration-support',
      },
      operator.cookie,
    )
    expect(usage.body.summary).toMatchObject({ usedMinutes: 15 })
    const introduction = await request(
      middleware,
      'POST',
      `/api/workspace/benefits/organizations/${teamId}/intro`,
      {},
      member.cookie,
    )
    expect(introduction.body.intro.status).toBe('requested')
    const callId = Number(introduction.body.intro.id)
    const scheduled = await request(
      middleware,
      'PATCH',
      `/api/workspace/benefits/operator/intro/${callId}`,
      {
        status: 'scheduled',
        startsAt: Date.UTC(2026, 11, 4, 10),
        durationMinutes: 30,
        meetingUrl: 'https://meet.example.test/introduction',
      },
      operator.cookie,
    )
    expect(scheduled.body.intro.status).toBe('scheduled')
    const ticket = await request(
      middleware,
      'POST',
      `/api/workspace/organizations/${teamId}/support`,
      {
        subject: 'Prioritize issue',
        body: 'Please put this on the local operator queue.',
        kind: 'priority_issue',
        githubIssueUrl: 'https://github.com/acme/flow/issues/7',
      },
      member.cookie,
    )
    const priority = await request(
      middleware,
      'POST',
      `/api/workspace/benefits/operator/priority/${ticket.body.id}`,
      { action: 'prioritize', idempotencyKey: 'integration-priority' },
      operator.cookie,
    )
    expect(priority.body.fulfillment.status).toBe('manual')
    database.close()
  })
})

function billingHandler(): BillingHandler {
  return async (request, response, hooks) => {
    const url = new URL(request.url ?? '/', origin)
    if (request.method === 'GET' && url.pathname.endsWith('/plans')) {
      respond(response, 200, {
        plans: [
          { plan: 'solo', seats: 1 },
          { plan: 'pair', seats: 2 },
          { plan: 'team', seats: 6 },
        ],
      })
      return
    }
    const owner = hooks.getOwner(request)
    if (url.pathname.endsWith('/bind')) {
      respond(response, 200, {
        customerId: hooks.bindCustomer(owner.teamId, 'customer-1'),
      })
      return
    }
    const cancel = url.pathname.endsWith('/cancel')
    const id = url.searchParams.get('event') ?? crypto.randomUUID()
    const created = Number(url.searchParams.get('created') ?? '1000')
    const teamPlan = url.searchParams.get('plan') === 'team'
    const state = cancel
      ? {
          plan: 'solo' as const,
          status: 'canceled',
          customerId: null,
          subscriptionId: null,
          seatLimit: 1,
        }
      : teamPlan
        ? {
            plan: 'team' as const,
            status: 'active',
            customerId: 'customer-1',
            subscriptionId: 'subscription-team',
            seatLimit: 6,
          }
        : {
            plan: 'pair' as const,
            status: 'active',
            customerId: 'customer-1',
            subscriptionId: 'subscription-1',
            seatLimit: 2,
          }
    respond(response, 200, {
      ...hooks.applyEvent({
        id,
        teamId: owner.teamId,
        created,
        ...state,
      }),
      ...state,
    })
  }
}

async function signup(
  middleware: ReturnType<typeof createWorkspaceMiddleware>,
  email: string,
  name: string,
) {
  return request(middleware, 'POST', '/api/workspace/auth/signup', {
    email,
    name,
    password: password(name),
  })
}

function password(name: string): string {
  return `${name} has a secure password`
}

function mailToken(directory: string, route: string): string {
  const files = readdirSync(directory).sort()
  const message = JSON.parse(
    readFileSync(join(directory, files.at(-1) ?? ''), 'utf8'),
  ) as { text: string }
  const link = message.text
    .split(' ')
    .find((value) => value.includes(`/${route}?`))
  if (!link) throw new Error(`Mail did not include ${route} link`)
  return new URL(link).searchParams.get('token') ?? ''
}

function mailTexts(directory: string): string[] {
  return readdirSync(directory).map((file) => {
    const message = JSON.parse(readFileSync(join(directory, file), 'utf8')) as {
      text: string
    }
    return message.text
  })
}

async function request(
  middleware: ReturnType<typeof createWorkspaceMiddleware>,
  method: string,
  url: string,
  body?: unknown,
  cookie?: string,
  requestOrigin = origin,
  encrypted = false,
) {
  const serialized = body === undefined ? '' : JSON.stringify(body)
  const incoming = Readable.from(
    serialized ? [serialized] : [],
  ) as IncomingMessage
  incoming.method = method
  incoming.url = url
  incoming.headers = {
    host: 'portal.test',
    origin: ['GET', 'HEAD'].includes(method) ? undefined : requestOrigin,
    cookie,
  }
  Object.defineProperty(incoming, 'socket', {
    value: { remoteAddress: '127.0.0.1', encrypted },
  })
  let status = 0
  let responseBody = ''
  let session = cookie
  let setCookie = ''
  const headers: Record<string, string | string[]> = {}
  const completed = new Promise<void>((resolve) => {
    const outgoing = {
      headersSent: false,
      setHeader(name: string, value: string | string[]) {
        headers[name.toLowerCase()] = value
        if (name.toLowerCase() === 'set-cookie') {
          const cookies = Array.isArray(value) ? value : [value]
          setCookie = cookies.join(', ')
          session = cookies.at(-1)?.split(';')[0]
        }
      },
      getHeader(name: string) {
        return headers[name.toLowerCase()]
      },
      writeHead(value: number, values?: Record<string, string>) {
        status = value
        for (const [name, header] of Object.entries(values ?? {})) {
          headers[name.toLowerCase()] = header
        }
        outgoing.headersSent = true
      },
      end(value = '') {
        responseBody += value
        resolve()
      },
    }
    middleware(incoming, outgoing as unknown as ServerResponse, () => {
      throw new Error('Portal middleware unexpectedly fell through')
    })
  })
  await completed
  return {
    status,
    body:
      responseBody && String(headers['content-type'] ?? '').includes('json')
        ? (JSON.parse(responseBody) as RecordValue)
        : {},
    text: responseBody,
    cookie: session,
    setCookie,
    headers,
  }
}

function respond(
  response: ServerResponse,
  status: number,
  value: unknown,
): void {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify(value))
}
