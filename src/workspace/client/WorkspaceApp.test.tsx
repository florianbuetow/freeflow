import { StrictMode } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import WorkspaceApp from './WorkspaceApp'

const user = {
  id: 8,
  email: 'owner@example.test',
  name: 'Owner',
  operator: false,
}
const organization = {
  id: 4,
  name: 'Design team',
  ownerId: 8,
  seatLimit: 2,
  role: 'owner',
  plan: 'pair',
  status: 'active',
  customerId: null,
  subscriptionId: null,
}
const account = { user, organizations: [organization] }

beforeEach(() => {
  history.replaceState(null, '', '/')
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
  })
})

afterEach(() => {
  expect(location.pathname + location.search + location.hash).toBe('/')
  vi.unstubAllGlobals()
})

it('signs up, renames the personal workspace, and opens the dashboard', async () => {
  const calls: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input)
      calls.push(path)
      if (path.endsWith('/account'))
        return json({ error: 'Session expired' }, 401)
      if (path.endsWith('/auth/providers'))
        return json({ password: true, email: false, github: false })
      if (path.endsWith('/auth/signup')) return json(account, 201)
      if (path.endsWith('/organizations/4'))
        return json({
          organization: { ...organization, name: 'Launch team' },
          members: [{ ...user, role: 'owner' }],
        })
      throw new Error('Unexpected request ' + path + ' ' + init?.method)
    }),
  )
  const browser = userEvent.setup()
  render(<WorkspaceApp initialPath="/workspace/dashboard" />)
  await browser.click(
    await screen.findByRole('button', { name: 'Create an account' }),
  )
  await browser.type(screen.getByLabelText('Your name'), 'Owner')
  await browser.type(screen.getByLabelText('Workspace name'), 'Launch team')
  await browser.type(screen.getByLabelText('Email'), 'owner@example.test')
  await browser.type(screen.getByLabelText(/^Password/), 'very-secure-password')
  await browser.click(screen.getByRole('button', { name: 'Create workspace' }))
  expect(
    await screen.findByRole('heading', { name: 'Good to see you, Owner' }),
  ).toBeVisible()
  expect(screen.getByText('Launch team')).toBeVisible()
  expect(calls).toEqual([
    '/api/workspace/account',
    '/api/workspace/auth/providers',
    '/api/workspace/auth/signup',
    '/api/workspace/organizations/4',
  ])
})

it('manages invitations and preserves raw invite tokens in a copyable local link', async () => {
  mockAuthenticated({
    '/organizations/4': {
      organization,
      members: [{ ...user, role: 'owner' }],
    },
    '/organizations/4/invitations': { invitations: [] },
  })
  const browser = userEvent.setup()
  render(<WorkspaceApp initialPath="/workspace/dashboard" />)
  await browser.click(await screen.findByRole('button', { name: 'Team' }))
  await browser.type(
    await screen.findByLabelText('Invite by email'),
    'member@example.test',
  )
  vi.mocked(fetch).mockResolvedValueOnce(
    json({
      id: 10,
      email: 'member@example.test',
      acceptToken: 'invite-token',
      expiresAt: 2_000_000,
    }),
  )
  await browser.click(
    screen.getByRole('button', { name: 'Create invite link' }),
  )
  await browser.click(await screen.findByRole('button', { name: 'Copy link' }))
  expect(await screen.findByRole('button', { name: 'Copied' })).toBeVisible()
  expect(screen.getByText('0 seats available')).toBeVisible()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('link', { name: 'Compose email' })).toHaveAttribute(
    'href',
    expect.stringContaining(encodeURIComponent('invite-token')),
  )
})

it('counts reserved seats and only offers share links for tokens returned when creating an invitation', async () => {
  mockAuthenticated({
    '/organizations/4': {
      organization,
      members: [{ ...user, role: 'owner' }],
    },
    '/organizations/4/invitations': {
      invitations: [
        { id: 11, email: 'pending@example.test', expiresAt: 2_000_000 },
      ],
    },
  })
  const browser = userEvent.setup()
  render(<WorkspaceApp initialPath="/workspace/team" />)

  expect(await screen.findByText('0 seats available')).toBeVisible()
  expect(screen.getByText('pending@example.test')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Revoke' })).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull()
  expect(screen.queryByRole('link', { name: 'Compose email' })).toBeNull()
  expect(
    screen.queryByRole('button', { name: 'Create invite link' }),
  ).toBeNull()
  vi.mocked(fetch).mockResolvedValueOnce(json({ revoked: true }))
  await browser.click(screen.getByRole('button', { name: 'Revoke' }))
  expect(await screen.findByText('1 seat available')).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Create invite link' }),
  ).toBeVisible()
})

it.each(['/workspace', '/workspace/', undefined])(
  'opens the workspace overview at %s',
  async (initialPath) => {
    mockAuthenticated({})
    render(<WorkspaceApp initialPath={initialPath} />)
    expect(
      await screen.findByRole('heading', { name: 'Good to see you, Owner' }),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Browse examples' })).toBeVisible()
  },
)

it('hands parent destinations back to the product router', async () => {
  mockAuthenticated({})
  const onNavigate = vi.fn()
  const browser = userEvent.setup()
  render(
    <WorkspaceApp initialPath="/workspace/dashboard" onNavigate={onNavigate} />,
  )

  await browser.click(
    await screen.findByRole('link', { name: 'Browse examples' }),
  )
  await browser.click(screen.getByRole('link', { name: 'Freeflow' }))

  expect(onNavigate.mock.calls).toEqual([['/'], ['/']])
})

it('opens the workspace operator request form', async () => {
  mockAuthenticated({
    '/organizations/4/support': { tickets: [] },
    '/benefits/organizations/4/summary': benefitSummary,
  })
  const browser = userEvent.setup()
  render(<WorkspaceApp initialPath="/workspace/dashboard" />)

  const shortcut = await screen.findByRole('link', {
    name: 'Open workspace requests',
  })
  expect(shortcut).toHaveAttribute('href', '/')
  await browser.click(shortcut)
  expect(screen.getByLabelText('Request type')).toHaveValue('technical')
  expect(
    screen.getByRole('heading', { name: 'New request' }),
  ).toBeInTheDocument()
  expect(screen.queryByLabelText('GitHub issue URL')).toBeNull()
})

it('retains a support notification destination through sign-in and opens the linked request', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/account')) return json({ error: 'Sign in' }, 401)
      if (path.endsWith('/auth/providers'))
        return json({ password: true, email: false, github: false })
      if (path.endsWith('/auth/login')) return json(account)
      if (path.endsWith('/organizations/4/support'))
        return json({ tickets: [] })
      if (path.endsWith('/benefits/organizations/4/summary'))
        return json(benefitSummary)
      if (path.endsWith('/support/19'))
        return json({
          ticket: {
            id: 19,
            team_id: 4,
            subject: 'Linked support thread',
            kind: 'technical',
            status: 'open',
          },
          replies: [],
        })
      throw new Error('Unexpected request ' + path)
    }),
  )

  const browser = userEvent.setup()
  render(<WorkspaceApp initialPath="/workspace/support?ticket=19" />)
  await browser.type(
    await screen.findByLabelText('Email'),
    'owner@example.test',
  )
  await browser.type(screen.getByLabelText(/^Password/), 'very-secure-password')
  await browser.click(screen.getByRole('button', { name: 'Log in' }))
  expect(
    await screen.findByRole('heading', { name: 'Linked support thread' }),
  ).toBeVisible()
})

it('creates and replies to a tenant-scoped support request', async () => {
  const ticket = {
    id: 19,
    team_id: 4,
    created_by: 8,
    subject: 'Layout failure',
    body: 'ELK is not arranging the compound node.',
    kind: 'technical',
    github_issue_url: null,
    status: 'open',
    priority: 0,
    created_at: 1_000,
    updated_at: 1_000,
  }
  mockAuthenticated({
    '/organizations/4/support': { tickets: [] },
    '/operator/support': { error: 'Support operator access required' },
    '/benefits/organizations/4/summary': benefitSummary,
  })
  const browser = userEvent.setup()
  render(<WorkspaceApp initialPath="/workspace/dashboard" />)
  await browser.click(await screen.findByRole('button', { name: 'Support' }))
  await browser.type(screen.getByLabelText('Subject'), 'Layout failure')
  await browser.type(
    screen.getByLabelText('Details'),
    'ELK is not arranging the compound node.',
  )
  vi.mocked(fetch).mockResolvedValueOnce(json(ticket, 201))
  await browser.click(screen.getByRole('button', { name: 'Create request' }))
  expect(
    await screen.findByRole('heading', { name: 'Layout failure' }),
  ).toBeVisible()
  await browser.type(screen.getByLabelText('Reply'), 'Here is a minimal graph.')
  vi.mocked(fetch)
    .mockResolvedValueOnce(json({ id: 20 }, 201))
    .mockResolvedValueOnce(
      json({
        ticket,
        replies: [
          {
            id: 20,
            ticket_id: 19,
            user_id: 8,
            name: 'Owner',
            operator: false,
            body: 'Here is a minimal graph.',
            created_at: 2_000,
          },
        ],
      }),
    )
  await browser.click(screen.getByRole('button', { name: 'Send reply' }))
  expect(await screen.findByText('Here is a minimal graph.')).toBeVisible()
})

it('uses ISO currency fractions and updates a local self-hosted subscription', async () => {
  mockAuthenticated({
    '/billing/plans': {
      mode: 'local',
      offers: [
        {
          plan: 'team',
          interval: 'year',
          currency: 'jpy',
          amount: 16900,
          seats: 6,
        },
      ],
    },
  })
  const browser = userEvent.setup()
  render(<WorkspaceApp initialPath="/workspace/dashboard" />)
  await browser.click(
    await screen.findByRole('button', { name: 'Workspace billing' }),
  )
  expect(await screen.findByText(/￥16,900|¥16,900/)).toBeVisible()
  expect(screen.getByText(/No payment is collected/i)).toBeVisible()
  vi.mocked(fetch)
    .mockResolvedValueOnce(json({ mode: 'local', updated: true }))
    .mockResolvedValueOnce(json(account))
  await browser.click(
    screen.getByRole('button', { name: 'Apply sample configuration' }),
  )
  await waitFor(() =>
    expect(fetch).toHaveBeenCalledWith(
      '/api/workspace/billing/checkout?teamId=4',
      expect.objectContaining({ method: 'POST' }),
    ),
  )
})

it('distinguishes operator checkout from the local example', async () => {
  mockAuthenticated({
    '/billing/plans': {
      mode: 'stripe',
      offers: [
        {
          plan: 'team',
          interval: 'year',
          currency: 'usd',
          amount: 9900,
          seats: 6,
        },
      ],
    },
  })
  render(<WorkspaceApp initialPath="/workspace/plans" />)
  expect(
    await screen.findByText(/self-hosted installation uses Stripe/),
  ).toBeVisible()
  expect(
    screen.getByRole('button', { name: 'Continue to Stripe' }),
  ).toBeVisible()
  expect(
    screen.getByRole('heading', { name: 'Workspace billing with Stripe' }),
  ).toBeVisible()
  expect(screen.getByText(/may charge your payment method/)).toBeVisible()
})

it('shows the operator queue only when the immutable configured account is authorized', async () => {
  const operatorAccount = { ...account, user: { ...user, operator: true } }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/account')) return json(operatorAccount)
      if (path.endsWith('/organizations/4/support'))
        return json({ tickets: [] })
      if (path.endsWith('/operator/support')) return json({ tickets: [] })
      if (path.endsWith('/benefits/organizations/4/summary'))
        return json(benefitSummary)
      throw new Error('Unexpected request ' + path)
    }),
  )
  render(<WorkspaceApp initialPath="/workspace/support" />)
  expect(await screen.findByLabelText('Operator queue')).toBeVisible()
})

it('offers only configured password, email, and GitHub sign-in providers', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/account'))
        return json({ error: 'Session expired' }, 401)
      if (path.endsWith('/auth/providers'))
        return json({ password: true, email: true, github: true })
      if (path.endsWith('/auth/email/start')) return json({ sent: true }, 202)
      throw new Error('Unexpected request ' + path)
    }),
  )
  const browser = userEvent.setup()
  render(
    <WorkspaceApp initialPath="/workspace/sign-in?redirectTo=%2Fworkspace%2Fsupport%3Fticket%3D19" />,
  )
  await browser.type(
    await screen.findByLabelText('Email'),
    'owner@example.test',
  )
  await browser.click(
    screen.getByRole('button', { name: 'Email me a sign-in link' }),
  )
  expect(
    await screen.findByText('Check your email for a single-use sign-in link.'),
  ).toBeVisible()
  expect(fetch).toHaveBeenCalledWith(
    '/api/workspace/auth/email/start',
    expect.objectContaining({
      body: JSON.stringify({
        email: 'owner@example.test',
        returnTo: '/workspace/support?ticket=19',
      }),
    }),
  )
  expect(
    screen.getByRole('link', { name: 'Continue with GitHub' }),
  ).toHaveAttribute(
    'href',
    '/api/workspace/auth/github/start?returnTo=%2Fworkspace%2Fsupport%3Fticket%3D19',
  )
})

it('completes a single-use email link once and opens the retained destination', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/account'))
        return json({ error: 'Session expired' }, 401)
      if (path.endsWith('/auth/email/complete')) return json(account)
      if (path.endsWith('/billing/plans'))
        return json({ mode: 'local', offers: [] })
      throw new Error('Unexpected request ' + path)
    }),
  )
  render(
    <StrictMode>
      <WorkspaceApp initialPath="/workspace/email-signin?token=single-use-token&returnTo=%2Fworkspace%2Fplans" />
    </StrictMode>,
  )
  expect(
    await screen.findByRole('heading', {
      name: 'Billing integration simulation',
    }),
  ).toBeVisible()
  expect(
    vi
      .mocked(fetch)
      .mock.calls.filter(
        ([input]) => input === '/api/workspace/auth/email/complete',
      ),
  ).toEqual([
    [
      '/api/workspace/auth/email/complete',
      expect.objectContaining({
        body: JSON.stringify({ token: 'single-use-token' }),
      }),
    ],
  ])
})

it('uses the bootstrapped password reset token and offers sign-in on completion', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input)
      if (path.endsWith('/account')) return json({ error: 'Sign in' }, 401)
      if (path.endsWith('/auth/password/reset')) return json({ changed: true })
      if (path.endsWith('/auth/providers'))
        return json({ password: true, email: false, github: false })
      throw new Error('Unexpected request ' + path)
    }),
  )
  const browser = userEvent.setup()
  render(
    <WorkspaceApp initialPath="/workspace/reset-password?token=password-reset-token" />,
  )
  await browser.type(
    await screen.findByLabelText(/^New password/),
    'replacement-password',
  )
  await browser.click(screen.getByRole('button', { name: 'Reset password' }))

  expect(
    await screen.findByRole('heading', { name: 'Welcome back' }),
  ).toBeVisible()
  expect(fetch).toHaveBeenCalledWith(
    '/api/workspace/auth/password/reset',
    expect.objectContaining({
      body: JSON.stringify({
        token: 'password-reset-token',
        newPassword: 'replacement-password',
      }),
    }),
  )
})

function mockAuthenticated(routes: Record<string, unknown>) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = String(input).replace('http://localhost:3000', '')
      if (path === '/api/workspace/account') return json(account)
      const route = path.replace('/api/workspace', '')
      const value = routes[route]
      if (value !== undefined) {
        const status =
          typeof value === 'object' && value !== null && 'error' in value
            ? 403
            : 200
        return json(value, status)
      }
      throw new Error('Unexpected request ' + path)
    }),
  )
}

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const benefitSummary = {
  supportMonth: '2026-12',
  usedMinutes: 0,
  introCallStatus: 'available',
  issueActionMode: 'manual',
}
