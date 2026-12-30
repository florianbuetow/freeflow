import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
  type SetStateAction,
} from 'react'
import {
  PortalApiError,
  portalApi,
  selectPortalTeam,
  type BillingOffer,
  type BillingPlans,
  type PortalSession,
  type SupportTicket,
  type TeamDetails,
} from './api'
import {
  BenefitSummary,
  IntroCallBenefit,
  PriorityFulfillment,
  SupportLedger,
} from '../benefits/client'
import './workspace.css'

type PortalRoute =
  | 'dashboard'
  | 'team'
  | 'account'
  | 'support'
  | 'plans'
  | 'sign-in'
  | 'invite'
  | 'email-signin'
  | 'reset-password'

function portalRoute(pathname: string): PortalRoute | undefined {
  switch (pathname.replace(/\/+$/, '')) {
    case '/workspace/plans':
      return 'plans'
    case '/workspace':
    case '/workspace/dashboard':
      return 'dashboard'
    case '/workspace/team':
      return 'team'
    case '/workspace/account':
      return 'account'
    case '/workspace/support':
      return 'support'
    case '/workspace/sign-in':
      return 'sign-in'
    case '/workspace/invite':
      return 'invite'
    case '/workspace/email-signin':
      return 'email-signin'
    case '/workspace/reset-password':
      return 'reset-password'
  }
}

function authDestination(url: URL, route: PortalRoute) {
  const target =
    route === 'sign-in' || route === 'email-signin'
      ? url.searchParams.get(route === 'sign-in' ? 'redirectTo' : 'returnTo')
      : url.pathname + url.search + url.hash
  if (!target?.startsWith('/workspace')) return '/workspace/dashboard'
  const destination = new URL(target, url.origin)
  const next = portalRoute(destination.pathname)
  if (
    destination.origin !== url.origin ||
    !next ||
    next === 'sign-in' ||
    next === 'email-signin' ||
    next === 'reset-password'
  )
    return '/workspace/dashboard'
  return '/workspace/' + next + destination.search + destination.hash
}

export default function WorkspaceApp({
  initialPath = '/workspace/dashboard',
  onNavigate,
}: {
  initialPath?: string
  onNavigate?: (path: string) => void
}) {
  const [url, setUrl] = useState(() => new URL(initialPath, location.origin))
  const route = portalRoute(url.pathname)
  if (!route || url.origin !== location.origin)
    throw new Error('Expected a portal destination')
  const [session, setSession] = useState<PortalSession | null>(null)
  const [loading, setLoading] = useState(true)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login')
  const [error, setError] = useState('')

  const navigate = useCallback(
    (href: string) => {
      setUrl(new URL(href, location.origin))
      setError('')
    },
    [setError, setUrl],
  )
  const open = (next: PortalRoute) => navigate('/workspace/' + next)
  const requireAuth = (mode: 'login' | 'signup') => {
    setAuthMode(mode)
    navigate(
      '/workspace/sign-in?' +
        new URLSearchParams({ redirectTo: authDestination(url, route) }),
    )
  }

  const authenticated = useCallback(
    (value: PortalSession, destination: string) => {
      setSession(value)
      setAuthMode('login')
      navigate(destination)
    },
    [navigate, setAuthMode, setSession],
  )
  const passwordReset = () => {
    setSession(null)
    setAuthMode('login')
    open('dashboard')
  }

  useEffect(() => {
    let active = true
    void portalApi
      .session()
      .then((value) => {
        if (!active) return
        setUrl((current) =>
          portalRoute(current.pathname) === 'sign-in'
            ? new URL(authDestination(current, 'sign-in'), current.origin)
            : current,
        )
        setSession(value)
      })
      .catch((reason: unknown) => {
        if (!active) return
        if (!(reason instanceof PortalApiError && reason.status === 401))
          setError(message(reason))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const logout = async () => {
    await portalApi.logout()
    setSession(null)
    setAuthMode('login')
  }

  const switchTeam = async (id: number) => {
    selectPortalTeam(id)
    try {
      setSession(await portalApi.session())
    } catch (reason) {
      setError(message(reason))
    }
  }

  if (loading)
    return (
      <main className="portal-loading" aria-busy="true">
        Opening your Freeflow workspace…
      </main>
    )

  if (route === 'email-signin' || route === 'reset-password')
    return (
      <TokenAuthScreen
        route={route}
        token={url.searchParams.get('token')}
        destination={authDestination(url, route)}
        error={error}
        onNavigate={onNavigate}
        onError={setError}
        onAuthenticated={authenticated}
        onPasswordReset={passwordReset}
      />
    )

  if (!session && route !== 'plans')
    return (
      <AuthScreen
        mode={authMode}
        inviteToken={route === 'invite' ? url.searchParams.get('token') : null}
        destination={authDestination(url, route)}
        error={error}
        onNavigate={onNavigate}
        onMode={setAuthMode}
        onError={setError}
        onAuthenticated={authenticated}
      />
    )

  return (
    <div className="portal-shell">
      <header className="portal-topbar">
        <PortalBrand onNavigate={onNavigate} />
        <span className="portal-product">Workspace demo</span>
        <nav aria-label="Account navigation">
          {session ? (
            <>
              {session.organizations.length > 1 && (
                <label className="portal-team-switcher">
                  Workspace
                  <select
                    aria-label="Active workspace"
                    value={session.team.id}
                    onChange={(event) =>
                      void switchTeam(Number(event.target.value))
                    }
                  >
                    {session.organizations.map((organization) => (
                      <option key={organization.id} value={organization.id}>
                        {organization.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button onClick={() => open('account')}>
                {session.user.name}
              </button>
              <button onClick={() => void logout()}>Log out</button>
            </>
          ) : (
            <button onClick={() => requireAuth('login')}>Log in</button>
          )}
        </nav>
      </header>
      <aside className="portal-sidebar">
        {session && (
          <>
            <NavButton
              active={route === 'dashboard'}
              onClick={() => open('dashboard')}
            >
              Overview
            </NavButton>
            <NavButton active={route === 'team'} onClick={() => open('team')}>
              Team
            </NavButton>
            <NavButton
              active={route === 'support'}
              onClick={() => open('support')}
            >
              Support
            </NavButton>
            <NavButton
              active={route === 'account'}
              onClick={() => open('account')}
            >
              Account
            </NavButton>
          </>
        )}
        <NavButton active={route === 'plans'} onClick={() => open('plans')}>
          Workspace billing
        </NavButton>
      </aside>
      <main className="portal-main">
        {error && (
          <p className="portal-alert" role="alert">
            {error}
          </p>
        )}
        {route === 'plans' ? (
          <PlansPage
            session={session}
            onSession={setSession}
            onError={setError}
            onRequireAuth={requireAuth}
          />
        ) : route === 'invite' && session ? (
          <section>
            <h1>Join a workspace</h1>
            <button
              onClick={() => {
                const token = url.searchParams.get('token')
                if (!token) {
                  setError('Invitation token is missing')
                  return
                }
                void portalApi
                  .acceptInvite(token)
                  .then((value) => {
                    setSession(value)
                    open('team')
                  })
                  .catch((reason: unknown) => setError(message(reason)))
              }}
            >
              Accept invitation
            </button>
          </section>
        ) : route === 'team' && session ? (
          <TeamPage
            key={session.team.id}
            session={session}
            onPlans={() => open('plans')}
            onSession={setSession}
            onError={setError}
          />
        ) : route === 'account' && session ? (
          <AccountPage
            session={session}
            onSession={setSession}
            onLogout={logout}
            onError={setError}
          />
        ) : route === 'support' && session ? (
          <SupportPage
            key={`${session.team.id}:${url.search}`}
            session={session}
            search={url.searchParams}
            onNewRequest={() => open('support')}
            onError={setError}
          />
        ) : session ? (
          <Dashboard
            session={session}
            navigate={navigate}
            onNavigate={onNavigate}
          />
        ) : null}
      </main>
    </div>
  )
}

function AuthScreen({
  mode,
  inviteToken,
  destination,
  error,
  onNavigate,
  onMode,
  onError,
  onAuthenticated,
}: {
  mode: 'login' | 'signup'
  inviteToken: string | null
  destination: string
  error: string
  onNavigate?: (path: string) => void
  onMode: (mode: 'login' | 'signup') => void
  onError: (message: string) => void
  onAuthenticated: (session: PortalSession, destination: string) => void
}) {
  const [providers, setProviders] = useState<Awaited<
    ReturnType<typeof portalApi.providers>
  > | null>(null)
  const [notice, setNotice] = useState('')
  useEffect(() => {
    void portalApi
      .providers()
      .then(setProviders)
      .catch((reason: unknown) => onError(message(reason)))
  }, [onError])
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onError('')
    const data = new FormData(event.currentTarget)
    try {
      const session =
        mode === 'login'
          ? await portalApi.login({
              email: required(data, 'email'),
              password: required(data, 'password'),
            })
          : await portalApi.signup({
              name: required(data, 'name'),
              email: required(data, 'email'),
              password: required(data, 'password'),
              teamName: required(data, 'teamName'),
            })
      const accepted = inviteToken
        ? await portalApi.acceptInvite(inviteToken)
        : session
      onAuthenticated(accepted, inviteToken ? '/workspace/team' : destination)
    } catch (reason) {
      onError(message(reason))
    }
  }
  return (
    <main className="portal-auth">
      <PortalBrand onNavigate={onNavigate} />
      <section>
        <span>Self-hosted workspace demo</span>
        <h1>{mode === 'login' ? 'Welcome back' : 'Create your workspace'}</h1>
        <p>
          {inviteToken
            ? 'Sign in with the invited email address to join the team.'
            : 'Explore workspace access, billing integrations and support workflows.'}
        </p>
        {error && (
          <p className="portal-alert" role="alert">
            {error}
          </p>
        )}
        {notice && <output className="portal-notice">{notice}</output>}
        <form onSubmit={(event) => void submit(event)}>
          {mode === 'signup' && (
            <>
              <Field name="name" label="Your name" autoComplete="name" />
              <Field name="teamName" label="Workspace name" />
            </>
          )}
          <Field name="email" label="Email" type="email" autoComplete="email" />
          <Field
            name="password"
            label="Password"
            type="password"
            autoComplete={
              mode === 'login' ? 'current-password' : 'new-password'
            }
            hint={mode === 'signup' ? 'Use at least 12 characters.' : undefined}
          />
          <button className="portal-primary" type="submit">
            {mode === 'login' ? 'Log in' : 'Create workspace'}
          </button>
          {mode === 'login' && providers?.email && (
            <button
              type="button"
              onClick={(event) => {
                const form = event.currentTarget.form
                if (!form)
                  throw new Error('Email sign-in button requires a form')
                void portalApi
                  .emailStart(
                    required(new FormData(form), 'email'),
                    destination,
                  )
                  .then(() =>
                    setNotice(
                      'Check your email for a single-use sign-in link.',
                    ),
                  )
                  .catch((reason: unknown) => onError(message(reason)))
              }}
            >
              Email me a sign-in link
            </button>
          )}
          {mode === 'login' && providers?.password && (
            <button
              type="button"
              onClick={(event) => {
                const form = event.currentTarget.form
                if (!form) throw new Error('Password recovery requires a form')
                void portalApi
                  .forgotPassword(required(new FormData(form), 'email'))
                  .then(() =>
                    setNotice(
                      'If the account exists, a reset link has been sent.',
                    ),
                  )
                  .catch((reason: unknown) => onError(message(reason)))
              }}
            >
              Forgot password
            </button>
          )}
        </form>
        {providers?.github && (
          <a
            className="portal-github"
            href={
              '/api/workspace/auth/github/start?' +
              new URLSearchParams({ returnTo: destination })
            }
          >
            Continue with GitHub
          </a>
        )}
        {providers?.oidc && (
          <a
            className="portal-github"
            href={
              '/api/workspace/auth/oidc/start?' +
              new URLSearchParams({ returnTo: destination })
            }
          >
            Continue with shared sign-in
          </a>
        )}
        <button
          className="portal-link"
          onClick={() => onMode(mode === 'login' ? 'signup' : 'login')}
        >
          {mode === 'login' ? 'Create an account' : 'I already have an account'}
        </button>
      </section>
    </main>
  )
}

function TokenAuthScreen({
  route,
  token,
  destination,
  error,
  onNavigate,
  onError,
  onAuthenticated,
  onPasswordReset,
}: {
  route: 'email-signin' | 'reset-password'
  token: string | null
  destination: string
  error: string
  onNavigate?: (path: string) => void
  onError: (message: string) => void
  onAuthenticated: (session: PortalSession, destination: string) => void
  onPasswordReset: () => void
}) {
  const [working, setWorking] = useState(
    route === 'email-signin' && Boolean(token),
  )
  const emailCompletion = useRef<Promise<PortalSession> | null>(null)
  useEffect(() => {
    if (route !== 'email-signin') return
    if (!token) {
      onError('The sign-in token is missing')
      return
    }
    let active = true
    // Both Strict Mode effect runs must share the same single-use token request.
    emailCompletion.current ??= portalApi.emailComplete(token)
    void emailCompletion.current
      .then((value) => {
        if (active) onAuthenticated(value, destination)
      })
      .catch((reason: unknown) => {
        if (!active) return
        onError(message(reason))
        setWorking(false)
      })
    return () => {
      active = false
    }
  }, [destination, onAuthenticated, onError, route, token])
  const reset = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setWorking(true)
    try {
      if (!token) throw new Error('The password reset token is missing')
      await portalApi.resetPassword(
        token,
        required(new FormData(event.currentTarget), 'password'),
      )
      onPasswordReset()
    } catch (reason) {
      onError(message(reason))
      setWorking(false)
    }
  }
  return (
    <main className="portal-auth">
      <PortalBrand onNavigate={onNavigate} />
      <section>
        <h1>
          {route === 'email-signin' ? 'Signing you in' : 'Set a new password'}
        </h1>
        {error && (
          <p className="portal-alert" role="alert">
            {error}
          </p>
        )}
        {route === 'email-signin' ? (
          <p aria-busy={working}>
            {working
              ? 'Validating this single-use link…'
              : 'This link could not be completed.'}
          </p>
        ) : (
          <form onSubmit={(event) => void reset(event)}>
            <Field
              name="password"
              label="New password"
              type="password"
              hint="Use at least 12 characters."
            />
            <button className="portal-primary" type="submit" disabled={working}>
              Reset password
            </button>
          </form>
        )}
      </section>
    </main>
  )
}

function Dashboard({
  session,
  navigate,
  onNavigate,
}: {
  session: PortalSession
  navigate: (href: string) => void
  onNavigate?: (path: string) => void
}) {
  const team = session.team
  const owner = team.role === 'owner'
  return (
    <>
      <PageHeading
        eyebrow={session.team.name}
        title={`Good to see you, ${session.user.name}`}
      >
        This self-hosted workspace has {session.team.seatLimit} total{' '}
        {session.team.seatLimit === 1 ? 'seat' : 'seats'}.
      </PageHeading>
      <div className="portal-grid">
        <ActionCard
          title="Examples"
          action="Browse examples"
          href="/"
          navigate={onNavigate}
        >
          Try live examples and read their implementation guides.
        </ActionCard>
        <ActionCard
          title="Team access"
          action={owner ? 'Invite or manage teammates' : 'View team members'}
          href="/workspace/team"
          navigate={navigate}
        >
          {owner
            ? 'See available seats, invite collaborators, and manage access.'
            : 'See who has access to this workspace.'}
        </ActionCard>
        <ActionCard
          title="Operator queue"
          action="Open workspace requests"
          href="/workspace/support"
          navigate={navigate}
        >
          Send a request to the operator of this self-hosted workspace.
        </ActionCard>
        <ActionCard
          title="Technical support"
          action="Contact support"
          href="/workspace/support?kind=technical"
          navigate={navigate}
        >
          Open a request with the operator of this self-hosted workspace.
        </ActionCard>
        <ActionCard
          title="Video support"
          action="Request video support"
          href="/workspace/support?kind=technical&channel=video"
          navigate={navigate}
        >
          Request video support from your workspace operator.
        </ActionCard>
      </div>
    </>
  )
}

function TeamPage({
  session,
  onPlans,
  onSession,
  onError,
}: {
  session: PortalSession
  onPlans: () => void
  onSession: Dispatch<SetStateAction<PortalSession | null>>
  onError: (message: string) => void
}) {
  const [details, setDetails] = useState<TeamDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [inviting, setInviting] = useState(false)
  const [inviteLinks, setInviteLinks] = useState<Record<number, string>>({})
  const [copied, setCopied] = useState('')
  const teamId = session.team.id
  const owner = session.team.role === 'owner'
  useEffect(() => {
    let active = true
    void portalApi
      .team(teamId, owner)
      .then((team) => {
        if (active) setDetails(team)
      })
      .catch((reason: unknown) => {
        if (active) onError(message(reason))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [onError, owner, teamId])

  if (loading) return <p aria-busy="true">Loading team…</p>
  if (!details) return null
  const reserved = details.invitations.length
  const available = Math.max(
    0,
    details.team.seatLimit - details.members.length - reserved,
  )
  const invite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    setInviting(true)
    onError('')
    try {
      const email = required(new FormData(form), 'email')
      const { invitation, url } = await portalApi.invite(teamId, email)
      setInviteLinks((links) => ({ ...links, [invitation.id]: url }))
      setDetails(
        (current) =>
          current && {
            ...current,
            invitations: [...current.invitations, invitation],
          },
      )
      form.reset()
    } catch (reason) {
      onError(message(reason))
    } finally {
      setInviting(false)
    }
  }
  return (
    <>
      <PageHeading eyebrow="Team" title={details.team.name}>
        {details.members.length} of {details.team.seatLimit} seats are assigned.
      </PageHeading>
      <section className="portal-panel portal-team-panel">
        <h2>Members</h2>
        {owner && (
          <output className="portal-seat-status">
            <strong>
              {available} {available === 1 ? 'seat' : 'seats'} available
            </strong>
            {reserved > 0 && (
              <span>
                {reserved} reserved by pending{' '}
                {reserved === 1 ? 'invitation' : 'invitations'}
              </span>
            )}
          </output>
        )}
        <ul className="portal-list">
          {details.members.map((member) => (
            <li key={member.id}>
              <span>
                <strong>{member.name}</strong>
                <small>
                  {member.email} · {member.role}
                </small>
              </span>
              {owner && member.role !== 'owner' && (
                <button
                  aria-label={`Remove ${member.email}`}
                  onClick={() => {
                    onError('')
                    void portalApi
                      .removeMember(teamId, member.id)
                      .then(() =>
                        setDetails(
                          (current) =>
                            current && {
                              ...current,
                              members: current.members.filter(
                                ({ id }) => id !== member.id,
                              ),
                            },
                        ),
                      )
                      .catch((reason: unknown) => onError(message(reason)))
                  }}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
        {owner &&
          (available > 0 ? (
            <form
              className="portal-inline-form portal-invite-form"
              onSubmit={(event) => void invite(event)}
            >
              <Field name="email" label="Invite by email" type="email" />
              <button
                className="portal-primary"
                type="submit"
                disabled={inviting}
              >
                {inviting ? 'Creating invite link…' : 'Create invite link'}
              </button>
            </form>
          ) : (
            <div className="portal-row-actions portal-seat-options">
              <span>
                {reserved > 0
                  ? 'Revoke an invitation to free a seat.'
                  : details.members.length > 1
                    ? 'Remove a member to free a seat.'
                    : 'Adjust the workspace seat limit.'}
              </span>
              <button onClick={onPlans}>Open workspace billing</button>
            </div>
          ))}
      </section>
      {owner && details.invitations.length > 0 && (
        <section className="portal-panel portal-team-panel">
          <h2>Pending invitations</h2>
          <ul className="portal-list">
            {details.invitations.map((invite) => {
              const url = inviteLinks[invite.id]
              return (
                <li key={invite.id}>
                  <span>
                    <strong>{invite.email}</strong>
                    <small>Expires {date(invite.expiresAt)}</small>
                  </span>
                  <span className="portal-row-actions">
                    {url && (
                      <>
                        <button
                          onClick={() => {
                            onError('')
                            void navigator.clipboard
                              .writeText(url)
                              .then(() => setCopied(url))
                              .catch((reason: unknown) =>
                                onError(message(reason)),
                              )
                          }}
                        >
                          {copied === url ? 'Copied' : 'Copy link'}
                        </button>
                        <a
                          href={`mailto:${encodeURIComponent(invite.email)}?subject=${encodeURIComponent(`Join ${details.team.name} on Freeflow`)}&body=${encodeURIComponent(`Use this invitation link to join the workspace:\n\n${url}`)}`}
                        >
                          Compose email
                        </a>
                      </>
                    )}
                    <button
                      onClick={() => {
                        onError('')
                        void portalApi
                          .revokeInvite(teamId, invite.id)
                          .then(() =>
                            setDetails(
                              (current) =>
                                current && {
                                  ...current,
                                  invitations: current.invitations.filter(
                                    ({ id }) => id !== invite.id,
                                  ),
                                },
                            ),
                          )
                          .catch((reason: unknown) => onError(message(reason)))
                      }}
                    >
                      Revoke
                    </button>
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      {owner && (
        <form
          className="portal-panel portal-inline-form"
          onSubmit={(event) => {
            event.preventDefault()
            onError('')
            void portalApi
              .updateOrganization(
                teamId,
                required(new FormData(event.currentTarget), 'name'),
              )
              .then(({ organization }) => {
                setDetails(
                  (current) => current && { ...current, team: organization },
                )
                onSession(
                  (current) =>
                    current && {
                      ...current,
                      team:
                        current.team.id === organization.id
                          ? organization
                          : current.team,
                      organizations: current.organizations.map((team) =>
                        team.id === organization.id ? organization : team,
                      ),
                    },
                )
              })
              .catch((reason: unknown) => onError(message(reason)))
          }}
        >
          <Field
            name="name"
            label="Workspace name"
            defaultValue={details.team.name}
          />
          <button type="submit">Rename workspace</button>
        </form>
      )}
      {owner && (
        <form
          className="portal-panel portal-inline-form"
          onSubmit={(event) => {
            event.preventDefault()
            onError('')
            void portalApi
              .createOrganization(
                required(new FormData(event.currentTarget), 'name'),
              )
              .then(async (created) => {
                selectPortalTeam(created.organization.id)
                onSession(await portalApi.session())
              })
              .catch((reason: unknown) => onError(message(reason)))
          }}
        >
          <Field name="name" label="New workspace" />
          <button type="submit">Create workspace</button>
        </form>
      )}
    </>
  )
}

function AccountPage({
  session,
  onSession,
  onLogout,
  onError,
}: {
  session: PortalSession
  onSession: (session: PortalSession) => void
  onLogout: () => Promise<void>
  onError: (message: string) => void
}) {
  return (
    <>
      <PageHeading eyebrow="Account" title="Profile and security">
        Your immutable user ID is {session.user.id}. Operators are provisioned
        by server configuration.
      </PageHeading>
      <div className="portal-benefits-grid">
        <BenefitSummary teamId={session.team.id} onError={onError} />
        <SupportLedger
          teamId={session.team.id}
          operator={session.user.operator}
          onError={onError}
        />
      </div>
      {session.sharedIdentity && (
        <section className="portal-panel">
          <h2>Shared sign-in</h2>
          {session.sharedIdentity.linked ? (
            <button
              onClick={() =>
                void portalApi
                  .unlinkOidc()
                  .then(() => portalApi.session())
                  .then(onSession)
                  .catch((reason: unknown) => onError(message(reason)))
              }
            >
              Unlink shared sign-in
            </button>
          ) : (
            <a href="/api/workspace/auth/oidc/start?returnTo=%2Fworkspace%2Faccount">
              Link shared sign-in
            </a>
          )}
        </section>
      )}
      <form
        className="portal-panel portal-form"
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          void portalApi
            .updateAccount({
              name: required(data, 'name'),
              email: required(data, 'email'),
            })
            .then(onSession)
            .catch((reason: unknown) => onError(message(reason)))
        }}
      >
        <h2>Profile</h2>
        <Field name="name" label="Name" defaultValue={session.user.name} />
        <Field
          name="email"
          label="Email"
          type="email"
          defaultValue={session.user.email}
        />
        <button className="portal-primary" type="submit">
          Save profile
        </button>
      </form>
      <form
        className="portal-panel portal-form"
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          void portalApi
            .changePassword({
              currentPassword: required(data, 'currentPassword'),
              password: required(data, 'password'),
            })
            .then(() => event.currentTarget.reset())
            .catch((reason: unknown) => onError(message(reason)))
        }}
      >
        <h2>Change password</h2>
        <Field
          name="currentPassword"
          label="Current password"
          type="password"
        />
        <Field
          name="password"
          label="New password"
          type="password"
          hint="Use at least 12 characters."
        />
        <button type="submit">Update password</button>
      </form>
      <form
        className="portal-panel portal-form portal-danger"
        onSubmit={(event) => {
          event.preventDefault()
          const password = required(
            new FormData(event.currentTarget),
            'password',
          )
          if (
            !confirm(
              'Delete this account and any owned workspace? This cannot be undone.',
            )
          )
            return
          void portalApi
            .deleteAccount(password)
            .then(onLogout)
            .catch((reason: unknown) => onError(message(reason)))
        }}
      >
        <h2>Delete account</h2>
        <p>
          Owned workspace data, invitations and support threads will be removed.
        </p>
        <Field name="password" label="Confirm password" type="password" />
        <button type="submit">Delete account</button>
      </form>
    </>
  )
}

function PlansPage({
  session,
  onSession,
  onError,
  onRequireAuth,
}: {
  session: PortalSession | null
  onSession: (session: PortalSession) => void
  onError: (message: string) => void
  onRequireAuth: (mode: 'login' | 'signup') => void
}) {
  const [plans, setPlans] = useState<BillingPlans | null>(null)
  const [currency, setCurrency] = useState('usd')
  const [interval, setInterval] = useState<'month' | 'year'>('year')
  useEffect(() => {
    void portalApi
      .plans()
      .then((value) => {
        setPlans(value)
        const first = value.offers[0]
        if (first) {
          setCurrency(first.currency)
          setInterval(first.interval)
        }
      })
      .catch((reason: unknown) => onError(message(reason)))
  }, [onError])
  const purchase = async (offer: BillingOffer) => {
    if (!session) {
      onRequireAuth('signup')
      return
    }
    try {
      const result = await portalApi.checkout(session.team.id, {
        plan: offer.plan,
        interval,
        currency,
      })
      if (result.mode === 'stripe') location.assign(result.url)
      else {
        onSession(await portalApi.session())
      }
    } catch (reason) {
      onError(message(reason))
    }
  }
  const cancel = async () => {
    if (!session) return
    try {
      const result = await portalApi.cancelBilling(session.team.id)
      if (result.mode === 'stripe') location.assign(result.url)
      else onSession(await portalApi.session())
    } catch (reason) {
      onError(message(reason))
    }
  }
  if (!plans) return <p aria-busy="true">Loading plans…</p>
  const offers = plans.offers.filter(
    (offer) => offer.interval === interval && offer.currency === currency,
  )
  return (
    <>
      <PageHeading
        eyebrow="Self-hosted workspace"
        title={
          plans.mode === 'local'
            ? 'Billing integration simulation'
            : 'Workspace billing with Stripe'
        }
      >
        {plans.mode === 'local'
          ? 'This local demonstration changes sample seat limits only. No payment is collected and it does not affect Freeflow library access.'
          : 'This self-hosted installation uses Stripe. Checkout may charge your payment method for workspace seats. All Freeflow examples and downloads remain public.'}
      </PageHeading>
      <div className="portal-plan-controls">
        <label>
          Billing period
          <select
            value={interval}
            onChange={(event) =>
              setInterval(event.target.value as typeof interval)
            }
          >
            <option value="year">Yearly</option>
            <option value="month">Monthly</option>
          </select>
        </label>
        <label>
          Currency
          <select
            value={currency}
            onChange={(event) => setCurrency(event.target.value)}
          >
            {[...new Set(plans.offers.map((offer) => offer.currency))].map(
              (value) => (
                <option key={value}>{value}</option>
              ),
            )}
          </select>
        </label>
      </div>
      <div className="portal-plans">
        {offers.map((offer) => (
          <article key={offer.plan}>
            <span>
              {plans.mode === 'local'
                ? 'Sample configuration'
                : 'Operator configuration'}
            </span>
            <h2>{offer.seats}-seat workspace</h2>
            <strong>
              {offer.amount === null ? (
                'Configured locally'
              ) : (
                <>
                  {money(offer.amount, offer.currency)}
                  <small> / {offer.interval}</small>
                </>
              )}
            </strong>
            <p>{offer.seats} seats including the owner</p>
            <ul>
              <li>Self-hosted team accounts</li>
              <li>Workspace invitation workflow</li>
              <li>Operator-managed request queue</li>
            </ul>
            <button
              className="portal-primary"
              disabled={
                session?.team.plan === offer.plan &&
                session.team.status === 'active'
              }
              onClick={() => void purchase(offer)}
            >
              {session?.team.plan === offer.plan
                ? 'Current configuration'
                : session
                  ? plans.mode === 'local'
                    ? 'Apply sample configuration'
                    : 'Continue to Stripe'
                  : 'Create account'}
            </button>
          </article>
        ))}
      </div>
      {session?.team.role === 'owner' && session.team.plan !== 'solo' && (
        <div className="portal-billing-actions">
          {plans.mode === 'stripe' && (
            <button
              onClick={() =>
                void portalApi
                  .manageBilling(session.team.id)
                  .then((result) => location.assign(result.url))
                  .catch((reason: unknown) => onError(message(reason)))
              }
            >
              Manage billing
            </button>
          )}
          <button onClick={() => void cancel()}>
            {plans.mode === 'local'
              ? 'Reset sample configuration'
              : 'Cancel subscription'}
          </button>
        </div>
      )}
    </>
  )
}

function SupportPage({
  session,
  search,
  onNewRequest,
  onError,
}: {
  session: PortalSession
  search: URLSearchParams
  onNewRequest: () => void
  onError: (message: string) => void
}) {
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [selected, setSelected] = useState<SupportTicket | null>(null)
  const [operatorQueue, setOperatorQueue] = useState(false)
  const [operator, setOperator] = useState(session.user.operator)
  const [loadingTicket, setLoadingTicket] = useState(search.has('ticket'))
  const ticketId = search.get('ticket')
  useEffect(() => {
    let active = true
    void portalApi
      .tickets(session.team.id, operatorQueue && operator)
      .then((items) => {
        if (active) setTickets(items)
      })
      .catch((reason: unknown) => {
        if (active) onError(message(reason))
      })
    return () => {
      active = false
    }
  }, [onError, operatorQueue, operator, session.team.id])
  useEffect(() => {
    if (ticketId === null) return
    const id = Number(ticketId)
    let active = true
    const load = async () => {
      try {
        if (!/^[1-9]\d*$/.test(ticketId) || !Number.isSafeInteger(id))
          throw new Error('Invalid support request link')
        const ticket = await portalApi.ticket(id)
        if (active) setSelected(ticket)
      } catch (reason) {
        if (active) onError(message(reason))
      } finally {
        if (active) setLoadingTicket(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [onError, ticketId])
  useEffect(() => {
    if (!session.user.operator) return
    let active = true
    void portalApi
      .operatorTickets()
      .then((items) => {
        if (active) {
          setOperator(true)
          if (operatorQueue) setTickets(items)
        }
      })
      .catch((reason: unknown) => {
        if (
          active &&
          !(reason instanceof PortalApiError && reason.status === 403)
        )
          onError(message(reason))
      })
    return () => {
      active = false
    }
  }, [onError, operatorQueue, session.user.operator])
  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    onError('')
    try {
      const kind = requestKind(required(data, 'kind'))
      const channel = data.get('channel')
      const ticket = await portalApi.createTicket(session.team.id, {
        ...(kind === 'technical' &&
          (channel === 'voice' || channel === 'video') && { channel }),
        subject: required(data, 'subject'),
        body: required(data, 'body'),
        kind,
        ...(kind === 'priority_issue' && {
          githubIssueUrl: required(data, 'githubIssueUrl'),
        }),
      })
      setTickets((items) => [ticket, ...items])
      setSelected(ticket)
    } catch (reason) {
      onError(message(reason))
    }
  }
  return (
    <>
      <PageHeading
        eyebrow="Workspace requests"
        title="Contact this installation's operator"
      >
        Create and track requests for {session.team.name} in this workspace.
      </PageHeading>
      <BenefitSummary teamId={session.team.id} onError={onError} />
      {operator && (
        <label className="portal-operator-switch">
          <input
            type="checkbox"
            checked={operatorQueue}
            onChange={(event) => setOperatorQueue(event.target.checked)}
          />
          Operator queue
        </label>
      )}
      <div className="portal-support-layout">
        <section className="portal-panel">
          <h2>{operatorQueue ? 'Operator queue' : 'Your support requests'}</h2>
          <ul className="portal-ticket-list">
            {tickets.map((ticket) => (
              <li key={ticket.id}>
                <button
                  className={selected?.id === ticket.id ? 'active' : ''}
                  onClick={() =>
                    void portalApi
                      .ticket(ticket.id)
                      .then(setSelected)
                      .catch((reason: unknown) => onError(message(reason)))
                  }
                >
                  <strong>{ticket.subject}</strong>
                  <span>
                    {ticket.kind.replace('_', ' ')} · {ticket.status}
                    {ticket.channel && ' · ' + ticket.channel + ' call'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="portal-panel">
          {loadingTicket ? (
            <p aria-busy="true">Opening support request…</p>
          ) : selected ? (
            <>
              <button
                onClick={() => {
                  if (ticketId === null) setSelected(null)
                  onNewRequest()
                }}
              >
                New request
              </button>
              <TicketThread
                key={selected.id}
                teamId={selected.teamId}
                ticket={selected}
                operator={operator}
                onTicket={setSelected}
                onError={onError}
              />
            </>
          ) : (
            <TicketComposer
              focusHeading={search.has('kind')}
              initialKind={requestKind(search.get('kind'))}
              initialChannel={
                search.get('channel') === 'video' ? 'video' : 'email'
              }
              onSubmit={create}
            />
          )}
        </section>
      </div>
    </>
  )
}

function requestKind(value: string | null): SupportTicket['kind'] {
  return value === 'intro_call' || value === 'priority_issue'
    ? value
    : 'technical'
}

function TicketComposer({
  focusHeading,
  initialKind,
  initialChannel,
  onSubmit,
}: {
  focusHeading: boolean
  initialChannel: 'video' | 'email'
  initialKind: SupportTicket['kind']
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>
}) {
  const [kind, setKind] = useState(initialKind)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focusHeading) heading.current?.focus()
  }, [focusHeading])
  return (
    <form className="portal-form" onSubmit={(event) => void onSubmit(event)}>
      <h2 ref={heading} tabIndex={-1}>
        New request
      </h2>
      <label>
        Request type
        <select
          name="kind"
          value={kind}
          onChange={(event) => setKind(requestKind(event.target.value))}
        >
          <option value="technical">Operator request</option>
          <option value="priority_issue">GitHub issue action</option>
          <option value="intro_call">Introduction call</option>
        </select>
      </label>
      {kind === 'technical' && (
        <label>
          Contact method
          <select name="channel" defaultValue={initialChannel}>
            <option value="email">Email</option>
            <option value="voice">Voice call</option>
            <option value="video">Video call</option>
          </select>
        </label>
      )}
      {kind === 'priority_issue' && (
        <Field name="githubIssueUrl" label="GitHub issue URL" type="url" />
      )}
      <Field name="subject" label="Subject" />
      <label>
        Details
        <textarea name="body" required rows={7} />
      </label>
      <button className="portal-primary" type="submit">
        Create request
      </button>
    </form>
  )
}

function TicketThread({
  teamId,
  ticket,
  operator,
  onTicket,
  onError,
}: {
  teamId: number
  ticket: SupportTicket
  operator: boolean
  onTicket: (ticket: SupportTicket) => void
  onError: (message: string) => void
}) {
  const reply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    onError('')
    try {
      await portalApi.reply(ticket.id, required(new FormData(form), 'body'))
      onTicket(await portalApi.ticket(ticket.id))
      form.reset()
    } catch (reason) {
      onError(message(reason))
    }
  }
  return (
    <article className="portal-thread">
      <span>
        {ticket.kind.replace('_', ' ')} · {ticket.status}
        {ticket.channel && ' · ' + ticket.channel + ' call'}
      </span>
      <h2>{ticket.subject}</h2>
      <p>{ticket.body}</p>
      {ticket.githubIssueUrl && (
        <a href={ticket.githubIssueUrl} target="_blank" rel="noreferrer">
          Open GitHub issue
        </a>
      )}
      {ticket.kind === 'priority_issue' && ticket.githubIssueUrl && (
        <PriorityFulfillment
          ticketId={ticket.id}
          issueUrl={ticket.githubIssueUrl}
          operator={operator}
          onError={onError}
        />
      )}
      {ticket.kind === 'intro_call' && (
        <IntroCallBenefit
          teamId={teamId}
          ticketId={ticket.id}
          operator={operator}
          onError={onError}
        />
      )}
      <ol>
        {ticket.replies.map((item) => (
          <li key={item.id}>
            <strong>{item.authorName}</strong>
            <p>{item.body}</p>
            <small>{date(item.createdAt)}</small>
          </li>
        ))}
      </ol>
      <form onSubmit={(event) => void reply(event)}>
        <label>
          Reply
          <textarea name="body" rows={4} required />
        </label>
        <button className="portal-primary" type="submit">
          Send reply
        </button>
      </form>
      {operator && (
        <div className="portal-row-actions">
          <label>
            Priority
            <select
              aria-label="Request priority"
              value={ticket.priority}
              onChange={(event) =>
                void portalApi
                  .updateTicket(
                    ticket.id,
                    ticket.status,
                    Number(event.target.value),
                  )
                  .then(onTicket)
                  .catch((reason: unknown) => onError(message(reason)))
              }
            >
              <option value="0">Normal</option>
              <option value="1">Elevated</option>
              <option value="2">High</option>
              <option value="3">Urgent</option>
            </select>
          </label>
          <button
            onClick={() =>
              void portalApi
                .updateTicket(ticket.id, 'pending', ticket.priority)
                .then(onTicket)
                .catch((reason: unknown) => onError(message(reason)))
            }
          >
            Mark pending
          </button>
          <button
            onClick={() =>
              void portalApi
                .updateTicket(ticket.id, 'closed', ticket.priority)
                .then(onTicket)
                .catch((reason: unknown) => onError(message(reason)))
            }
          >
            Close request
          </button>
        </div>
      )}
    </article>
  )
}

function PageHeading({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string
  title: string
  children: ReactNode
}) {
  return (
    <header className="portal-heading">
      <span>{eyebrow}</span>
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  )
}

function NavButton({
  active,
  children,
  onClick,
}: {
  active: boolean
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button aria-current={active ? 'page' : undefined} onClick={onClick}>
      {children}
    </button>
  )
}

function ActionCard({
  title,
  action,
  children,
  href,
  navigate,
}: {
  title: string
  action: string
  children: ReactNode
  href: string
  navigate?: (href: string) => void
}) {
  return (
    <article className="portal-card">
      <h2>{title}</h2>
      <p>{children}</p>
      <PortalLink href={href} navigate={navigate}>
        {action} <span aria-hidden="true">→</span>
      </PortalLink>
    </article>
  )
}

function PortalBrand({ onNavigate }: { onNavigate?: (path: string) => void }) {
  return (
    <PortalLink className="portal-brand" href="/" navigate={onNavigate}>
      <img alt="" src="/favicon.svg" />
      Freeflow
    </PortalLink>
  )
}

function PortalLink({
  href,
  navigate,
  children,
  className,
}: {
  href: string
  navigate?: (path: string) => void
  children: ReactNode
  className?: string
}) {
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (
      !navigate ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey
    )
      return
    event.preventDefault()
    navigate(href)
  }
  return (
    <a className={className} href={navigate ? '/' : href} onClick={follow}>
      {children}
    </a>
  )
}

function Field({
  name,
  label,
  hint,
  ...input
}: { name: string; label: string; hint?: string } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'name'
>) {
  return (
    <label>
      {label}
      <input name={name} required {...input} />
      {hint && <small>{hint}</small>}
    </label>
  )
}

function required(data: FormData, key: string) {
  const value = data.get(key)
  if (typeof value !== 'string' || value.trim().length === 0)
    throw new Error(`${key} is required`)
  return value.trim()
}

function message(reason: unknown) {
  return reason instanceof Error ? reason.message : String(reason)
}

function date(value: number) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(
    new Date(value),
  )
}

function money(amount: number, currency: string) {
  const formatter = new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: currency.toUpperCase(),
  })
  const digits = formatter.resolvedOptions().maximumFractionDigits
  if (digits === undefined)
    throw new Error('Currency formatter omitted fraction digits')
  return formatter.format(amount / 10 ** digits)
}
