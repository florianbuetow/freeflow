import type { IncomingMessage, ServerResponse } from 'node:http'
import type { DatabaseSync } from 'node:sqlite'
import { readJsonBody, sendJson } from '../../export/httpJson.js'
import { migrateBenefits } from './database.js'
import type {
  BenefitMember,
  BenefitSummary,
  BenefitUser,
  IntroCall,
  PriorityFulfillment,
  SupportLedgerEntry,
} from './types.js'

type Value = Record<string, unknown>

export interface BenefitAccess {
  authenticate: (request: IncomingMessage) => BenefitUser
  requireMember: (teamId: number, userId: number) => BenefitMember
  requireOwner: (teamId: number, userId: number) => void
  requireOperator: (userId: number) => void
}

export interface BenefitOptions {
  supportOperatorUserId?: number
  githubRepository?: string
  githubToken?: string
  githubPriorityLabel?: string
  now?: () => number
  fetch?: typeof fetch
}

export type BenefitHandler = (
  request: IncomingMessage,
  response: ServerResponse,
  path: string,
) => Promise<boolean>

class BenefitError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function createBenefitsHandler(
  database: DatabaseSync,
  access: BenefitAccess,
  options: BenefitOptions = {},
): BenefitHandler {
  migrateBenefits(database)
  const now = options.now ?? Date.now
  const request = options.fetch ?? fetch

  return async (incoming, response, path) => {
    if (!path.startsWith('benefits/')) return false
    try {
      const user = access.authenticate(incoming)
      const route = path.split('?')[0]
      const summary = /^benefits\/organizations\/(\d+)\/summary$/.exec(route)
      if (summary && incoming.method === 'GET') {
        const teamId = number(summary[1], 'team')
        access.requireMember(teamId, user.id)
        sendJson(
          response,
          200,
          benefitSummary(database, teamId, now(), options),
        )
        return true
      }

      const ledger = /^benefits\/organizations\/(\d+)\/ledger$/.exec(route)
      if (ledger) {
        const teamId = number(ledger[1], 'team')
        if (incoming.method === 'GET') {
          access.requireMember(teamId, user.id)
          const month = monthValue(
            new URL(incoming.url ?? '/', 'http://localhost').searchParams.get(
              'month',
            ),
            now(),
          )
          sendJson(response, 200, {
            month,
            entries: ledgerEntries(database, teamId, month),
          })
          return true
        }
        if (incoming.method === 'POST') {
          access.requireOperator(user.id)
          const body = await bodyValue(incoming)
          const channel =
            body.channel === undefined
              ? undefined
              : enumValue(body.channel, ['voice', 'video', 'email'], 'channel')
          const month = monthValue(optionalText(body.month), now())
          const key = text(body.idempotencyKey, 'idempotencyKey', 1, 200)
          const minutes = integer(body.minutes, 'minutes', 1, 1440)
          const note = text(body.note, 'note', 1, 2000)
          database.exec('BEGIN IMMEDIATE')
          let applied: boolean
          let entry: Value
          try {
            const result = database
              .prepare(
                'INSERT OR IGNORE INTO support_usage(team_id,month,minutes,note,operator_id,idempotency_key,created_at) VALUES(?,?,?,?,?,?,?)',
              )
              .run(teamId, month, minutes, note, user.id, key, now())
            applied = result.changes === 1
            if (applied && channel) {
              database
                .prepare(
                  'INSERT INTO support_usage_delivery(entry_id,channel) VALUES(?,?)',
                )
                .run(result.lastInsertRowid, channel)
            }
            entry = database
              .prepare(
                'SELECT support_usage.*, channel FROM support_usage LEFT JOIN support_usage_delivery ON entry_id=support_usage.id WHERE team_id=? AND idempotency_key=?',
              )
              .get(teamId, key) as Value
            database.exec('COMMIT')
          } catch (error) {
            database.exec('ROLLBACK')
            throw error
          }
          sendJson(response, applied ? 201 : 200, {
            applied,
            entry: ledgerEntry(entry),
            summary: benefitSummary(database, teamId, now(), options),
          })
          return true
        }
        throw new BenefitError(405, 'Ledger supports GET and POST')
      }

      const intro = /^benefits\/organizations\/(\d+)\/intro$/.exec(route)
      if (intro) {
        const teamId = number(intro[1], 'team')
        access.requireMember(teamId, user.id)
        if (incoming.method === 'GET') {
          sendJson(response, 200, { intro: introCall(database, teamId) })
          return true
        }
        if (incoming.method === 'POST') {
          const body = await bodyValue(incoming)
          const ticketId = optionalInteger(body.ticketId, 'ticketId')
          if (ticketId !== null)
            requireTicket(database, ticketId, teamId, 'intro_call')
          try {
            database
              .prepare(
                "INSERT INTO intro_calls(team_id,ticket_id,requested_by,status,created_at,updated_at) VALUES(?,?,?,'requested',?,?)",
              )
              .run(teamId, ticketId, user.id, now(), now())
          } catch (error) {
            if (String(error).includes('UNIQUE'))
              throw new BenefitError(
                409,
                'Introduction call was already requested',
              )
            throw error
          }
          sendJson(response, 201, { intro: introCall(database, teamId) })
          return true
        }
        throw new BenefitError(405, 'Introduction call supports GET and POST')
      }

      const calendar = /^benefits\/intro\/(\d+)\/calendar$/.exec(route)
      if (calendar && incoming.method === 'GET') {
        const current = introCallById(
          database,
          number(calendar[1], 'intro call'),
        )
        access.requireMember(current.teamId, user.id)
        if (
          current.status !== 'scheduled' ||
          current.startsAt === null ||
          current.durationMinutes === null ||
          current.meetingUrl === null
        )
          throw new BenefitError(409, 'Introduction call is not scheduled')
        response.writeHead(200, {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': `attachment; filename="freeflow-introduction-${current.id}.ics"`,
        })
        response.end(calendarFile(current))
        return true
      }

      const schedule = /^benefits\/operator\/intro\/(\d+)$/.exec(route)
      if (schedule && incoming.method === 'PATCH') {
        access.requireOperator(user.id)
        const id = number(schedule[1], 'intro call')
        introCallById(database, id)
        const body = await bodyValue(incoming)
        const status = enumValue(
          body.status,
          ['scheduled', 'completed'],
          'status',
        )
        if (status === 'completed') {
          database
            .prepare(
              "UPDATE intro_calls SET status='completed',updated_at=? WHERE id=?",
            )
            .run(now(), id)
        } else {
          const startsAt = integer(
            body.startsAt,
            'startsAt',
            now() - 60_000,
            now() + 2 * 365 * 86400000,
          )
          const duration = integer(
            body.durationMinutes,
            'durationMinutes',
            15,
            480,
          )
          const meetingUrl = webUrl(body.meetingUrl, 'meetingUrl')
          database
            .prepare(
              "UPDATE intro_calls SET status='scheduled',starts_at=?,duration_minutes=?,meeting_url=?,updated_at=? WHERE id=?",
            )
            .run(startsAt, duration, meetingUrl, now(), id)
        }
        sendJson(response, 200, { intro: introCallById(database, id) })
        return true
      }

      const priority = /^benefits\/operator\/priority\/(\d+)$/.exec(route)
      if (priority && incoming.method === 'POST') {
        access.requireOperator(user.id)
        const ticketId = number(priority[1], 'ticket')
        const ticket = requireTicket(
          database,
          ticketId,
          undefined,
          'priority_issue',
        )
        const body = await bodyValue(incoming)
        const action = enumValue(
          body.action,
          ['verify', 'prioritize'],
          'action',
        )
        const key = text(body.idempotencyKey, 'idempotencyKey', 1, 200)
        const existing = database
          .prepare(
            'SELECT * FROM priority_fulfillments WHERE team_id=? AND idempotency_key=?',
          )
          .get(Number(ticket.team_id), key) as Value | undefined
        if (existing) {
          sendJson(response, 200, {
            applied: false,
            fulfillment: priorityFulfillment(existing),
          })
          return true
        }
        const previous = database
          .prepare('SELECT * FROM priority_fulfillments WHERE ticket_id=?')
          .get(ticketId) as Value | undefined
        if (
          previous &&
          (previous.status === 'prioritized' ||
            (action === 'verify' && previous.status === 'verified'))
        ) {
          sendJson(response, 200, {
            applied: false,
            fulfillment: priorityFulfillment(previous),
          })
          return true
        }
        const issue = issueReference(
          String(ticket.github_issue_url),
          options.githubRepository,
        )
        const fulfillment = await fulfillIssue(issue, action, options, request)
        const label =
          action === 'prioritize' && fulfillment.status === 'prioritized'
            ? (options.githubPriorityLabel ?? 'priority')
            : null
        const result = previous
          ? database
              .prepare(
                'UPDATE priority_fulfillments SET status=?,github_issue_id=?,github_label=?,performed_by=?,idempotency_key=?,updated_at=? WHERE ticket_id=?',
              )
              .run(
                fulfillment.status,
                fulfillment.githubIssueId,
                label,
                user.id,
                key,
                now(),
                ticketId,
              )
          : database
              .prepare(
                'INSERT INTO priority_fulfillments(ticket_id,team_id,issue_url,status,github_issue_id,github_label,performed_by,idempotency_key,updated_at) VALUES(?,?,?,?,?,?,?,?,?)',
              )
              .run(
                ticketId,
                Number(ticket.team_id),
                String(ticket.github_issue_url),
                fulfillment.status,
                fulfillment.githubIssueId,
                label,
                user.id,
                key,
                now(),
              )
        database
          .prepare(
            'UPDATE support_tickets SET priority=MAX(priority,1),status=?,updated_at=? WHERE id=?',
          )
          .run(
            fulfillment.status === 'prioritized'
              ? 'pending'
              : String(ticket.status),
            now(),
            ticketId,
          )
        const value = database
          .prepare('SELECT * FROM priority_fulfillments WHERE ticket_id=?')
          .get(ticketId) as Value
        sendJson(response, Number(result.changes) ? 201 : 200, {
          applied: true,
          fulfillment: priorityFulfillment(value),
        })
        return true
      }

      throw new BenefitError(404, 'Benefit endpoint not found')
    } catch (error) {
      if (error instanceof BenefitError) {
        sendJson(response, error.status, { error: error.message })
        return true
      }
      throw error
    }
  }
}

function benefitSummary(
  database: DatabaseSync,
  teamId: number,
  now: number,
  options: BenefitOptions,
): BenefitSummary {
  const month = monthValue(null, now)
  const usedMinutes = Number(
    (
      database
        .prepare(
          'SELECT COALESCE(SUM(minutes),0) AS total FROM support_usage WHERE team_id=? AND month=?',
        )
        .get(teamId, month) as { total: number }
    ).total,
  )
  const intro = introCall(database, teamId)
  return {
    supportMonth: month,
    usedMinutes,
    introCallStatus: intro?.status ?? 'available',
    issueActionMode: options.githubRepository ? 'github' : 'manual',
  }
}

function ledgerEntries(
  database: DatabaseSync,
  teamId: number,
  month: string,
): SupportLedgerEntry[] {
  return (
    database
      .prepare(
        'SELECT support_usage.*, channel FROM support_usage LEFT JOIN support_usage_delivery ON entry_id=support_usage.id WHERE team_id=? AND month=? ORDER BY created_at,id',
      )
      .all(teamId, month) as Value[]
  ).map(ledgerEntry)
}

function ledgerEntry(value: Value): SupportLedgerEntry {
  return {
    id: Number(value.id),
    teamId: Number(value.team_id),
    month: String(value.month),
    minutes: Number(value.minutes),
    ...(value.channel
      ? {
          channel: enumValue(
            value.channel,
            ['voice', 'video', 'email'],
            'channel',
          ),
        }
      : {}),
    note: String(value.note),
    operatorId: nullableNumber(value.operator_id),
    createdAt: Number(value.created_at),
  }
}

function introCall(database: DatabaseSync, teamId: number): IntroCall | null {
  const row = database
    .prepare('SELECT * FROM intro_calls WHERE team_id=?')
    .get(teamId) as Value | undefined
  return row ? introValue(row) : null
}

function introCallById(database: DatabaseSync, id: number): IntroCall {
  const row = database
    .prepare('SELECT * FROM intro_calls WHERE id=?')
    .get(id) as Value | undefined
  if (!row) throw new BenefitError(404, 'Introduction call not found')
  return introValue(row)
}

function introValue(value: Value): IntroCall {
  return {
    id: Number(value.id),
    teamId: Number(value.team_id),
    ticketId: nullableNumber(value.ticket_id),
    requestedBy: nullableNumber(value.requested_by),
    status: value.status as IntroCall['status'],
    startsAt: nullableNumber(value.starts_at),
    durationMinutes: nullableNumber(value.duration_minutes),
    meetingUrl: value.meeting_url === null ? null : String(value.meeting_url),
    createdAt: Number(value.created_at),
    updatedAt: Number(value.updated_at),
  }
}

function priorityFulfillment(value: Value): PriorityFulfillment {
  return {
    ticketId: Number(value.ticket_id),
    teamId: Number(value.team_id),
    issueUrl: String(value.issue_url),
    status: value.status as PriorityFulfillment['status'],
    githubIssueId: nullableNumber(value.github_issue_id),
    githubLabel:
      value.github_label === null ? null : String(value.github_label),
    performedBy: nullableNumber(value.performed_by),
    updatedAt: Number(value.updated_at),
  }
}

function requireTicket(
  database: DatabaseSync,
  ticketId: number,
  teamId?: number,
  kind?: string,
): Value {
  const row = database
    .prepare('SELECT * FROM support_tickets WHERE id=?')
    .get(ticketId) as Value | undefined
  if (!row || (teamId !== undefined && Number(row.team_id) !== teamId))
    throw new BenefitError(404, 'Support request not found')
  if (kind && row.kind !== kind)
    throw new BenefitError(
      409,
      `Support request must be ${kind.replace('_', ' ')}`,
    )
  return row
}

async function fulfillIssue(
  issue: { owner: string; repository: string; number: number },
  action: 'verify' | 'prioritize',
  options: BenefitOptions,
  request: typeof fetch,
): Promise<{
  status: PriorityFulfillment['status']
  githubIssueId: number | null
}> {
  if (!options.githubRepository)
    return { status: 'manual', githubIssueId: null }
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  if (options.githubToken)
    headers.Authorization = `Bearer ${options.githubToken}`
  const root = `https://api.github.com/repos/${encodeURIComponent(issue.owner)}/${encodeURIComponent(issue.repository)}/issues/${issue.number}`
  const current = await request(root, {
    headers,
    signal: AbortSignal.timeout(10_000),
  })
  if (current.status === 404)
    throw new BenefitError(404, 'GitHub issue was not found')
  if (!current.ok)
    throw new BenefitError(502, 'GitHub could not verify the issue')
  const value: unknown = await current.json()
  if (!record(value) || typeof value.id !== 'number' || 'pull_request' in value)
    throw new BenefitError(409, 'GitHub URL does not identify an issue')
  if (action === 'verify')
    return { status: 'verified', githubIssueId: value.id }
  if (!options.githubToken) return { status: 'manual', githubIssueId: value.id }
  const label = options.githubPriorityLabel ?? 'priority'
  const updated = await request(root + '/labels', {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ labels: [label] }),
    signal: AbortSignal.timeout(10_000),
  })
  if (!updated.ok)
    throw new BenefitError(502, 'GitHub could not prioritize the issue')
  return { status: 'prioritized', githubIssueId: value.id }
}

function issueReference(urlValue: string, configured?: string) {
  const match = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/issues\/(\d+)$/.exec(
    urlValue,
  )
  if (!match)
    throw new BenefitError(400, 'Support request requires a GitHub issue URL')
  const repository = `${match[1]}/${match[2]}`
  if (configured && repository.toLowerCase() !== configured.toLowerCase())
    throw new BenefitError(
      409,
      'Issue is outside the configured GitHub repository',
    )
  return {
    owner: match[1],
    repository: match[2],
    number: number(match[3], 'issue'),
  }
}

function calendarFile(call: IntroCall): string {
  const start = new Date(call.startsAt!)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
  const end = new Date(call.startsAt! + call.durationMinutes! * 60_000)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z')
  const escape = (value: string) =>
    value
      .replace(/\\/g, '\\\\')
      .replace(/([,;])/g, '\\$1')
      .replace(/\r?\n/g, '\\n')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Freeflow//Workspace//EN',
    'BEGIN:VEVENT',
    `UID:intro-${call.id}@freeflow.local`,
    `DTSTAMP:${new Date(call.updatedAt)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z')}`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    'SUMMARY:Freeflow introduction call',
    `LOCATION:${escape(call.meetingUrl!)}`,
    `URL:${escape(call.meetingUrl!)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

async function bodyValue(request: IncomingMessage): Promise<Value> {
  let value: unknown
  try {
    value = await readJsonBody(request, 32_000)
  } catch {
    throw new BenefitError(400, 'Request body is not valid JSON')
  }
  if (!record(value))
    throw new BenefitError(400, 'Request body must be an object')
  return value
}

function monthValue(value: string | null | undefined, now: number): string {
  const month = value ?? new Date(now).toISOString().slice(0, 7)
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
    throw new BenefitError(400, 'Month must use YYYY-MM')
  return month
}

function text(value: unknown, name: string, min: number, max: number): string {
  if (
    typeof value !== 'string' ||
    value.trim().length < min ||
    value.length > max
  )
    throw new BenefitError(400, `${name} is invalid`)
  return value.trim()
}

function optionalText(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined
}

function integer(
  value: unknown,
  name: string,
  min: number,
  max: number,
): number {
  const result =
    typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  if (
    !Number.isSafeInteger(result) ||
    Number(result) < min ||
    Number(result) > max
  )
    throw new BenefitError(400, `${name} is invalid`)
  return Number(result)
}

function optionalInteger(value: unknown, name: string): number | null {
  return value === undefined || value === null
    ? null
    : integer(value, name, 1, Number.MAX_SAFE_INTEGER)
}

function number(value: string, name: string): number {
  return integer(value, name, 1, Number.MAX_SAFE_INTEGER)
}

function nullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value)
}

function enumValue<const T extends string>(
  value: unknown,
  values: readonly T[],
  name: string,
): T {
  if (typeof value !== 'string' || !values.includes(value as T))
    throw new BenefitError(400, `${name} is invalid`)
  return value as T
}

function webUrl(value: unknown, name: string): string {
  const url = new URL(text(value, name, 1, 1000))
  if (
    url.protocol !== 'https:' &&
    !(
      url.protocol === 'http:' &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    )
  )
    throw new BenefitError(400, `${name} requires HTTPS or localhost`)
  return url.href
}

function record(value: unknown): value is Value {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
