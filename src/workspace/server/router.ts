import type { IncomingMessage, ServerResponse } from 'node:http'
import { HttpError } from '../../server/http.js'

type RouteAccess = 'public' | 'user' | 'operator'

interface RouteContext<User> {
  request: IncomingMessage
  response: ServerResponse
  url: URL
  path: string
  params: Record<string, string>
  user: User | undefined
}

export interface RouteDefinition<User> {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | '*'
  pattern: string | RegExp
  access: RouteAccess
  csrfExempt?: boolean
  handler: (context: RouteContext<User>) => Promise<void> | void
}

export async function dispatchRoutes<User>(
  routes: readonly RouteDefinition<User>[],
  options: {
    request: IncomingMessage
    response: ServerResponse
    url: URL
    path: string
    isWrite: (request: IncomingMessage) => boolean
    assertSameOrigin: (request: IncomingMessage) => void
    authenticate: (request: IncomingMessage) => User
    isOperator: (user: User) => boolean
  },
): Promise<boolean> {
  const method = options.request.method ?? 'GET'
  for (const route of routes) {
    if (route.method !== '*' && route.method !== method) continue
    let params: Record<string, string> | null = null
    if (typeof route.pattern === 'string') {
      if (route.pattern === options.path) params = {}
    } else {
      const match = route.pattern.exec(options.path)
      if (match) params = { ...(match.groups ?? {}) }
    }
    if (!params) continue

    if (options.isWrite(options.request) && !route.csrfExempt) {
      options.assertSameOrigin(options.request)
    }
    let user: User | undefined
    if (route.access === 'user' || route.access === 'operator') {
      user = options.authenticate(options.request)
      if (route.access === 'operator' && !options.isOperator(user)) {
        throw new HttpError('Operator access is required', 403)
      }
    }
    await route.handler({
      request: options.request,
      response: options.response,
      url: options.url,
      path: options.path,
      params,
      user,
    })
    return true
  }
  return false
}
