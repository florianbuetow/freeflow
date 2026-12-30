import { Readable } from 'node:stream'
import type { IncomingMessage, ServerResponse } from 'node:http'
import Stripe from 'stripe'
import { expect, it, vi } from 'vitest'
import { billingConfig } from './config'
import { createBillingHandler, createStripeGateway } from './handler'
import type {
  BillingHandler,
  BillingHooks,
  PortalBillingContext,
} from './contracts'
const owner: PortalBillingContext = {
  teamId: 17,
  ownerEmail: 'owner@example.test',
  customerId: null,
  subscriptionId: null,
  status: 'active',
  plan: 'solo',
  seatLimit: 1,
}
function hooks(value = owner) {
  return {
    getOwner: vi.fn(() => value),
    bindCustomer: vi.fn((_teamId: number, id: string) => id),
    applyEvent: vi.fn(() => ({ applied: true })),
  } satisfies BillingHooks
}
const price = {
  plan: 'team',
  interval: 'month',
  currency: 'usd',
  priceId: 'price_123',
}
const env = {
  FREEFLOW_BILLING_MODE: 'stripe',
  FREEFLOW_PUBLIC_URL: 'https://freeflow.example',
  FREEFLOW_STRIPE_SECRET_KEY: 'sk_test_example',
  FREEFLOW_STRIPE_WEBHOOK_SECRET: 'whsec_testing',
  FREEFLOW_STRIPE_PRICES: JSON.stringify([price]),
}
async function request(
  handle: BillingHandler,
  path: string,
  method: string,
  body: string,
  h: BillingHooks,
  signature?: string,
) {
  const req = Object.assign(Readable.from([Buffer.from(body)]), {
    method,
    url: '/api/workspace/billing/' + path + '?teamId=17',
    headers: signature ? { 'stripe-signature': signature } : {},
  }) as IncomingMessage
  let status = 0,
    text = ''
  const res = {
    writeHead(code: number) {
      status = code
    },
    end(value: string) {
      text = value
    },
  } as unknown as ServerResponse
  await handle(req, res, h)
  return { status, body: JSON.parse(text) }
}
it('activates and cancels local plans without contacting a payment provider', async () => {
  const gateway = vi.fn(),
    h = hooks(),
    handle = createBillingHandler({}, gateway)
  const plans = await request(handle, 'plans', 'GET', '', h)
  expect(plans.body.offers).toHaveLength(4)
  expect(plans.body.mode).toBe('local')
  expect(h.getOwner).not.toHaveBeenCalled()
  expect(
    (await request(handle, 'checkout', 'POST', JSON.stringify(price), h)).body,
  ).toEqual({
    mode: 'local',
    updated: true,
  })
  expect(h.applyEvent).toHaveBeenLastCalledWith(
    expect.objectContaining({
      plan: 'team',
      teamId: 17,
      seatLimit: 6,
      customerId: null,
    }),
  )
  await request(handle, 'cancel', 'POST', '', h)
  expect(h.applyEvent).toHaveBeenLastCalledWith(
    expect.objectContaining({ plan: 'solo', seatLimit: 1 }),
  )
  expect((await request(handle, 'manage', 'POST', '', h)).status).toBe(409)
  expect((await request(handle, 'webhook', 'POST', '{}', h)).status).toBe(404)
  expect(gateway).not.toHaveBeenCalled()
  expect(
    (await request(handle, 'checkout', 'POST', JSON.stringify(price), h))
      .status,
  ).toBe(200)
})
function stripeTransport() {
  const calls: { path: string; data: URLSearchParams }[] = []
  const transport = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : input.url,
      ).pathname
      calls.push({ path, data: new URLSearchParams(String(init?.body ?? '')) })
      const response: Record<string, unknown> = {
        '/v1/prices/price_123': {
          id: 'price_123',
          object: 'price',
          active: true,
          currency: 'usd',
          unit_amount: 900,
          recurring: { interval: 'month' },
        },
        '/v1/subscriptions': { object: 'list', data: [], has_more: false },
        '/v1/customers': { id: 'cus_1', object: 'customer' },
        '/v1/checkout/sessions':
          init?.method?.toUpperCase() === 'GET'
            ? { object: 'list', data: [], has_more: false }
            : {
                id: 'cs_test',
                object: 'checkout.session',
                url: 'https://checkout.stripe.test/session',
              },
        '/v1/billing_portal/sessions': {
          id: 'bps_1',
          object: 'billing_portal.session',
          url: 'https://billing.stripe.test/session',
        },
      }
      return Response.json(
        response[path] ?? { error: { message: 'Unknown path' } },
        {
          status: response[path] ? 200 : 404,
          headers: { 'request-id': 'req_test' },
        },
      )
    },
  )
  const sdk = new Stripe(env.FREEFLOW_STRIPE_SECRET_KEY, {
    httpClient: Stripe.createFetchHttpClient(transport),
    maxNetworkRetries: 0,
  })
  return {
    calls,
    sdk,
    handle: createBillingHandler(env, (c) => createStripeGateway(c, sdk)),
  }
}
it('uses configured verified prices for hosted checkout and customer management', async () => {
  const { calls, handle } = stripeTransport(),
    h = hooks()
  expect((await request(handle, 'plans', 'GET', '', h)).body.offers).toEqual([
    {
      plan: 'team',
      interval: 'month',
      currency: 'usd',
      amount: 900,
      seats: 6,
    },
  ])
  await request(handle, 'plans', 'GET', '', h)
  expect(calls).toHaveLength(1)
  const checkout = await request(
    handle,
    'checkout',
    'POST',
    JSON.stringify(price),
    h,
  )
  expect(checkout.body.url).toBe('https://checkout.stripe.test/session')
  expect(h.bindCustomer).toHaveBeenCalledWith(17, 'cus_1')
  const params = calls.find(
    (c) => c.path.endsWith('/checkout/sessions') && c.data.has('customer'),
  )!.data
  expect(params.get('customer')).toBe('cus_1')
  expect(params.get('subscription_data[metadata][freeflowTeamId]')).toBe('17')
  expect(params.get('line_items[0][price]')).toBe('price_123')
  expect(params.has('discounts[0][coupon]')).toBe(false)
  expect(params.get('success_url')).toBe(
    'https://freeflow.example/workspace/account?checkout=success',
  )
  expect(params.get('cancel_url')).toBe(
    'https://freeflow.example/workspace/plans?checkout=cancelled',
  )
  expect(h.applyEvent).not.toHaveBeenCalled()
  const active = hooks({
    ...owner,
    customerId: 'cus_1',
    subscriptionId: 'sub_1',
    status: 'active',
  })
  expect(
    (await request(handle, 'checkout', 'POST', JSON.stringify(price), active))
      .status,
  ).toBe(409)
  expect((await request(handle, 'manage', 'POST', '', active)).body.url).toBe(
    'https://billing.stripe.test/session',
  )
  expect((await request(handle, 'cancel', 'POST', '', active)).status).toBe(409)
})

it('allows only one checkout preparation per team at a time', async () => {
  let release: (() => void) | undefined
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  const gateway = {
    price: vi.fn(),
    manage: vi.fn(),
    event: vi.fn(),
    checkout: vi.fn(async () => {
      await pending
      return 'https://checkout.stripe.test/session'
    }),
  }
  const handle = createBillingHandler(env, () => gateway)
  const h = hooks()
  const first = request(handle, 'checkout', 'POST', JSON.stringify(price), h)
  await vi.waitFor(() => expect(gateway.checkout).toHaveBeenCalledOnce())
  expect(
    (await request(handle, 'checkout', 'POST', JSON.stringify(price), h))
      .status,
  ).toBe(409)
  release?.()
  expect((await first).body.url).toBe('https://checkout.stripe.test/session')
})
it('grants seats only from signed subscription events for this installation', async () => {
  const { sdk, handle } = stripeTransport(),
    h = hooks(),
    config = billingConfig(env)
  if (config.mode !== 'stripe')
    throw new Error('Stripe fixture must use Stripe')
  const payload = (status: string, instance = config.instance) =>
    JSON.stringify({
      id: 'evt_' + status,
      type:
        status === 'canceled'
          ? 'customer.subscription.deleted'
          : 'customer.subscription.updated',
      created: Math.floor(Date.now() / 1000),
      data: {
        object: {
          id: 'sub_1',
          customer: 'cus_1',
          status,
          metadata: { freeflowInstance: instance, freeflowTeamId: '17' },
          items: { data: [{ price: { id: 'price_123' } }] },
        },
      },
    })
  async function deliver(body: string) {
    const sig = sdk.webhooks.generateTestHeaderString({
      payload: body,
      secret: config.mode === 'stripe' ? config.webhookSecret : '',
    })
    return request(handle, 'webhook', 'POST', body, h, sig)
  }
  expect(
    (
      await request(
        handle,
        'webhook',
        'POST',
        payload('active'),
        h,
        'incorrect',
      )
    ).status,
  ).toBe(400)
  await deliver(payload('active', 'another-installation'))
  expect(h.applyEvent).not.toHaveBeenCalled()
  await deliver(payload('active'))
  expect(h.applyEvent).toHaveBeenLastCalledWith(
    expect.objectContaining({
      plan: 'team',
      customerId: 'cus_1',
      subscriptionId: 'sub_1',
      seatLimit: 6,
    }),
  )
  await deliver(payload('canceled'))
  expect(h.applyEvent).toHaveBeenLastCalledWith(
    expect.objectContaining({
      plan: 'solo',
      subscriptionId: null,
      seatLimit: 1,
    }),
  )
  expect(h.getOwner).not.toHaveBeenCalled()
})
it('rejects invalid configurations, offers and methods without issuing checkout', async () => {
  const h = hooks(),
    handle = createBillingHandler({})
  expect((await request(handle, 'plans', 'POST', '', h)).status).toBe(405)
  expect((await request(handle, 'unknown', 'POST', '', h)).status).toBe(404)
  expect((await request(handle, 'checkout', 'GET', '', h)).status).toBe(405)
  expect((await request(handle, 'checkout', 'POST', '{}', h)).status).toBe(400)
  expect(
    (
      await request(
        createBillingHandler({ FREEFLOW_BILLING_MODE: 'error' }),
        'plans',
        'GET',
        '',
        h,
      )
    ).status,
  ).toBe(503)
  expect(() =>
    billingConfig({ ...env, FREEFLOW_PUBLIC_URL: 'http://example.test/' }),
  ).toThrow('HTTPS')
  expect(() =>
    billingConfig({ ...env, FREEFLOW_STRIPE_PRICES: '[]' }),
  ).toThrow()
  expect(() =>
    billingConfig({
      ...env,
      FREEFLOW_STRIPE_PRICES: JSON.stringify([price, price]),
    }),
  ).toThrow('unique')
})
