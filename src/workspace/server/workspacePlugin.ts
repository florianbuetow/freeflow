import { opaqueToken, hashPassword, tokenHash, verifyPassword } from './auth.js'
import { PortalDatabase } from './database.js'
import { configuredOidc, oidcIdentity } from './oidc.js'
import { PortalMailer } from './mailer.js'
import { configuredUrl, deploymentDefaults } from './deployment.js'
import { dispatchRoutes, type RouteDefinition } from './router.js'
import {
  HttpError,
  isRecord,
  readJsonBody,
  sendJson,
} from '../../server/http.js'
import { seatsFor } from '../billing/plans.js'
import {
  createBenefitsHandler,
  type BenefitHandler,
} from '../benefits/server.js'
import type { PortalPluginOptions } from './types.js'
import type {
  BillingHooks,
  BillingEvent,
  Plan,
  PortalBillingContext,
} from '../billing/contracts.js'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect, Plugin } from 'vite'

const sessionCookie = 'freeflow_workspace_session'
const sessionLifetime = 7 * 24 * 60 * 60 * 1000
const invitationLifetime = 7 * 24 * 60 * 60 * 1000
const signInLifetime = 15 * 60 * 1000
const passwordResetLifetime = 30 * 60 * 1000
const maximumRequestBytes = 128_000

type RecordValue = Record<string, unknown>
type UserRow = {
  id: number
  email: string
  name: string
  password_hash: string
}
type TeamRow = {
  id: number
  name: string
  owner_id: number
  seat_limit: number
}
type Authenticated = { id: number; email: string; name: string }

const PortalError = HttpError

class LoginGuard {
  private readonly failures = new Map<
    string,
    { count: number; resetAt: number }
  >()

  check(key: string, now: number): void {
    const attempt = this.failures.get(key)
    if (attempt && attempt.resetAt <= now) {
      this.failures.delete(key)
      return
    }
    if (attempt && attempt.resetAt > now && attempt.count >= 5) {
      throw new PortalError('Too many login attempts; try later', 429)
    }
  }

  fail(key: string, now: number): void {
    for (const [candidate, attempt] of this.failures) {
      if (attempt.resetAt <= now) this.failures.delete(candidate)
    }
    while (this.failures.size >= 10_000) {
      const oldest = this.failures.keys().next().value as string | undefined
      if (oldest === undefined) break
      this.failures.delete(oldest)
    }
    const current = this.failures.get(key)
    this.failures.set(
      key,
      current && current.resetAt > now
        ? { ...current, count: current.count + 1 }
        : { count: 1, resetAt: now + 15 * 60 * 1000 },
    )
  }

  success(key: string): void {
    this.failures.delete(key)
  }
}

export function workspacePlugin(options: PortalPluginOptions = {}): Plugin {
  options = { ...options, oidc: options.oidc ?? configuredOidc(process.env) }
  const database = new PortalDatabase({
    dataDirectory: options.dataDirectory,
    now: options.now,
  })
  const middleware = createWorkspaceMiddleware(database, options)
  return {
    name: 'freeflow-workspace',
    configureServer(server) {
      server.middlewares.use(middleware)
      server.httpServer?.once('close', () => database.close())
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware)
      server.httpServer?.once('close', () => database.close())
    },
    closeBundle() {
      database.close()
    },
  }
}

export function createWorkspaceMiddleware(
  database: PortalDatabase,
  options: PortalPluginOptions = {},
): Connect.NextHandleFunction {
  const loginGuard = new LoginGuard()
  const mailer = new PortalMailer(options)
  const hooks = billingHooks(database)
  let benefits: BenefitHandler | undefined
  const benefitHandler = () => {
    benefits ??= createBenefitsHandler(
      database.connection,
      {
        authenticate: (request) => authenticate(database, request),
        requireMember: (teamId, userId) =>
          requireMember(database, teamId, userId) as {
            role: 'owner' | 'member'
          },
        requireOwner: (teamId, userId) =>
          requireOwner(requireMember(database, teamId, userId)),
        requireOperator: (userId) => {
          if (
            options.supportOperatorUserId === undefined ||
            options.supportOperatorUserId !== userId
          )
            throw new PortalError('Support operator access required', 403)
        },
      },
      {
        supportOperatorUserId: options.supportOperatorUserId,
        githubRepository: process.env.FREEFLOW_GITHUB_REPOSITORY,
        githubToken: process.env.FREEFLOW_GITHUB_TOKEN,
        githubPriorityLabel: process.env.FREEFLOW_GITHUB_PRIORITY_LABEL,
        now: options.now,
      },
    )
    return benefits
  }
  return (request, response, next) => {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith('/api/workspace/')) {
      next()
      return
    }
    void routePortal(
      database,
      options,
      loginGuard,
      mailer,
      benefitHandler,
      hooks,
      request,
      response,
      url,
    ).catch((error: unknown) => {
      if (response.headersSent) {
        response.end()
        return
      }
      if (error instanceof PortalError) {
        send(response, error.status, { error: error.message })
        return
      }
      console.error('Workspace request failed:', error)
      send(response, 500, { error: 'Internal server error' })
    })
  }
}

async function routePortal(
  database: PortalDatabase,
  options: PortalPluginOptions,
  loginGuard: LoginGuard,
  mailer: PortalMailer,
  benefitHandler: () => BenefitHandler,
  hooks: BillingHooks,
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
): Promise<void> {
  const path = url.pathname.slice('/api/workspace/'.length)
  const routes: RouteDefinition<Authenticated>[] = [
    {
      method: '*',
      pattern: 'billing/webhook',
      access: 'public',
      csrfExempt: true,
      handler: async () => {
        if (!options.billing)
          throw new PortalError('Billing is not configured', 501)
        await options.billing(request, response, hooks)
      },
    },
    {
      method: '*',
      pattern: /^billing\/.+$/,
      access: 'public',
      handler: async () => {
        if (!options.billing)
          throw new PortalError('Billing is not configured', 501)
        await options.billing(request, response, hooks)
      },
    },
    {
      method: 'GET',
      pattern: 'auth/providers',
      access: 'public',
      handler: () => {
        send(response, 200, {
          password: true,
          email: mailer.available,
          github: githubConfiguration(options) !== undefined,
          ...(options.oidc ? { oidc: true } : {}),
        })
      },
    },
    {
      method: 'POST',
      pattern: 'auth/email/start',
      access: 'public',
      handler: async () => {
        if (!mailer.available)
          throw new PortalError('Email sign-in is not configured', 503)
        const body = await readBody(request)
        const email = emailValue(body.email)
        const user = database.connection
          .prepare('SELECT id FROM users WHERE email=?')
          .get(email) as { id: number } | undefined
        if (user) {
          const browser = browserBinding(response, request, options)
          const token = createAuthToken(
            database,
            user.id,
            'signin',
            tokenHash(browser),
            signInLifetime,
          )
          try {
            await mailer.send({
              to: email,
              subject: 'Sign in to Freeflow',
              text: `Open ${portalOrigin(request, options)}/workspace/email-signin?${new URLSearchParams({ token, ...(body.returnTo ? { returnTo: portalReturn(body.returnTo) } : {}) })}`,
            })
          } catch (error) {
            deleteAuthToken(database, token)
            throw error
          }
        }
        send(response, 202, { sent: true })
      },
    },
    {
      method: 'POST',
      pattern: 'auth/email/complete',
      access: 'public',
      handler: async () => {
        const body = await readBody(request)
        const token = text(body.token, 'token', 20, 200)
        const browser = cookieValue(request, 'freeflow_auth_browser')
        if (!browser)
          throw new PortalError(
            'Sign-in link must be opened in the initiating browser',
            403,
          )
        const userId = consumeAuthToken(
          database,
          token,
          'signin',
          tokenHash(browser),
        )
        issueSession(database, response, userId, request, options)
        send(response, 200, account(database, options, userId))
      },
    },
    {
      method: 'POST',
      pattern: 'auth/password/forgot',
      access: 'public',
      handler: async () => {
        if (!mailer.available)
          throw new PortalError('Password recovery is not configured', 503)
        const body = await readBody(request)
        const email = emailValue(body.email)
        const user = database.connection
          .prepare('SELECT id FROM users WHERE email=?')
          .get(email) as { id: number } | undefined
        if (user) {
          const token = createAuthToken(
            database,
            user.id,
            'password_reset',
            null,
            passwordResetLifetime,
          )
          try {
            await mailer.send({
              to: email,
              subject: 'Reset your Freeflow password',
              text: `Open ${portalOrigin(request, options)}/workspace/reset-password?token=${encodeURIComponent(token)}`,
            })
          } catch (error) {
            deleteAuthToken(database, token)
            throw error
          }
        }
        send(response, 202, { sent: true })
      },
    },
    {
      method: 'POST',
      pattern: 'auth/password/reset',
      access: 'public',
      handler: async () => {
        const body = await readBody(request)
        const token = text(body.token, 'token', 20, 200)
        const userId = consumeAuthToken(database, token, 'password_reset', null)
        const password = await hashPassword(
          text(body.newPassword, 'newPassword', 12, 256),
        )
        database.connection
          .prepare('UPDATE users SET password_hash=? WHERE id=?')
          .run(password, userId)
        database.connection
          .prepare('DELETE FROM sessions WHERE user_id=?')
          .run(userId)
        send(response, 200, { changed: true })
      },
    },
    {
      method: 'GET',
      pattern: 'auth/oidc/start',
      access: 'public',
      handler: () => startOidc(database, options, request, response, url),
    },
    {
      method: 'GET',
      pattern: 'auth/oidc/callback',
      access: 'public',
      handler: () => completeOidc(database, options, request, response, url),
    },
    {
      method: 'GET',
      pattern: 'auth/github/start',
      access: 'public',
      handler: () => startGithub(database, options, request, response, url),
    },
    {
      method: 'GET',
      pattern: 'auth/github/callback',
      access: 'public',
      handler: () => completeGithub(database, options, request, response, url),
    },
    {
      method: 'POST',
      pattern: 'auth/signup',
      access: 'public',
      handler: async () => {
        const body = await readBody(request)
        const email = emailValue(body.email)
        const name = text(body.name, 'name', 1, 120)
        const passwordHash = await hashPassword(
          text(body.password, 'password', 12, 256),
        )
        const db = database.connection
        let userId: number
        db.exec('BEGIN IMMEDIATE')
        try {
          const result = db
            .prepare(
              'INSERT INTO users(email,name,password_hash,created_at) VALUES(?,?,?,?)',
            )
            .run(email, name, passwordHash, database.now())
          userId = Number(result.lastInsertRowid)
          createTeam(database, userId, `${name}'s team`, false)
          db.exec('COMMIT')
        } catch (error) {
          db.exec('ROLLBACK')
          if (String(error).includes('UNIQUE'))
            throw new PortalError('Email already exists', 409)
          throw error
        }
        issueSession(database, response, userId, request, options)
        send(response, 201, account(database, options, userId))
      },
    },
    {
      method: 'POST',
      pattern: 'auth/login',
      access: 'public',
      handler: async () => {
        const body = await readBody(request)
        const email = emailValue(body.email)
        const key = `${clientAddress(request)}|${email}`
        loginGuard.check(key, database.now())
        const user = database.connection
          .prepare(
            'SELECT id,email,name,password_hash FROM users WHERE email=?',
          )
          .get(email) as UserRow | undefined
        if (
          !user ||
          !(await verifyPassword(
            String(body.password ?? ''),
            user.password_hash,
          ))
        ) {
          loginGuard.fail(key, database.now())
          throw new PortalError('Invalid email or password', 401)
        }
        loginGuard.success(key)
        issueSession(database, response, user.id, request, options)
        send(response, 200, account(database, options, user.id))
      },
    },
    {
      method: 'POST',
      pattern: 'auth/logout',
      access: 'public',
      handler: () => {
        const token = sessionToken(request)
        if (token)
          database.connection
            .prepare('DELETE FROM sessions WHERE token_hash=?')
            .run(tokenHash(token))
        clearSession(response, request, options)
        send(response, 200, { loggedOut: true })
      },
    },
    {
      method: 'DELETE',
      pattern: 'account/oidc',
      access: 'user',
      handler: ({ user }) => {
        const current = user!
        const config = options.oidc
        if (!config)
          throw new PortalError('Shared sign-in is not configured', 503)
        const db = database.connection
        db.exec('BEGIN IMMEDIATE')
        try {
          const userRow = db
            .prepare('SELECT password_hash FROM users WHERE id=?')
            .get(current.id)
          const other = db
            .prepare(
              'SELECT 1 FROM oauth_identities WHERE user_id=? AND provider<>?',
            )
            .get(current.id, config.issuer)
          if (userRow?.password_hash === 'oauth-only' && !other)
            throw new PortalError(
              'Another sign-in method is required before unlinking',
              409,
            )
          const removed = db
            .prepare(
              'DELETE FROM oauth_identities WHERE user_id=? AND provider=?',
            )
            .run(current.id, config.issuer)
          if (!removed.changes)
            throw new PortalError('Shared identity is unlinked', 404)
          db.prepare('DELETE FROM sessions WHERE user_id=?').run(current.id)
          issueSession(database, response, current.id, request, options)
          db.exec('COMMIT')
        } catch (error) {
          db.exec('ROLLBACK')
          throw error
        }
        send(response, 200, { unlinked: true })
      },
    },
    {
      method: 'GET',
      pattern: 'account',
      access: 'user',
      handler: ({ user }) => {
        send(response, 200, account(database, options, user!.id))
      },
    },
    {
      method: 'PATCH',
      pattern: 'account',
      access: 'user',
      handler: async ({ user }) => {
        const current = user!
        const body = await readBody(request)
        const name = text(body.name, 'name', 1, 120)
        const email =
          body.email === undefined ? current.email : emailValue(body.email)
        try {
          database.connection
            .prepare('UPDATE users SET name=?,email=? WHERE id=?')
            .run(name, email, current.id)
        } catch (error) {
          if (String(error).includes('UNIQUE'))
            throw new PortalError('Email already exists', 409)
          throw error
        }
        send(response, 200, account(database, options, current.id))
      },
    },
    {
      method: 'POST',
      pattern: 'account/password',
      access: 'user',
      handler: async ({ user }) => {
        const current = user!
        const body = await readBody(request)
        const row = database.connection
          .prepare('SELECT password_hash FROM users WHERE id=?')
          .get(current.id) as { password_hash: string }
        if (
          !(await verifyPassword(
            String(body.currentPassword ?? ''),
            row.password_hash,
          ))
        ) {
          throw new PortalError('Current password is incorrect', 403)
        }
        const next = await hashPassword(
          text(body.newPassword, 'newPassword', 12, 256),
        )
        database.connection
          .prepare('UPDATE users SET password_hash=? WHERE id=?')
          .run(next, current.id)
        database.connection
          .prepare('DELETE FROM sessions WHERE user_id=?')
          .run(current.id)
        issueSession(database, response, current.id, request, options)
        send(response, 200, { changed: true })
      },
    },
    {
      method: 'DELETE',
      pattern: 'account',
      access: 'user',
      handler: async ({ user }) => {
        const current = user!
        const body = await readBody(request)
        const row = database.connection
          .prepare('SELECT password_hash FROM users WHERE id=?')
          .get(current.id) as { password_hash: string }
        if (
          !(await verifyPassword(
            String(body.password ?? ''),
            row.password_hash,
          ))
        ) {
          throw new PortalError('Password is incorrect', 403)
        }
        const ownedTeams = database.connection
          .prepare('SELECT id FROM teams WHERE owner_id=?')
          .all(current.id) as Array<{ id: number }>
        for (const team of ownedTeams) assertTeamCanDelete(database, team.id)
        database.connection
          .prepare('DELETE FROM users WHERE id=?')
          .run(current.id)
        clearSession(response, request, options)
        send(response, 200, { deleted: true })
      },
    },
    {
      method: 'GET',
      pattern: 'organizations',
      access: 'user',
      handler: ({ user }) => {
        send(response, 200, {
          organizations: organizations(database, user!.id),
        })
      },
    },
    {
      method: 'POST',
      pattern: 'organizations',
      access: 'user',
      handler: async ({ user }) => {
        const body = await readBody(request)
        const teamId = createTeam(
          database,
          user!.id,
          text(body.name, 'name', 1, 120),
        )
        send(response, 201, teamDetail(database, teamId, user!.id))
      },
    },
    {
      method: 'POST',
      pattern: /^invitations\/(?<token>[^/]+)\/accept$/,
      access: 'user',
      handler: ({ user, params }) => {
        send(response, 200, acceptInvitation(database, user!, params.token))
      },
    },
    {
      method: '*',
      pattern: /^organizations\/(?<teamId>\d+)(?:\/(?<rest>.*))?$/,
      access: 'user',
      handler: ({ user, params }) =>
        routeTeam(
          database,
          mailer,
          options,
          request,
          response,
          user!,
          Number(params.teamId),
          params.rest ?? '',
        ),
    },
    {
      method: '*',
      pattern: /^support\/(?<ticketId>\d+)(?<replies>\/replies)?$/,
      access: 'user',
      handler: ({ user, params }) =>
        routeTicket(
          database,
          options,
          mailer,
          request,
          response,
          user!,
          Number(params.ticketId),
          Boolean(params.replies),
        ),
    },
    {
      method: 'GET',
      pattern: 'operator/support',
      access: 'operator',
      handler: () => {
        const tickets = database.connection
          .prepare(
            'SELECT * FROM support_tickets ORDER BY priority DESC, updated_at ASC',
          )
          .all()
        send(response, 200, { tickets })
      },
    },
    {
      method: 'PATCH',
      pattern: /^operator\/support\/(?<ticketId>\d+)$/,
      access: 'operator',
      handler: async ({ params }) => {
        const body = await readBody(request)
        const status = enumValue(
          body.status,
          ['open', 'pending', 'closed'],
          'status',
        )
        const priority = integer(body.priority, 'priority', 0, 3)
        const id = Number(params.ticketId)
        database.connection
          .prepare(
            'UPDATE support_tickets SET status=?,priority=?,updated_at=? WHERE id=?',
          )
          .run(status, priority, database.now(), id)
        send(response, 200, ticket(database, id))
      },
    },
  ]

  if (isWrite(request) && path !== 'billing/webhook') {
    assertSameOrigin(request, options)
  }
  if (await benefitHandler()(request, response, path)) return

  const handled = await dispatchRoutes(routes, {
    request,
    response,
    url,
    path,
    isWrite,
    assertSameOrigin: (req) => assertSameOrigin(req, options),
    authenticate: (req) => authenticate(database, req),
    isOperator: (user) => isOperator(options, user),
  })
  if (!handled) throw new PortalError('Portal endpoint not found', 404)
}

async function routeTeam(
  database: PortalDatabase,
  mailer: PortalMailer,
  options: PortalPluginOptions,
  request: IncomingMessage,
  response: ServerResponse,
  user: Authenticated,
  teamId: number,
  action: string,
): Promise<void> {
  const membership = requireMember(database, teamId, user.id)
  if (action === '' && request.method === 'GET') {
    send(response, 200, teamDetail(database, teamId, user.id))
    return
  }
  if (action === '' && request.method === 'PATCH') {
    requireOwner(membership)
    const body = await readBody(request)
    database.connection
      .prepare('UPDATE teams SET name=? WHERE id=?')
      .run(text(body.name, 'name', 1, 120), teamId)
    send(response, 200, teamDetail(database, teamId, user.id))
    return
  }
  if (action === '' && request.method === 'DELETE') {
    requireOwner(membership)
    assertTeamCanDelete(database, teamId)
    database.connection.prepare('DELETE FROM teams WHERE id=?').run(teamId)
    send(response, 200, { deleted: true })
    return
  }
  if (action === 'members' && request.method === 'GET') {
    send(response, 200, { members: members(database, teamId) })
    return
  }
  if (action === 'invitations' && request.method === 'GET') {
    requireOwner(membership)
    send(response, 200, { invitations: invitations(database, teamId) })
    return
  }
  if (action === 'invitations' && request.method === 'POST') {
    requireOwner(membership)
    const body = await readBody(request)
    const invitation = createInvitation(
      database,
      teamId,
      user.id,
      emailValue(body.email),
    )
    try {
      await mailer.send({
        to: invitation.email,
        subject: 'Join a Freeflow workspace',
        text: `Open ${portalOrigin(request, options)}/workspace/invite?token=${encodeURIComponent(invitation.acceptToken)}`,
      })
    } catch (error) {
      database.connection
        .prepare('DELETE FROM invitations WHERE id=?')
        .run(invitation.id)
      throw error
    }
    send(response, 201, invitation)
    return
  }
  const invitation = /^invitations\/(\d+)$/.exec(action)
  if (invitation && request.method === 'DELETE') {
    requireOwner(membership)
    database.connection
      .prepare('DELETE FROM invitations WHERE id=? AND team_id=?')
      .run(Number(invitation[1]), teamId)
    send(response, 200, { revoked: true })
    return
  }
  const member = /^members\/(\d+)$/.exec(action)
  if (member && request.method === 'DELETE') {
    requireOwner(membership)
    const memberId = Number(member[1])
    const team = teamRow(database, teamId)
    if (memberId === team.owner_id)
      throw new PortalError('The owner cannot be removed', 409)
    database.connection
      .prepare('DELETE FROM team_members WHERE team_id=? AND user_id=?')
      .run(teamId, memberId)
    send(response, 200, { removed: true })
    return
  }
  if (action === 'support' && request.method === 'GET') {
    const tickets = database.connection
      .prepare(
        'SELECT * FROM support_tickets WHERE team_id=? ORDER BY updated_at DESC',
      )
      .all(teamId)
    send(response, 200, { tickets })
    return
  }
  if (action === 'support' && request.method === 'POST') {
    const body = await readBody(request)
    const kind = enumValue(
      body.kind,
      ['technical', 'priority_issue', 'intro_call'],
      'kind',
    )
    const githubIssueUrl = githubUrl(body.githubIssueUrl, kind)
    const channel =
      body.channel === undefined
        ? undefined
        : enumValue(body.channel, ['voice', 'video'], 'channel')
    if (channel && kind !== 'technical')
      throw new PortalError(
        'Voice and video channels require a technical support request',
        400,
      )
    const db = database.connection
    const subjectText = text(body.subject, 'subject', 1, 200)
    const bodyText = text(body.body, 'body', 1, 10_000)
    let ticketId: number
    db.exec('BEGIN IMMEDIATE')
    try {
      const now = database.now()
      const result = db
        .prepare(
          "INSERT INTO support_tickets(team_id,created_by,subject,body,kind,github_issue_url,requested_channel,status,priority,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'open',0,?,?)",
        )
        .run(
          teamId,
          user.id,
          subjectText,
          bodyText,
          kind,
          githubIssueUrl,
          channel ?? null,
          now,
          now,
        )
      ticketId = Number(result.lastInsertRowid)
      if (options.supportOperatorUserId !== undefined) {
        const operator = db
          .prepare('SELECT email FROM users WHERE id=?')
          .get(options.supportOperatorUserId) as { email: string } | undefined
        if (operator) {
          enqueueMail(
            database,
            operator.email,
            `Freeflow workspace support — ${subjectText}`,
            `Open ${portalOrigin(request, options)}/workspace/support?ticket=${ticketId}`,
            now,
          )
        }
      }
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    await deliverOutbox(database, mailer)
    send(response, 201, ticket(database, ticketId))
    return
  }
  throw new PortalError('Organization endpoint not found', 404)
}

async function routeTicket(
  database: PortalDatabase,
  options: PortalPluginOptions,
  mailer: PortalMailer,
  request: IncomingMessage,
  response: ServerResponse,
  user: Authenticated,
  ticketId: number,
  reply: boolean,
): Promise<void> {
  const current = ticket(database, ticketId)
  if (!isOperator(options, user))
    requireMember(database, Number(current.team_id), user.id)
  if (!reply && request.method === 'GET') {
    const replyRows = database.connection
      .prepare(
        'SELECT support_replies.*,users.name FROM support_replies JOIN users ON users.id=support_replies.user_id WHERE ticket_id=? ORDER BY created_at',
      )
      .all(ticketId) as RecordValue[]
    const replies = replyRows.map((row) => ({
      ...row,
      operator:
        options.supportOperatorUserId !== undefined &&
        Number(row.user_id) === options.supportOperatorUserId,
    }))
    send(response, 200, { ticket: current, replies })
    return
  }
  if (reply && request.method === 'POST') {
    const body = await readBody(request)
    const replyBody = text(body.body, 'body', 1, 10_000)
    const db = database.connection
    let replyId: number
    db.exec('BEGIN IMMEDIATE')
    try {
      const now = database.now()
      const result = db
        .prepare(
          'INSERT INTO support_replies(ticket_id,user_id,body,created_at) VALUES(?,?,?,?)',
        )
        .run(ticketId, user.id, replyBody, now)
      replyId = Number(result.lastInsertRowid)
      db.prepare('UPDATE support_tickets SET updated_at=? WHERE id=?').run(
        now,
        ticketId,
      )
      if (Number(current.created_by) !== user.id) {
        const recipient = db
          .prepare('SELECT email FROM users WHERE id=?')
          .get(Number(current.created_by)) as { email: string } | undefined
        if (recipient) {
          enqueueMail(
            database,
            recipient.email,
            `Reply: ${String(current.subject)}`,
            `Open ${portalOrigin(request, options)}/workspace/support?ticket=${ticketId}`,
            now,
          )
        }
      }
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    await deliverOutbox(database, mailer)
    send(response, 201, { id: replyId })
    return
  }
  throw new PortalError('Support endpoint not found', 404)
}

function billingHooks(database: PortalDatabase): BillingHooks {
  return {
    getOwner(request) {
      const user = authenticate(database, request)
      const url = new URL(request.url ?? '/', 'http://localhost')
      const requestedTeam = url.searchParams.get('teamId')
      const teamId = Number(requestedTeam)
      if (!requestedTeam || !Number.isSafeInteger(teamId) || teamId <= 0)
        throw new PortalError('teamId is required', 400)
      requireOwner(requireMember(database, teamId, user.id))
      const state = billingState(database, teamId)
      return {
        ...state,
        ownerEmail: user.email,
      }
    },
    applyEvent(event) {
      validateBillingEvent(event)
      const db = database.connection
      db.exec('BEGIN IMMEDIATE')
      try {
        const inserted = db
          .prepare(
            'INSERT OR IGNORE INTO billing_events(event_id,created_at) VALUES(?,?)',
          )
          .run(event.id, event.created)
        if (inserted.changes === 0) {
          db.exec('ROLLBACK')
          return { applied: false }
        }
        const current = db
          .prepare('SELECT * FROM billing_state WHERE team_id=?')
          .get(event.teamId) as RecordValue | undefined
        if (!current) throw new PortalError('Billing state not found', 404)
        if (event.created < Number(current.updated_at)) {
          db.exec('COMMIT')
          return { applied: false }
        }
        const existingCustomer = nullableString(current.customer_id)
        if (
          event.customerId &&
          existingCustomer &&
          event.customerId !== existingCustomer
        ) {
          throw new PortalError('Billing customer belongs to another team', 409)
        }
        if (event.customerId)
          assertCustomerAvailable(database, event.teamId, event.customerId)
        const customerId = event.customerId ?? existingCustomer
        db.prepare(
          'INSERT INTO billing_state(team_id,customer_id,subscription_id,plan,status,seat_limit,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(team_id) DO UPDATE SET customer_id=excluded.customer_id,subscription_id=excluded.subscription_id,plan=excluded.plan,status=excluded.status,seat_limit=excluded.seat_limit,updated_at=excluded.updated_at',
        ).run(
          event.teamId,
          customerId,
          event.subscriptionId,
          event.plan,
          event.status,
          event.seatLimit,
          event.created,
        )
        db.prepare('UPDATE teams SET seat_limit=? WHERE id=?').run(
          event.seatLimit,
          event.teamId,
        )
        db.exec('COMMIT')
        return { applied: true }
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    bindCustomer(teamId, customerId) {
      if (!Number.isSafeInteger(teamId) || teamId <= 0 || !customerId) {
        throw new PortalError('Invalid billing customer binding', 400)
      }
      const db = database.connection
      db.exec('BEGIN IMMEDIATE')
      try {
        assertCustomerAvailable(database, teamId, customerId)
        const current = db
          .prepare('SELECT customer_id FROM billing_state WHERE team_id=?')
          .get(teamId) as { customer_id: string | null } | undefined
        if (!current) throw new PortalError('Billing state not found', 404)
        if (current.customer_id && current.customer_id !== customerId) {
          throw new PortalError('Billing customer cannot be replaced', 409)
        }
        db.prepare(
          'UPDATE billing_state SET customer_id=? WHERE team_id=?',
        ).run(customerId, teamId)
        db.exec('COMMIT')
        return customerId
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
  }
}

function assertCustomerAvailable(
  database: PortalDatabase,
  teamId: number,
  customerId: string,
): void {
  const owner = database.connection
    .prepare('SELECT team_id FROM billing_state WHERE customer_id=?')
    .get(customerId) as { team_id: number } | undefined
  if (owner && owner.team_id !== teamId) {
    throw new PortalError('Billing customer belongs to another team', 409)
  }
}

function validateBillingEvent(event: BillingEvent): void {
  const expected = seatLimit(event.plan)
  if (event.seatLimit !== expected)
    throw new PortalError(
      `Seat limit for ${event.plan} must be ${expected}`,
      400,
    )
  if (
    !Number.isSafeInteger(event.teamId) ||
    event.teamId <= 0 ||
    !event.id ||
    event.id.length > 200 ||
    !event.status ||
    event.status.length > 100 ||
    !Number.isSafeInteger(event.created) ||
    event.created < 0 ||
    (event.customerId !== null && !event.customerId) ||
    (event.subscriptionId !== null && !event.subscriptionId)
  ) {
    throw new PortalError('Invalid billing event', 400)
  }
}

function billingState(
  database: PortalDatabase,
  teamId: number,
): Omit<PortalBillingContext, 'ownerEmail'> {
  const row = database.connection
    .prepare(
      'SELECT billing_state.*,teams.owner_id FROM billing_state JOIN teams ON teams.id=billing_state.team_id WHERE team_id=?',
    )
    .get(teamId) as RecordValue | undefined
  if (!row) throw new PortalError('Billing state not found', 404)
  return {
    teamId,
    customerId: nullableString(row.customer_id),
    subscriptionId: nullableString(row.subscription_id),
    plan: row.plan as Plan,
    status: String(row.status),
    seatLimit: Number(row.seat_limit),
  }
}

function createTeam(
  database: PortalDatabase,
  ownerId: number,
  name: string,
  transaction = true,
): number {
  const db = database.connection
  if (transaction) db.exec('BEGIN IMMEDIATE')
  try {
    const result = db
      .prepare(
        'INSERT INTO teams(name,owner_id,seat_limit,created_at) VALUES(?,?,1,?)',
      )
      .run(name, ownerId, database.now())
    const teamId = Number(result.lastInsertRowid)
    db.prepare(
      'INSERT INTO team_members(team_id,user_id,role) VALUES(?,?,?)',
    ).run(teamId, ownerId, 'owner')
    db.prepare(
      "INSERT INTO billing_state(team_id,plan,status,seat_limit,updated_at) VALUES(?,'solo','active',1,0)",
    ).run(teamId)
    if (transaction) db.exec('COMMIT')
    return teamId
  } catch (error) {
    if (transaction) db.exec('ROLLBACK')
    throw error
  }
}

function createInvitation(
  database: PortalDatabase,
  teamId: number,
  inviter: number,
  email: string,
) {
  const db = database.connection
  db.exec('BEGIN IMMEDIATE')
  try {
    const team = teamRow(database, teamId)
    const now = database.now()
    if (
      db
        .prepare(
          'SELECT 1 FROM team_members JOIN users ON user_id=users.id WHERE team_id=? AND users.email=?',
        )
        .get(teamId, email)
    )
      throw new PortalError('This email already belongs to a team member', 409)
    if (
      db
        .prepare(
          'SELECT 1 FROM invitations WHERE team_id=? AND email=? AND expires_at>?',
        )
        .get(teamId, email, now)
    )
      throw new PortalError('This email already has a pending invitation', 409)
    const used = Number(
      (
        database.connection
          .prepare('SELECT COUNT(*) AS count FROM team_members WHERE team_id=?')
          .get(teamId) as { count: number }
      ).count,
    )
    const pending = Number(
      (
        database.connection
          .prepare(
            'SELECT COUNT(*) AS count FROM invitations WHERE team_id=? AND expires_at>?',
          )
          .get(teamId, now) as { count: number }
      ).count,
    )
    if (used + pending >= team.seat_limit)
      throw new PortalError('Team seat limit reached', 409)
    const token = opaqueToken()
    const expiresAt = now + invitationLifetime
    const result = database.connection
      .prepare(
        'INSERT INTO invitations(team_id,email,token_hash,invited_by,expires_at,created_at) VALUES(?,?,?,?,?,?)',
      )
      .run(teamId, email, tokenHash(token), inviter, expiresAt, now)
    db.exec('COMMIT')
    return {
      id: Number(result.lastInsertRowid),
      email,
      acceptToken: token,
      expiresAt,
    }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function acceptInvitation(
  database: PortalDatabase,
  user: Authenticated,
  token: string,
) {
  const db = database.connection
  db.exec('BEGIN IMMEDIATE')
  try {
    const invite = database.connection
      .prepare('SELECT * FROM invitations WHERE token_hash=?')
      .get(tokenHash(token)) as RecordValue | undefined
    if (!invite || Number(invite.expires_at) <= database.now())
      throw new PortalError('Invitation is invalid or expired', 404)
    if (String(invite.email) !== user.email)
      throw new PortalError('Invitation belongs to another account', 403)
    const teamId = Number(invite.team_id)
    if (
      !db.prepare('SELECT 1 FROM invitations WHERE id=?').get(Number(invite.id))
    )
      throw new PortalError('Invitation is invalid or expired', 404)
    const team = teamRow(database, teamId)
    const used = Number(
      (
        database.connection
          .prepare('SELECT COUNT(*) AS count FROM team_members WHERE team_id=?')
          .get(teamId) as { count: number }
      ).count,
    )
    if (used >= team.seat_limit)
      throw new PortalError('Team seat limit reached', 409)
    db.prepare(
      "INSERT OR IGNORE INTO team_members(team_id,user_id,role) VALUES(?,?,'member')",
    ).run(teamId, user.id)
    database.connection
      .prepare('DELETE FROM invitations WHERE id=?')
      .run(Number(invite.id))
    const detail = teamDetail(database, teamId, user.id)
    db.exec('COMMIT')
    return detail
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function createAuthToken(
  database: PortalDatabase,
  userId: number,
  purpose: 'signin' | 'password_reset',
  browserHash: string | null,
  lifetime: number,
): string {
  const token = opaqueToken()
  database.connection
    .prepare(
      'DELETE FROM auth_tokens WHERE expires_at<=? OR used_at IS NOT NULL',
    )
    .run(database.now())
  database.connection
    .prepare(
      'INSERT INTO auth_tokens(token_hash,purpose,user_id,browser_hash,expires_at) VALUES(?,?,?,?,?)',
    )
    .run(
      tokenHash(token),
      purpose,
      userId,
      browserHash,
      database.now() + lifetime,
    )
  return token
}

function consumeAuthToken(
  database: PortalDatabase,
  token: string,
  purpose: 'signin' | 'password_reset',
  browserHash: string | null,
): number {
  const hash = tokenHash(token)
  const row = database.connection
    .prepare(
      'SELECT user_id,browser_hash FROM auth_tokens WHERE token_hash=? AND purpose=? AND used_at IS NULL AND expires_at>?',
    )
    .get(hash, purpose, database.now()) as
    { user_id: number; browser_hash: string | null } | undefined
  if (!row || row.browser_hash !== browserHash)
    throw new PortalError('Authentication link is invalid or expired', 403)
  const changed = database.connection
    .prepare(
      'UPDATE auth_tokens SET used_at=? WHERE token_hash=? AND used_at IS NULL',
    )
    .run(database.now(), hash)
  if (changed.changes !== 1)
    throw new PortalError('Authentication link was already used', 409)
  return row.user_id
}

function deleteAuthToken(database: PortalDatabase, token: string): void {
  database.connection
    .prepare('DELETE FROM auth_tokens WHERE token_hash=?')
    .run(tokenHash(token))
}

function portalReturn(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/workspace/'))
    return '/workspace/dashboard'
  const url = new URL(value, 'http://localhost')
  if (
    url.origin !== 'http://localhost' ||
    ![
      '/workspace/plans',
      '/workspace/invite',
      '/workspace/account',
      '/workspace/dashboard',
      '/workspace/team',
      '/workspace/support',
    ].includes(url.pathname)
  )
    return '/workspace/dashboard'
  return url.pathname + url.search
}

function startOidc(
  database: PortalDatabase,
  options: PortalPluginOptions,
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
) {
  const config = options.oidc
  if (!config) throw new PortalError('Shared sign-in is not configured', 503)
  const state = opaqueToken()
  const verifier = opaqueToken()
  const nonce = opaqueToken()
  const browser = browserBinding(response, request, options)
  const user = authenticateOptional(database, request)
  const session = user ? sessionToken(request) : undefined
  const db = database.connection
  db.prepare('DELETE FROM oidc_states WHERE expires_at<=?').run(database.now())
  db.prepare(
    'INSERT INTO oidc_states(state_hash,verifier,nonce,browser_hash,user_id,return_to,session_hash,expires_at) VALUES(?,?,?,?,?,?,?,?)',
  ).run(
    tokenHash(state),
    verifier,
    nonce,
    tokenHash(browser),
    user?.id ?? null,
    portalReturn(url.searchParams.get('returnTo')),
    session ? tokenHash(session) : null,
    database.now() + signInLifetime,
  )
  const authorization = new URL(config.authorizationUrl)
  for (const [key, value] of Object.entries({
    response_type: 'code',
    client_id: config.clientId,
    redirect_uri:
      portalOrigin(request, options) + '/api/workspace/auth/oidc/callback',
    scope: 'openid email profile',
    code_challenge_method: 'S256',
    code_challenge: tokenHash(verifier),
    state,
    nonce,
  }))
    authorization.searchParams.set(key, value)
  response.writeHead(302, {
    Location: authorization.toString(),
    'Cache-Control': 'no-store',
  })
  response.end()
}

async function completeOidc(
  database: PortalDatabase,
  options: PortalPluginOptions,
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
) {
  const config = options.oidc
  if (!config) throw new PortalError('Shared sign-in is not configured', 503)
  const browser = cookieValue(request, 'freeflow_auth_browser')
  if (!browser)
    throw new PortalError('Shared sign-in browser binding is missing', 403)
  const state = text(url.searchParams.get('state'), 'state', 20, 200)
  const code = text(url.searchParams.get('code'), 'code', 1, 2000)
  const stored = database.connection
    .prepare(
      'DELETE FROM oidc_states WHERE state_hash=? AND browser_hash=? AND expires_at>? RETURNING verifier,nonce,user_id,return_to,session_hash',
    )
    .get(tokenHash(state), tokenHash(browser), database.now()) as
    | {
        verifier: string
        nonce: string
        user_id: number | null
        return_to: string
        session_hash: string | null
      }
    | undefined
  if (!stored)
    throw new PortalError('Shared sign-in state is invalid or expired', 403)
  const exchange = await fetch(config.tokenUrl, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri:
        portalOrigin(request, options) + '/api/workspace/auth/oidc/callback',
      code_verifier: stored.verifier,
    }),
  })
  const payload: unknown = await exchange.json()
  if (
    !exchange.ok ||
    !isRecord(payload) ||
    typeof payload.id_token !== 'string'
  )
    throw new PortalError(
      'Shared identity provider did not return an ID token',
      502,
    )
  let identity: ReturnType<typeof oidcIdentity>
  try {
    identity = oidcIdentity(
      payload.id_token,
      config,
      stored.nonce,
      database.now(),
    )
  } catch {
    throw new PortalError('Shared identity token is invalid', 403)
  }
  if (
    stored.user_id !== null &&
    !database.connection
      .prepare(
        'SELECT 1 FROM sessions WHERE token_hash=? AND user_id=? AND expires_at>?',
      )
      .get(stored.session_hash, stored.user_id, database.now())
  )
    throw new PortalError('Sign in again before linking your identity', 403)
  const userId = identityUser(
    database,
    config.issuer,
    stored.user_id,
    identity.subject,
    emailValue(identity.email),
    text(identity.name, 'name', 1, 120),
  )
  issueSession(database, response, userId, request, options)
  response.writeHead(302, {
    Location: stored.return_to,
    'Cache-Control': 'no-store',
  })
  response.end()
}

function githubConfiguration(options: PortalPluginOptions) {
  if (!options.github) return undefined
  return {
    clientId: options.github.clientId,
    clientSecret: options.github.clientSecret,
    authorizeUrl: configuredUrl(
      options.github.authorizeUrl,
      deploymentDefaults.githubAuthorizeUrl,
      'GitHub authorization URL',
    ),
    tokenUrl: configuredUrl(
      options.github.tokenUrl,
      deploymentDefaults.githubTokenUrl,
      'GitHub token URL',
    ),
    apiUrl: configuredUrl(
      options.github.apiUrl,
      deploymentDefaults.githubApiUrl,
      'GitHub API URL',
    ),
  }
}

function startGithub(
  database: PortalDatabase,
  options: PortalPluginOptions,
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
): void {
  const github = githubConfiguration(options)
  if (!github) throw new PortalError('GitHub sign-in is not configured', 503)
  const state = opaqueToken()
  const verifier = opaqueToken()
  const browser = browserBinding(response, request, options)
  const current = authenticateOptional(database, request)
  database.connection
    .prepare('DELETE FROM oauth_states WHERE expires_at<=?')
    .run(database.now())
  const returnTo = url.searchParams.get('returnTo')
  const safeReturn = returnTo
    ? portalReturn(returnTo)
    : `${portalOrigin(request, options)}/workspace/account?oauth=success`
  database.connection
    .prepare(
      'INSERT INTO oauth_states(state_hash,verifier,browser_hash,user_id,return_to,expires_at) VALUES(?,?,?,?,?,?)',
    )
    .run(
      tokenHash(state),
      verifier,
      tokenHash(browser),
      current?.id ?? null,
      safeReturn,
      database.now() + signInLifetime,
    )
  const redirectUri = `${portalOrigin(request, options)}/api/workspace/auth/github/callback`
  const authorization = new URL(github.authorizeUrl)
  authorization.searchParams.set('client_id', github.clientId)
  authorization.searchParams.set('redirect_uri', redirectUri)
  authorization.searchParams.set('scope', 'read:user user:email')
  authorization.searchParams.set('state', state)
  authorization.searchParams.set('code_challenge', tokenHash(verifier))
  authorization.searchParams.set('code_challenge_method', 'S256')
  response.writeHead(302, { Location: authorization.toString() })
  response.end()
}

async function completeGithub(
  database: PortalDatabase,
  options: PortalPluginOptions,
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
): Promise<void> {
  const github = githubConfiguration(options)
  if (!github) throw new PortalError('GitHub sign-in is not configured', 503)
  const state = text(url.searchParams.get('state'), 'state', 20, 200)
  const code = text(url.searchParams.get('code'), 'code', 1, 500)
  const browser = cookieValue(request, 'freeflow_auth_browser')
  const stored = database.connection
    .prepare(
      'SELECT verifier,browser_hash,user_id,return_to FROM oauth_states WHERE state_hash=? AND expires_at>?',
    )
    .get(tokenHash(state), database.now()) as
    | {
        verifier: string
        browser_hash: string
        user_id: number | null
        return_to: string | null
      }
    | undefined
  database.connection
    .prepare('DELETE FROM oauth_states WHERE state_hash=?')
    .run(tokenHash(state))
  if (!stored || !browser || stored.browser_hash !== tokenHash(browser))
    throw new PortalError(
      'GitHub authorization state is invalid or expired',
      403,
    )
  const redirectUri = `${portalOrigin(request, options)}/api/workspace/auth/github/callback`
  const tokenResponse = await fetch(github.tokenUrl, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({
      client_id: github.clientId,
      client_secret: github.clientSecret,
      code,
      redirect_uri: redirectUri,
      code_verifier: stored.verifier,
    }),
  })
  const tokenPayload = (await tokenResponse.json()) as RecordValue
  if (!tokenResponse.ok || typeof tokenPayload.access_token !== 'string')
    throw new PortalError('GitHub authorization failed', 502)
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${tokenPayload.access_token}`,
    'User-Agent': 'Freeflow-Workspace',
  }
  const [profileResponse, emailsResponse] = await Promise.all([
    fetch(`${github.apiUrl}/user`, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    }),
    fetch(`${github.apiUrl}/user/emails`, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    }),
  ])
  const profile = (await profileResponse.json()) as RecordValue
  const emails = (await emailsResponse.json()) as unknown
  if (!profileResponse.ok || !emailsResponse.ok || !Array.isArray(emails))
    throw new PortalError('GitHub profile lookup failed', 502)
  const primary = emails.find(
    (value): value is RecordValue =>
      isRecord(value) &&
      value.primary === true &&
      value.verified === true &&
      typeof value.email === 'string',
  )
  if (!primary || typeof profile.id !== 'number')
    throw new PortalError('GitHub requires a verified primary email', 403)
  const email = emailValue(primary.email)
  const subject = String(profile.id)
  const userId = identityUser(
    database,
    'github',
    stored.user_id,
    subject,
    email,
    typeof profile.name === 'string' && profile.name.trim()
      ? profile.name.trim()
      : text(profile.login, 'GitHub login', 1, 120),
  )
  issueSession(database, response, userId, request, options)
  response.writeHead(302, {
    Location:
      stored.return_to ??
      `${portalOrigin(request, options)}/workspace/account?oauth=success`,
  })
  response.end()
}

function identityUser(
  database: PortalDatabase,
  issuer: string,
  initiatingUserId: number | null,
  subject: string,
  email: string,
  name: string,
): number {
  const identity = database.connection
    .prepare(
      'SELECT user_id FROM oauth_identities WHERE provider=? AND provider_subject=?',
    )
    .get(issuer, subject) as { user_id: number } | undefined
  if (identity) {
    if (initiatingUserId && initiatingUserId !== identity.user_id)
      throw new PortalError('Identity belongs to another account', 409)
    return identity.user_id
  }
  const existing = database.connection
    .prepare('SELECT id FROM users WHERE email=?')
    .get(email) as { id: number } | undefined
  if (existing && initiatingUserId !== existing.id) {
    throw new PortalError(
      'Sign in to your existing account before linking this identity',
      409,
    )
  }
  const db = database.connection
  db.exec('BEGIN IMMEDIATE')
  try {
    let userId = initiatingUserId ?? existing?.id
    if (!userId) {
      const created = db
        .prepare(
          "INSERT INTO users(email,name,password_hash,created_at) VALUES(?,?,'oauth-only',?)",
        )
        .run(email, name, database.now())
      userId = Number(created.lastInsertRowid)
      createTeam(database, userId, `${name}'s team`, false)
    }
    db.prepare(
      'INSERT INTO oauth_identities(provider,provider_subject,user_id) VALUES(?,?,?)',
    ).run(issuer, subject, userId)
    db.exec('COMMIT')
    return userId
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function browserBinding(
  response: ServerResponse,
  request: IncomingMessage,
  options: PortalPluginOptions,
): string {
  const existing = cookieValue(request, 'freeflow_auth_browser')
  if (existing) return existing
  const token = opaqueToken()
  appendCookie(
    response,
    cookieFor('freeflow_auth_browser', token, request, options, 15 * 60, 'Lax'),
  )
  return token
}

function issueSession(
  database: PortalDatabase,
  response: ServerResponse,
  userId: number,
  request: IncomingMessage,
  options: PortalPluginOptions,
): void {
  const token = opaqueToken()
  database.connection
    .prepare('DELETE FROM sessions WHERE expires_at<=?')
    .run(database.now())
  database.connection
    .prepare(
      'INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)',
    )
    .run(tokenHash(token), userId, database.now() + sessionLifetime)
  response.setHeader(
    'Set-Cookie',
    cookie(token, request, options, Math.floor(sessionLifetime / 1000)),
  )
}

function authenticate(
  database: PortalDatabase,
  request: IncomingMessage,
): Authenticated {
  const token = sessionToken(request)
  if (!token) throw new PortalError('Authentication required', 401)
  const user = database.connection
    .prepare(
      'SELECT users.id,users.email,users.name FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token_hash=? AND sessions.expires_at>?',
    )
    .get(tokenHash(token), database.now()) as Authenticated | undefined
  if (!user) throw new PortalError('Session expired', 401)
  return user
}

function authenticateOptional(
  database: PortalDatabase,
  request: IncomingMessage,
): Authenticated | undefined {
  const token = sessionToken(request)
  if (!token) return undefined
  return database.connection
    .prepare(
      'SELECT users.id,users.email,users.name FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.token_hash=? AND sessions.expires_at>?',
    )
    .get(tokenHash(token), database.now()) as Authenticated | undefined
}

function account(
  database: PortalDatabase,
  options: PortalPluginOptions,
  userId: number,
) {
  const user = database.connection
    .prepare('SELECT id,email,name,created_at FROM users WHERE id=?')
    .get(userId) as RecordValue
  return {
    user: {
      ...user,
      operator:
        options.supportOperatorUserId !== undefined &&
        options.supportOperatorUserId === userId,
    },
    ...(options.oidc
      ? {
          sharedIdentity: {
            linked: Boolean(
              database.connection
                .prepare(
                  'SELECT 1 FROM oauth_identities WHERE user_id=? AND provider=?',
                )
                .get(userId, options.oidc.issuer),
            ),
          },
        }
      : {}),
    organizations: organizations(database, userId),
  }
}

function organizations(database: PortalDatabase, userId: number) {
  return database.connection
    .prepare(
      'SELECT teams.id,teams.name,teams.owner_id AS ownerId,teams.seat_limit AS seatLimit,team_members.role,billing_state.plan,billing_state.status,billing_state.customer_id AS customerId,billing_state.subscription_id AS subscriptionId FROM teams JOIN team_members ON team_members.team_id=teams.id JOIN billing_state ON billing_state.team_id=teams.id WHERE team_members.user_id=? ORDER BY teams.id',
    )
    .all(userId)
}

function teamDetail(database: PortalDatabase, teamId: number, userId: number) {
  const team = teamRow(database, teamId)
  const membership = requireMember(database, teamId, userId)
  return {
    organization: organization(database, team, membership.role),
    members: members(database, teamId),
  }
}

function organization(database: PortalDatabase, team: TeamRow, role: string) {
  const billing = database.connection
    .prepare(
      'SELECT plan,status,customer_id AS customerId,subscription_id AS subscriptionId FROM billing_state WHERE team_id=?',
    )
    .get(team.id) as RecordValue
  return {
    id: team.id,
    name: team.name,
    ownerId: team.owner_id,
    seatLimit: team.seat_limit,
    role,
    ...billing,
  }
}

function teamRow(database: PortalDatabase, teamId: number): TeamRow {
  const team = database.connection
    .prepare('SELECT * FROM teams WHERE id=?')
    .get(teamId) as TeamRow | undefined
  if (!team) throw new PortalError('Organization not found', 404)
  return team
}

function assertTeamCanDelete(database: PortalDatabase, teamId: number): void {
  const memberCount = Number(
    (
      database.connection
        .prepare('SELECT COUNT(*) AS count FROM team_members WHERE team_id=?')
        .get(teamId) as { count: number }
    ).count,
  )
  if (memberCount > 1) {
    throw new PortalError(
      'Remove all other organization members before deleting the account',
      409,
    )
  }
  const billing = database.connection
    .prepare('SELECT subscription_id,status FROM billing_state WHERE team_id=?')
    .get(teamId) as
    { subscription_id: string | null; status: string } | undefined
  if (
    billing?.subscription_id &&
    !['canceled', 'inactive', 'incomplete_expired'].includes(billing.status)
  ) {
    throw new PortalError(
      'Cancel the active subscription before deleting the account',
      409,
    )
  }
}

function members(database: PortalDatabase, teamId: number) {
  return database.connection
    .prepare(
      'SELECT users.id,users.email,users.name,team_members.role FROM team_members JOIN users ON users.id=team_members.user_id WHERE team_id=? ORDER BY users.id',
    )
    .all(teamId)
}

function invitations(database: PortalDatabase, teamId: number) {
  return database.connection
    .prepare(
      'SELECT id,email,expires_at AS expiresAt,created_at AS createdAt FROM invitations WHERE team_id=? AND expires_at>? ORDER BY id',
    )
    .all(teamId, database.now())
}

function requireMember(
  database: PortalDatabase,
  teamId: number,
  userId: number,
) {
  const membership = database.connection
    .prepare('SELECT role FROM team_members WHERE team_id=? AND user_id=?')
    .get(teamId, userId) as { role: string } | undefined
  if (!membership) throw new PortalError('Organization access denied', 403)
  return membership
}

function requireOwner(membership: { role: string }): void {
  if (membership.role !== 'owner')
    throw new PortalError('Owner access required', 403)
}

function ticket(database: PortalDatabase, ticketId: number): RecordValue {
  const current = database.connection
    .prepare('SELECT * FROM support_tickets WHERE id=?')
    .get(ticketId) as RecordValue | undefined
  if (!current) throw new PortalError('Support request not found', 404)
  return current
}

function isOperator(
  options: PortalPluginOptions,
  user: Authenticated,
): boolean {
  return (
    options.supportOperatorUserId !== undefined &&
    options.supportOperatorUserId === user.id
  )
}

function seatLimit(plan: Plan): number {
  return seatsFor(plan)
}

function githubUrl(value: unknown, kind: string): string | null {
  if (kind !== 'priority_issue') return null
  const url = text(value, 'githubIssueUrl', 1, 500)
  if (!/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/\d+$/.test(url))
    throw new PortalError('githubIssueUrl must link to a GitHub issue', 400)
  return url
}

function emailValue(value: unknown): string {
  const email = text(value, 'email', 3, 320).trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new PortalError('Email is invalid', 400)
  return email
}

function text(
  value: unknown,
  name: string,
  minimum: number,
  maximum: number,
): string {
  if (
    typeof value !== 'string' ||
    value.trim().length < minimum ||
    value.length > maximum
  )
    throw new PortalError(`${name} is invalid`, 400)
  return value.trim()
}

function integer(
  value: unknown,
  name: string,
  minimum: number,
  maximum: number,
): number {
  if (
    !Number.isInteger(value) ||
    Number(value) < minimum ||
    Number(value) > maximum
  )
    throw new PortalError(`${name} is invalid`, 400)
  return Number(value)
}

function enumValue(
  value: unknown,
  choices: readonly string[],
  name: string,
): string {
  if (typeof value !== 'string' || !choices.includes(value))
    throw new PortalError(`${name} is invalid`, 400)
  return value
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

async function readBody(request: IncomingMessage): Promise<RecordValue> {
  const value = await readJsonBody(request, maximumRequestBytes)
  if (!isRecord(value))
    throw new PortalError('Request body must be a JSON object', 400)
  return value
}

function isWrite(request: IncomingMessage): boolean {
  return !['GET', 'HEAD', 'OPTIONS'].includes(request.method ?? '')
}

function assertSameOrigin(
  request: IncomingMessage,
  options: PortalPluginOptions,
): void {
  const origin = request.headers.origin
  if (!origin || origin !== portalOrigin(request, options))
    throw new PortalError('Same-origin request required', 403)
}

function sessionToken(request: IncomingMessage): string | undefined {
  return cookieValue(request, sessionCookie)
}

function cookieValue(
  request: IncomingMessage,
  cookieName: string,
): string | undefined {
  const cookies = String(request.headers.cookie ?? '').split(';')
  for (const cookieValue of cookies) {
    const [name, value] = cookieValue.trim().split('=', 2)
    if (name === cookieName && value) return value
  }
  return undefined
}

function cookie(
  token: string,
  request: IncomingMessage,
  options: PortalPluginOptions,
  maxAge: number,
): string {
  return cookieFor(sessionCookie, token, request, options, maxAge, 'Strict')
}

function cookieFor(
  name: string,
  token: string,
  request: IncomingMessage,
  options: PortalPluginOptions,
  maxAge: number,
  sameSite: 'Strict' | 'Lax',
): string {
  const secure = portalOrigin(request, options).startsWith('https://')
    ? '; Secure'
    : ''
  return `${name}=${token}; HttpOnly; SameSite=${sameSite}; Path=/; Max-Age=${maxAge}${secure}`
}

function appendCookie(response: ServerResponse, value: string): void {
  const current = response.getHeader('Set-Cookie')
  const values = Array.isArray(current)
    ? current.map(String)
    : current
      ? [String(current)]
      : []
  response.setHeader('Set-Cookie', [...values, value])
}

function clearSession(
  response: ServerResponse,
  request: IncomingMessage,
  options: PortalPluginOptions,
): void {
  response.setHeader('Set-Cookie', cookie('', request, options, 0))
}

function portalOrigin(
  request: IncomingMessage,
  options: PortalPluginOptions,
): string {
  const configured = options.publicUrl ?? process.env.FREEFLOW_PUBLIC_URL
  if (configured) {
    try {
      return new URL(configured).origin
    } catch {
      throw new PortalError('FREEFLOW_PUBLIC_URL is invalid', 500)
    }
  }
  const host = request.headers.host
  if (!host) throw new PortalError('Request host is required', 400)
  const scheme = (request.socket as { encrypted?: boolean }).encrypted
    ? 'https'
    : 'http'
  return `${scheme}://${host}`
}

function clientAddress(request: IncomingMessage): string {
  return request.socket.remoteAddress ?? 'local'
}

function enqueueMail(
  database: PortalDatabase,
  recipient: string,
  subject: string,
  body: string,
  createdAt: number,
): void {
  database.connection
    .prepare(
      'INSERT INTO mail_outbox(recipient,subject,body,created_at) VALUES(?,?,?,?)',
    )
    .run(recipient, subject, body, createdAt)
}

async function deliverOutbox(
  database: PortalDatabase,
  mailer: PortalMailer,
): Promise<void> {
  const pending = database.connection
    .prepare(
      'SELECT id,recipient,subject,body,attempts FROM mail_outbox WHERE sent_at IS NULL AND attempts < 3 ORDER BY id LIMIT 10',
    )
    .all() as Array<{
    id: number
    recipient: string
    subject: string
    body: string
    attempts: number
  }>
  for (const row of pending) {
    try {
      await mailer.send({
        to: row.recipient,
        subject: row.subject,
        text: row.body,
      })
      database.connection
        .prepare(
          'UPDATE mail_outbox SET sent_at=?,attempts=attempts+1,last_error=NULL WHERE id=?',
        )
        .run(database.now(), row.id)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      console.error(`Outbox mail delivery failed (#${row.id}):`, error)
      database.connection
        .prepare(
          'UPDATE mail_outbox SET attempts=attempts+1,last_error=? WHERE id=?',
        )
        .run(message, row.id)
    }
  }
}

function send(response: ServerResponse, status: number, value: unknown): void {
  sendJson(response, status, value)
}
