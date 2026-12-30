import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { afterEach, expect, it, vi } from 'vitest'
import { PortalDatabase } from '../server/database'
import { createBenefitsHandler, type BenefitAccess } from './server'

const now = Date.UTC(2026, 11, 3, 10, 0)
const databases: PortalDatabase[] = []

afterEach(() => {
  databases.splice(0).forEach((database) => database.close())
  vi.restoreAllMocks()
})

function fixture(plan: 'solo' | 'pair' | 'team' = 'team') {
  const portal = new PortalDatabase({
    dataDirectory: ':memory:',
    now: () => now,
  })
  databases.push(portal)
  const db = portal.connection
  db.prepare(
    'INSERT INTO users(id,email,name,password_hash,created_at) VALUES(1,?,?,?,?)',
  ).run('member@example.test', 'Member', 'hash', now)
  db.prepare(
    'INSERT INTO users(id,email,name,password_hash,created_at) VALUES(2,?,?,?,?)',
  ).run('operator@example.test', 'Operator', 'hash', now)
  db.prepare(
    'INSERT INTO teams(id,name,owner_id,seat_limit,created_at) VALUES(11,?,?,?,?)',
  ).run('Team', 1, plan === 'team' ? 6 : plan === 'pair' ? 2 : 1, now)
  db.prepare(
    "INSERT INTO team_members(team_id,user_id,role) VALUES(11,1,'owner')",
  ).run()
  db.prepare(
    'INSERT INTO billing_state(team_id,plan,status,seat_limit,updated_at) VALUES(11,?,?,?,?)',
  ).run(plan, 'active', plan === 'team' ? 6 : plan === 'pair' ? 2 : 1, now)
  const access: BenefitAccess = {
    authenticate(request) {
      const id = Number(request.headers['x-test-user'])
      if (![1, 2].includes(id)) throw new Error('test user missing')
      return {
        id,
        email: id === 1 ? 'member@example.test' : 'operator@example.test',
        name: id === 1 ? 'Member' : 'Operator',
      }
    },
    requireMember(teamId, userId) {
      if (teamId !== 11 || userId !== 1)
        throw Object.assign(new Error('membership required'), { status: 403 })
      return { role: 'owner' }
    },
    requireOwner(teamId, userId) {
      if (teamId !== 11 || userId !== 1) throw new Error('owner required')
    },
    requireOperator(userId) {
      if (userId !== 2) throw new Error('operator required')
    },
  }
  return { db, access }
}

async function call(
  handle: ReturnType<typeof createBenefitsHandler>,
  path: string,
  method = 'GET',
  body: unknown = undefined,
  user = 1,
) {
  const incoming = Object.assign(
    Readable.from(
      body === undefined ? [] : [Buffer.from(JSON.stringify(body))],
    ),
    {
      method,
      url: `/api/workspace/${path}`,
      headers: { 'x-test-user': String(user) },
    },
  ) as unknown as IncomingMessage
  let status = 0
  let content = ''
  let headers: Record<string, string> = {}
  const response = {
    writeHead(code: number, value: Record<string, string>) {
      status = code
      headers = value
    },
    end(value = '') {
      content += value
    },
  } as unknown as ServerResponse
  expect(await handle(incoming, response, path)).toBe(true)
  return {
    status,
    headers,
    text: content,
    body: headers['Content-Type']?.startsWith('application/json')
      ? JSON.parse(content)
      : undefined,
  }
}

it('tracks operator time idempotently for any workspace configuration', async () => {
  const { db, access } = fixture()
  const handle = createBenefitsHandler(db, access, { now: () => now })
  expect(
    (await call(handle, 'benefits/organizations/11/summary')).body,
  ).toMatchObject({
    usedMinutes: 0,
    issueActionMode: 'manual',
  })
  const entry = {
    minutes: 25,
    note: 'Investigated edge routing',
    idempotencyKey: 'work-1',
  }
  expect(
    (await call(handle, 'benefits/organizations/11/ledger', 'POST', entry, 2))
      .body.applied,
  ).toBe(true)
  expect(
    (await call(handle, 'benefits/organizations/11/ledger', 'POST', entry, 2))
      .body.applied,
  ).toBe(false)
  const summary = await call(handle, 'benefits/organizations/11/summary')
  expect(summary.body).toMatchObject({ usedMinutes: 25 })
  expect(
    (await call(handle, 'benefits/organizations/11/ledger?month=2026-12')).body
      .entries,
  ).toHaveLength(1)
})

it('rejects malformed benefit payloads as client errors', async () => {
  const { db, access } = fixture()
  const handle = createBenefitsHandler(db, access, { now: () => now })
  const incoming = Object.assign(Readable.from(['{']), {
    method: 'POST',
    url: '/api/workspace/benefits/organizations/11/ledger',
    headers: { 'x-test-user': '2' },
  }) as unknown as IncomingMessage
  let status = 0
  const response = {
    writeHead(code: number) {
      status = code
    },
    end() {},
  } as unknown as ServerResponse
  await handle(incoming, response, 'benefits/organizations/11/ledger')
  expect(status).toBe(400)
})

it('allows one introduction request and creates a valid calendar after scheduling', async () => {
  const { db, access } = fixture('pair')
  const ticket = db
    .prepare(
      "INSERT INTO support_tickets(team_id,created_by,subject,body,kind,status,priority,created_at,updated_at) VALUES(11,1,'Meet us','Introduction','intro_call','open',0,?,?)",
    )
    .run(now, now)
  const handle = createBenefitsHandler(db, access, { now: () => now })
  const created = await call(
    handle,
    'benefits/organizations/11/intro',
    'POST',
    {
      ticketId: Number(ticket.lastInsertRowid),
    },
  )
  expect(created.status).toBe(201)
  expect(
    (await call(handle, 'benefits/organizations/11/intro', 'POST', {}, 1))
      .status,
  ).toBe(409)
  const introId = created.body.intro.id
  const startsAt = now + 86_400_000
  const scheduled = await call(
    handle,
    `benefits/operator/intro/${introId}`,
    'PATCH',
    {
      status: 'scheduled',
      startsAt,
      durationMinutes: 30,
      meetingUrl: 'https://meet.example.test/call',
    },
    2,
  )
  expect(scheduled.body.intro).toMatchObject({ status: 'scheduled', startsAt })
  const calendar = await call(handle, `benefits/intro/${introId}/calendar`)
  expect(calendar.headers['Content-Type']).toContain('text/calendar')
  expect(calendar.text).toContain('PRODID:-//Freeflow//Workspace//EN')
  expect(calendar.text).toContain('DTSTART:20261204T100000Z')
  expect(calendar.text).toContain('LOCATION:https://meet.example.test/call')
})

it('offers operator tools to every workspace and fulfills only explicit repository actions', async () => {
  const solo = fixture('solo')
  const soloHandle = createBenefitsHandler(solo.db, solo.access, {
    now: () => now,
  })
  expect(
    (await call(soloHandle, 'benefits/organizations/11/intro', 'POST', {}))
      .status,
  ).toBe(201)
  expect(
    (
      await call(
        soloHandle,
        'benefits/organizations/11/ledger',
        'POST',
        { minutes: 1, note: 'Operator work', idempotencyKey: 'solo-time' },
        2,
      )
    ).status,
  ).toBe(201)

  const configured = fixture('team')
  const issue = configured.db
    .prepare(
      "INSERT INTO support_tickets(team_id,created_by,subject,body,kind,github_issue_url,status,priority,created_at,updated_at) VALUES(11,1,'Issue','Please prioritize','priority_issue','https://github.com/acme/flow/issues/42','open',0,?,?)",
    )
    .run(now, now)
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ id: 501, number: 42 }))
    .mockResolvedValueOnce(Response.json([{ name: 'priority' }]))
  const handle = createBenefitsHandler(configured.db, configured.access, {
    now: () => now,
    fetch: request,
    githubRepository: 'acme/flow',
    githubToken: 'token-for-test',
  })
  const body = { action: 'prioritize', idempotencyKey: 'priority-42' }
  const first = await call(
    handle,
    `benefits/operator/priority/${issue.lastInsertRowid}`,
    'POST',
    body,
    2,
  )
  expect(first.body.fulfillment).toMatchObject({
    status: 'prioritized',
    githubIssueId: 501,
  })
  expect(request).toHaveBeenCalledTimes(2)
  expect(request.mock.calls[0][1]?.headers).toMatchObject({
    Authorization: 'Bearer token-for-test',
  })
  const repeat = await call(
    handle,
    `benefits/operator/priority/${issue.lastInsertRowid}`,
    'POST',
    body,
    2,
  )
  expect(repeat.body.applied).toBe(false)
  expect(request).toHaveBeenCalledTimes(2)
})

it('uses local manual fulfillment by default and enforces the configured repository', async () => {
  const { db, access } = fixture('pair')
  const issue = db
    .prepare(
      "INSERT INTO support_tickets(team_id,created_by,subject,body,kind,github_issue_url,status,priority,created_at,updated_at) VALUES(11,1,'Issue','Manual','priority_issue','https://github.com/acme/flow/issues/7','open',0,?,?)",
    )
    .run(now, now)
  const localFetch = vi.fn<typeof fetch>()
  const local = createBenefitsHandler(db, access, {
    now: () => now,
    fetch: localFetch,
  })
  const result = await call(
    local,
    `benefits/operator/priority/${issue.lastInsertRowid}`,
    'POST',
    {
      action: 'prioritize',
      idempotencyKey: 'manual-7',
    },
    2,
  )
  expect(result.body.fulfillment.status).toBe('manual')
  expect(localFetch).not.toHaveBeenCalled()

  const second = db
    .prepare(
      "INSERT INTO support_tickets(team_id,created_by,subject,body,kind,github_issue_url,status,priority,created_at,updated_at) VALUES(11,1,'Outside','Manual','priority_issue','https://github.com/other/project/issues/1','open',0,?,?)",
    )
    .run(now, now)
  const restricted = createBenefitsHandler(db, access, {
    now: () => now,
    githubRepository: 'acme/flow',
    fetch: localFetch,
  })
  expect(
    (
      await call(
        restricted,
        `benefits/operator/priority/${second.lastInsertRowid}`,
        'POST',
        {
          action: 'verify',
          idempotencyKey: 'outside',
        },
        2,
      )
    ).status,
  ).toBe(409)
})

it('upgrades a verified issue to prioritized without repeating a completed action', async () => {
  const { db, access } = fixture('team')
  const issue = db
    .prepare(
      "INSERT INTO support_tickets(team_id,created_by,subject,body,kind,github_issue_url,status,priority,created_at,updated_at) VALUES(11,1,'Issue','Upgrade','priority_issue','https://github.com/acme/flow/issues/8','open',0,?,?)",
    )
    .run(now, now)
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ id: 508, number: 8 }))
    .mockResolvedValueOnce(Response.json({ id: 508, number: 8 }))
    .mockResolvedValueOnce(Response.json([{ name: 'priority' }]))
  const handle = createBenefitsHandler(db, access, {
    now: () => now,
    fetch: request,
    githubRepository: 'acme/flow',
    githubToken: 'token-for-test',
  })
  const path = `benefits/operator/priority/${issue.lastInsertRowid}`
  expect(
    (
      await call(
        handle,
        path,
        'POST',
        { action: 'verify', idempotencyKey: 'verify-8' },
        2,
      )
    ).body.fulfillment.status,
  ).toBe('verified')
  expect(
    (
      await call(
        handle,
        path,
        'POST',
        { action: 'prioritize', idempotencyKey: 'priority-8' },
        2,
      )
    ).body.fulfillment.status,
  ).toBe('prioritized')
  const repeated = await call(
    handle,
    path,
    'POST',
    { action: 'prioritize', idempotencyKey: 'again-8' },
    2,
  )
  expect(repeated.body.applied).toBe(false)
  expect(request).toHaveBeenCalledTimes(3)
})
