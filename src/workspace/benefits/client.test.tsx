import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import {
  BenefitSummary,
  IntroCallBenefit,
  PriorityFulfillment,
  SupportLedger,
} from './client'

afterEach(() => vi.unstubAllGlobals())

const response = (value: unknown, status = 200) =>
  Promise.resolve(Response.json(value, { status }))

it('shows workspace operator activity without plan gating', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      response({
        supportMonth: '2026-12',
        usedMinutes: 18,
        introCallStatus: 'available',
        issueActionMode: 'manual',
      }),
    ),
  )
  render(<BenefitSummary teamId={11} onError={vi.fn()} />)
  expect(await screen.findByText('18 minutes')).toBeInTheDocument()
  expect(
    screen.getByRole('region', { name: 'Workspace benefits' }),
  ).toBeVisible()
  expect(screen.getByText('manual')).toBeInTheDocument()
})

it('records support usage through the operator form', async () => {
  const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
    if (init?.method === 'POST')
      return response(
        {
          applied: true,
          entry: { id: 2, minutes: 25 },
          summary: {},
        },
        201,
      )
    return response({
      month: '2026-12',
      entries: [
        {
          id: 1,
          teamId: 11,
          month: '2026-12',
          minutes: 10,
          note: 'Initial investigation',
          operatorId: 2,
          createdAt: 1,
        },
      ],
    })
  })
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<SupportLedger teamId={11} operator onError={vi.fn()} />)
  expect(await screen.findByText('Initial investigation')).toBeInTheDocument()
  await user.type(screen.getByRole('spinbutton', { name: 'Minutes' }), '25')
  await user.type(
    screen.getByRole('textbox', { name: 'Work performed' }),
    'Reviewed reproduction',
  )
  await user.click(screen.getByRole('button', { name: 'Record support time' }))
  await waitFor(() =>
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/workspace/benefits/organizations/11/ledger',
      expect.objectContaining({ method: 'POST' }),
    ),
  )
})

it('requests and schedules the one-time introduction call', async () => {
  const startsAt = Date.UTC(2026, 11, 4, 10)
  let intro: Record<string, unknown> | null = null
  const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      intro = { id: 4, teamId: 11, status: 'requested' }
      return response({ intro }, 201)
    }
    if (init?.method === 'PATCH') {
      intro = {
        ...intro,
        status: 'scheduled',
        startsAt,
        durationMinutes: 30,
        meetingUrl: 'https://meet.example.test/one',
      }
      return response({ intro })
    }
    return response({ intro })
  })
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(<IntroCallBenefit teamId={11} operator onError={vi.fn()} />)
  await user.click(
    await screen.findByRole('button', { name: 'Request introduction call' }),
  )
  await user.type(screen.getByLabelText('Start'), '2026-12-04T10:00')
  await user.clear(screen.getByRole('spinbutton', { name: 'Minutes' }))
  await user.type(screen.getByRole('spinbutton', { name: 'Minutes' }), '30')
  await user.type(
    screen.getByRole('textbox', { name: 'Meeting URL' }),
    'https://meet.example.test/one',
  )
  await user.click(screen.getByRole('button', { name: 'Schedule call' }))
  expect(
    await screen.findByRole('link', { name: 'Download calendar' }),
  ).toHaveAttribute('href', '/api/workspace/benefits/intro/4/calendar')
})

it('runs issue verification only from explicit operator controls', async () => {
  const fetchMock = vi.fn(() =>
    response(
      {
        applied: true,
        fulfillment: {
          ticketId: 9,
          teamId: 11,
          issueUrl: 'https://github.com/acme/flow/issues/2',
          status: 'prioritized',
          githubIssueId: 2,
          githubLabel: 'priority',
          performedBy: 2,
          updatedAt: 1,
        },
      },
      201,
    ),
  )
  vi.stubGlobal('fetch', fetchMock)
  const user = userEvent.setup()
  render(
    <PriorityFulfillment
      ticketId={9}
      issueUrl="https://github.com/acme/flow/issues/2"
      operator
      onError={vi.fn()}
    />,
  )
  expect(fetchMock).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Apply operator label' }))
  expect(await screen.findByText('Status · prioritized')).toBeInTheDocument()
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

it('surfaces server errors to the portal error boundary', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => response({ error: 'Operator scheduling is unavailable' }, 503)),
  )
  const onError = vi.fn()
  render(<IntroCallBenefit teamId={11} operator={false} onError={onError} />)
  await userEvent.click(
    await screen.findByRole('button', { name: 'Request introduction call' }),
  )
  await waitFor(() =>
    expect(onError).toHaveBeenCalledWith('Operator scheduling is unavailable'),
  )
})
