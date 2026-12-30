interface PortalUser {
  id: number
  email: string
  name: string
  operator: boolean
}
interface PortalOrganization {
  id: number
  name: string
  ownerId: number
  seatLimit: number
  role: 'owner' | 'member'
  plan: 'solo' | 'pair' | 'team'
  status: string
  customerId: string | null
  subscriptionId: string | null
}
export interface PortalAccount {
  sharedIdentity?: { linked: boolean }
  user: PortalUser
  organizations: PortalOrganization[]
}
type PortalTeam = PortalOrganization
export interface PortalSession {
  sharedIdentity?: { linked: boolean }
  user: PortalUser
  team: PortalTeam
  organizations: PortalOrganization[]
}
interface TeamMember extends PortalUser {
  role: 'owner' | 'member'
}
interface TeamInvitation {
  id: number
  email: string
  expiresAt: number
}
interface OrganizationDetails {
  organization: PortalOrganization
  members: TeamMember[]
}
export interface TeamDetails {
  team: PortalTeam
  members: TeamMember[]
  invitations: TeamInvitation[]
}
interface TicketRow {
  requested_channel?: 'video' | 'voice' | null
  id: number
  team_id: number
  created_by: number
  subject: string
  body: string
  kind: SupportTicket['kind']
  github_issue_url: string | null
  status: SupportTicket['status']
  priority: number
  created_at: number
  updated_at: number
}
interface ReplyRow {
  id: number
  ticket_id: number
  user_id: number
  name: string
  operator: boolean
  body: string
  created_at: number
}
interface TicketReply {
  id: number
  userId: number
  authorName: string
  author: { name: string; operator: boolean }
  body: string
  createdAt: number
}
export interface SupportTicket {
  channel?: 'video' | 'voice'
  id: number
  teamId: number
  createdBy: number
  subject: string
  body: string
  kind: 'technical' | 'priority_issue' | 'intro_call'
  githubIssueUrl: string | null
  status: 'open' | 'pending' | 'closed'
  priority: number
  createdAt: number
  updatedAt: number
  replies: TicketReply[]
}
export interface BillingOffer {
  plan: 'pair' | 'team'
  interval: 'month' | 'year'
  currency: string
  amount: number | null
  seats: number
}
export interface BillingPlans {
  mode: 'local' | 'stripe'
  offers: BillingOffer[]
}
export interface AuthProviders {
  password: boolean
  email: boolean
  github: boolean
  oidc?: boolean
}

export class PortalApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch('/api/workspace/' + path, {
    ...init,
    credentials: 'same-origin',
    headers: {
      ...(init?.body === undefined
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  })
  const body = (await response.json()) as unknown
  if (!response.ok) {
    const error = body as { error?: unknown }
    throw new PortalApiError(
      typeof error.error === 'string' ? error.error : 'Portal request failed',
      response.status,
    )
  }
  return body as T
}
const post = (value: unknown): RequestInit => ({
  method: 'POST',
  body: JSON.stringify(value),
})
const patch = (value: unknown): RequestInit => ({
  method: 'PATCH',
  body: JSON.stringify(value),
})
const ticket = (value: TicketRow, replies: ReplyRow[] = []): SupportTicket => ({
  id: value.id,
  teamId: value.team_id,
  createdBy: value.created_by,
  subject: value.subject,
  body: value.body,
  kind: value.kind,
  ...(value.requested_channel && { channel: value.requested_channel }),
  githubIssueUrl: value.github_issue_url,
  status: value.status,
  priority: value.priority,
  createdAt: value.created_at,
  updatedAt: value.updated_at,
  replies: replies.map((reply) => ({
    id: reply.id,
    userId: reply.user_id,
    authorName: reply.name,
    author: { name: reply.name, operator: reply.operator },
    body: reply.body,
    createdAt: reply.created_at,
  })),
})

export const portalApi = {
  providers: () => request<AuthProviders>('auth/providers'),
  emailStart: (email: string, returnTo: string) =>
    request<{ sent: true }>('auth/email/start', post({ email, returnTo })),
  unlinkOidc: () =>
    request<{ unlinked: true }>('account/oidc', { method: 'DELETE' }),
  emailComplete: async (token: string) =>
    session(
      await request<PortalAccount>('auth/email/complete', post({ token })),
    ),
  forgotPassword: (email: string) =>
    request<{ sent: true }>('auth/password/forgot', post({ email })),
  resetPassword: (token: string, newPassword: string) =>
    request<{ changed: true }>(
      'auth/password/reset',
      post({ token, newPassword }),
    ),
  session: async () => session(await request<PortalAccount>('account')),
  signup: async (value: {
    name: string
    email: string
    password: string
    teamName: string
  }) => {
    const account = await request<PortalAccount>('auth/signup', post(value))
    const organization = account.organizations[0]
    const updated =
      organization && organization.name !== value.teamName
        ? await request<OrganizationDetails>(
            `organizations/${organization.id}`,
            patch({ name: value.teamName }),
          )
        : undefined
    return session({
      ...account,
      organizations: updated ? [updated.organization] : account.organizations,
    })
  },
  login: async (value: { email: string; password: string }) =>
    session(await request<PortalAccount>('auth/login', post(value))),
  logout: () => request<{ loggedOut: true }>('auth/logout', post({})),
  updateAccount: async (value: { name: string; email: string }) =>
    session(await request<PortalAccount>('account', patch(value))),
  changePassword: (value: { currentPassword: string; password: string }) =>
    request<{ changed: true }>(
      'account/password',
      post({
        currentPassword: value.currentPassword,
        newPassword: value.password,
      }),
    ),
  deleteAccount: (password: string) =>
    request<{ deleted: true }>('account', {
      method: 'DELETE',
      body: JSON.stringify({ password }),
    }),
  createOrganization: (name: string) =>
    request<OrganizationDetails>('organizations', post({ name })),
  organization: (teamId: number) =>
    request<OrganizationDetails>(`organizations/${teamId}`),
  updateOrganization: (teamId: number, name: string) =>
    request<OrganizationDetails>(`organizations/${teamId}`, patch({ name })),
  team: async (teamId: number, owner: boolean): Promise<TeamDetails> => {
    const [detail, pending] = await Promise.all([
      portalApi.organization(teamId),
      owner
        ? request<{ invitations: TeamInvitation[] }>(
            `organizations/${teamId}/invitations`,
          )
        : { invitations: [] },
    ])
    return {
      team: detail.organization,
      members: detail.members,
      invitations: pending.invitations,
    }
  },
  invite: async (teamId: number, email: string) => {
    const { acceptToken, ...invitation } = await request<
      TeamInvitation & { acceptToken: string }
    >(`organizations/${teamId}/invitations`, post({ email }))
    if (!acceptToken)
      throw new Error('The server did not return an invitation token')
    return {
      invitation,
      url: `${location.origin}/workspace/invite?${new URLSearchParams({ token: acceptToken })}`,
    }
  },
  revokeInvite: (teamId: number, id: number) =>
    request<{ revoked: true }>(`organizations/${teamId}/invitations/${id}`, {
      method: 'DELETE',
    }),
  removeMember: (teamId: number, id: number) =>
    request<{ removed: true }>(`organizations/${teamId}/members/${id}`, {
      method: 'DELETE',
    }),
  acceptInvite: async (token: string) => {
    const detail = await request<OrganizationDetails>(
      `invitations/${encodeURIComponent(token)}/accept`,
      post({}),
    )
    activeTeamId = detail.organization.id
    return portalApi.session()
  },
  tickets: async (teamId: number, operator: boolean) =>
    operator
      ? portalApi.operatorTickets()
      : (
          await request<{ tickets: TicketRow[] }>(
            `organizations/${teamId}/support`,
          )
        ).tickets.map((value) => ticket(value)),
  operatorTickets: async () =>
    (await request<{ tickets: TicketRow[] }>('operator/support')).tickets.map(
      (value) => ticket(value),
    ),
  createTicket: async (
    teamId: number,
    value: {
      subject: string
      body: string
      kind: SupportTicket['kind']
      channel?: SupportTicket['channel']
      githubIssueUrl?: string
    },
  ) =>
    ticket(
      await request<TicketRow>(`organizations/${teamId}/support`, post(value)),
    ),
  ticket: async (id: number) => {
    const value = await request<{ ticket: TicketRow; replies: ReplyRow[] }>(
      `support/${id}`,
    )
    return ticket(value.ticket, value.replies)
  },
  reply: (id: number, body: string) =>
    request<{ id: number }>(`support/${id}/replies`, post({ body })),
  updateTicket: async (
    id: number,
    status: SupportTicket['status'],
    priority = 0,
  ) =>
    ticket(
      await request<TicketRow>(
        `operator/support/${id}`,
        patch({ status, priority }),
      ),
    ),
  plans: () => request<BillingPlans>('billing/plans'),
  checkout: (
    teamId: number,
    offer: Pick<BillingOffer, 'plan' | 'interval' | 'currency'>,
  ) =>
    request<
      | { mode: 'local'; updated: true; resumeUrl?: string }
      | { mode: 'stripe'; url: string }
    >(`billing/checkout?teamId=${teamId}`, post(offer)),
  manageBilling: (teamId: number) =>
    request<{ mode: 'stripe'; url: string }>(
      `billing/manage?teamId=${teamId}`,
      post({}),
    ),
  cancelBilling: (teamId: number) =>
    request<{ mode: 'local'; updated: true } | { mode: 'stripe'; url: string }>(
      `billing/cancel?teamId=${teamId}`,
      post({}),
    ),
}

let activeTeamId = 0
export function selectPortalTeam(id: number) {
  activeTeamId = id
}
function session(account: PortalAccount): PortalSession {
  const organization =
    account.organizations.find((item) => item.id === activeTeamId) ??
    account.organizations[0]
  if (!organization)
    throw new PortalApiError(
      'Create an organization before opening the dashboard',
      409,
    )
  activeTeamId = organization.id
  return {
    user: account.user,
    sharedIdentity: account.sharedIdentity,
    organizations: account.organizations,
    team: organization,
  }
}
