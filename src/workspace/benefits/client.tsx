import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type {
  BenefitSummary as BenefitSummaryValue,
  IntroCall,
  PriorityFulfillment as PriorityValue,
  SupportLedgerEntry,
} from './types'
import './benefits.css'

type ErrorHandler = (message: string) => void

export function BenefitSummary({
  teamId,
  onError,
}: {
  teamId: number
  onError: ErrorHandler
}) {
  const [summary, setSummary] = useState<BenefitSummaryValue | null>(null)
  const refresh = useCallback(() => {
    void benefitRequest<BenefitSummaryValue>(`organizations/${teamId}/summary`)
      .then(setSummary)
      .catch((error: unknown) => onError(message(error)))
  }, [onError, teamId])
  useEffect(refresh, [refresh])
  if (!summary)
    return (
      <section className="benefit-card" aria-busy="true">
        Loading benefits…
      </section>
    )
  return (
    <section className="benefit-card" aria-label="Workspace benefits">
      <header>
        <strong>Workspace operator tools</strong>
      </header>
      <dl>
        <div>
          <dt>Recorded operator time · {summary.supportMonth}</dt>
          <dd>{summary.usedMinutes} minutes</dd>
        </div>
        <div>
          <dt>Introduction call</dt>
          <dd>{summary.introCallStatus}</dd>
        </div>
        <div>
          <dt>Issue action mode</dt>
          <dd>{summary.issueActionMode}</dd>
        </div>
      </dl>
    </section>
  )
}

export function SupportLedger({
  teamId,
  operator,
  onError,
}: {
  teamId: number
  operator: boolean
  onError: ErrorHandler
}) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7))
  const [entries, setEntries] = useState<SupportLedgerEntry[]>([])
  const refresh = useCallback(() => {
    void benefitRequest<{ entries: SupportLedgerEntry[] }>(
      `organizations/${teamId}/ledger?month=${encodeURIComponent(month)}`,
    )
      .then((value) => setEntries(value.entries))
      .catch((error: unknown) => onError(message(error)))
  }, [month, onError, teamId])
  useEffect(refresh, [refresh])
  const record = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget,
      values = new FormData(form)
    try {
      await benefitRequest(`organizations/${teamId}/ledger`, {
        method: 'POST',
        body: JSON.stringify({
          month,
          minutes: Number(values.get('minutes')),
          note: String(values.get('note') ?? ''),
          ...(values.get('channel') ? { channel: values.get('channel') } : {}),
          idempotencyKey: crypto.randomUUID(),
        }),
      })
      form.reset()
      refresh()
    } catch (error) {
      onError(message(error))
    }
  }
  return (
    <section className="benefit-card" aria-label="Support usage">
      <header>
        <h2>Support usage</h2>
        <input
          aria-label="Support month"
          type="month"
          value={month}
          onChange={(event) => setMonth(event.target.value)}
        />
      </header>
      <ol className="benefit-list">
        {entries.map((entry) => (
          <li key={entry.id}>
            <strong>{entry.minutes} minutes</strong>
            <span>
              {entry.channel && entry.channel + ' · '}
              {entry.note}
            </span>
          </li>
        ))}
      </ol>
      {operator && (
        <form className="benefit-form" onSubmit={(event) => void record(event)}>
          <label>
            Minutes
            <input name="minutes" type="number" min="1" max="1440" required />
          </label>
          <label>
            Support channel
            <select name="channel">
              <option value="">Select a channel</option>
              <option value="voice">Voice</option>
              <option value="video">Video</option>
              <option value="email">Email</option>
            </select>
          </label>
          <label>
            Work performed
            <input name="note" maxLength={2000} required />
          </label>
          <button type="submit">Record support time</button>
        </form>
      )}
    </section>
  )
}

export function IntroCallBenefit({
  teamId,
  ticketId,
  operator,
  onError,
}: {
  teamId: number
  ticketId?: number
  operator: boolean
  onError: ErrorHandler
}) {
  const [intro, setIntro] = useState<IntroCall | null>(null)
  const refresh = useCallback(() => {
    void benefitRequest<{ intro: IntroCall | null }>(
      `organizations/${teamId}/intro`,
    )
      .then((value) => setIntro(value.intro))
      .catch((error: unknown) => onError(message(error)))
  }, [onError, teamId])
  useEffect(refresh, [refresh])
  const request = async () => {
    try {
      const value = await benefitRequest<{ intro: IntroCall }>(
        `organizations/${teamId}/intro`,
        {
          method: 'POST',
          body: JSON.stringify({ ticketId }),
        },
      )
      setIntro(value.intro)
    } catch (error) {
      onError(message(error))
    }
  }
  const schedule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!intro) return
    const form = event.currentTarget,
      values = new FormData(form),
      startsAt = new Date(String(values.get('startsAt'))).getTime()
    try {
      const value = await benefitRequest<{ intro: IntroCall }>(
        `operator/intro/${intro.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'scheduled',
            startsAt,
            durationMinutes: Number(values.get('durationMinutes')),
            meetingUrl: String(values.get('meetingUrl')),
          }),
        },
      )
      setIntro(value.intro)
    } catch (error) {
      onError(message(error))
    }
  }
  return (
    <section className="benefit-card" aria-label="Introduction call">
      <h2>Introduction call</h2>
      {!intro ? (
        <button onClick={() => void request()}>
          Request introduction call
        </button>
      ) : (
        <p>
          Status · {intro.status}
          {intro.startsAt && (
            <> · {new Date(intro.startsAt).toLocaleString()}</>
          )}
        </p>
      )}
      {intro?.status === 'scheduled' && (
        <a href={`/api/workspace/benefits/intro/${intro.id}/calendar`} download>
          Download calendar
        </a>
      )}
      {operator && intro?.status === 'requested' && (
        <form
          className="benefit-form"
          onSubmit={(event) => void schedule(event)}
        >
          <label>
            Start
            <input name="startsAt" type="datetime-local" required />
          </label>
          <label>
            Minutes
            <input
              name="durationMinutes"
              type="number"
              min="15"
              max="480"
              defaultValue="30"
              required
            />
          </label>
          <label>
            Meeting URL
            <input name="meetingUrl" type="url" required />
          </label>
          <button type="submit">Schedule call</button>
        </form>
      )}
    </section>
  )
}

export function PriorityFulfillment({
  ticketId,
  issueUrl,
  operator,
  onError,
}: {
  ticketId: number
  issueUrl: string
  operator: boolean
  onError: ErrorHandler
}) {
  const [fulfillment, setFulfillment] = useState<PriorityValue | null>(null)
  const run = async (action: 'verify' | 'prioritize') => {
    try {
      const value = await benefitRequest<{ fulfillment: PriorityValue }>(
        `operator/priority/${ticketId}`,
        {
          method: 'POST',
          body: JSON.stringify({ action, idempotencyKey: crypto.randomUUID() }),
        },
      )
      setFulfillment(value.fulfillment)
    } catch (error) {
      onError(message(error))
    }
  }
  return (
    <section className="benefit-card" aria-label="Issue action">
      <h2>Issue action</h2>
      <a href={issueUrl} target="_blank" rel="noreferrer">
        Open configured issue
      </a>
      {fulfillment && <p>Status · {fulfillment.status}</p>}
      {operator && (
        <div className="benefit-actions">
          <button onClick={() => void run('verify')}>Verify issue</button>
          <button onClick={() => void run('prioritize')}>
            Apply operator label
          </button>
        </div>
      )}
    </section>
  )
}

async function benefitRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/workspace/benefits/${path}`, {
    ...init,
    credentials: 'same-origin',
    headers: init?.body
      ? { 'Content-Type': 'application/json', ...init.headers }
      : init?.headers,
  })
  const value = (await response.json()) as { error?: string } & T
  if (!response.ok) throw new Error(value.error ?? 'Benefit request failed')
  return value
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
