import { createHash, randomUUID } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import Stripe from 'stripe'
import { readJsonBody, sendJson } from '../../export/httpJson.js'
import {
  billingConfig,
  type BillingConfig,
  type PriceSelection,
} from './config.js'
import { planCatalog, type Plan } from './plans.js'
import type {
  BillingHandler,
  BillingHooks,
  BillingEvent,
  PlanOffer,
  PortalBillingContext,
} from './contracts.js'
type StripeConfig = Extract<BillingConfig, { mode: 'stripe' }>
const offersLocal: PlanOffer[] = (['pair', 'team'] as const).flatMap((plan) =>
  (['month', 'year'] as const).map((interval) => ({
    plan,
    interval,
    currency: 'usd',
    amount: null,
    seats: planCatalog[plan],
  })),
)
interface Gateway {
  price: (id: string) => Promise<{
    active: boolean
    currency: string
    interval: string | undefined
    amount: number | null
  }>
  checkout: (
    owner: PortalBillingContext,
    price: PriceSelection,
    bindCustomer: BillingHooks['bindCustomer'],
  ) => Promise<string>
  manage: (customerId: string) => Promise<string>
  event: (bytes: Buffer, signature: string) => Stripe.Event
}
export function createStripeGateway(
  config: StripeConfig,
  sdk = new Stripe(config.secretKey, {
    maxNetworkRetries: 1,
    timeout: 10_000,
  }),
): Gateway {
  return {
    async price(id) {
      const p = await sdk.prices.retrieve(id)
      return {
        active: p.active,
        currency: p.currency,
        interval: p.recurring?.interval,
        amount: p.unit_amount,
      }
    },
    async checkout(owner, price, bindCustomer) {
      const metadata = {
        freeflowInstance: config.instance,
        freeflowTeamId: String(owner.teamId),
      }
      const customer =
        owner.customerId ??
        bindCustomer(
          owner.teamId,
          (
            await sdk.customers.create(
              { email: owner.ownerEmail, metadata },
              { idempotencyKey: config.instance + '-team-' + owner.teamId },
            )
          ).id,
        )
      const [subscriptions, sessions] = await Promise.all([
        sdk.subscriptions.list({ customer, status: 'all', limit: 100 }),
        sdk.checkout.sessions.list({ customer, limit: 100 }),
      ])
      const belongs = (data: Stripe.Metadata | null | undefined) =>
        data?.freeflowInstance === config.instance &&
        data?.freeflowTeamId === String(owner.teamId)
      if (
        subscriptions.data.some(
          (s) =>
            belongs(s.metadata) &&
            !['canceled', 'incomplete_expired'].includes(s.status),
        )
      )
        throw new BillingError(
          409,
          'Manage the existing subscription in the billing portal',
        )
      const previous = sessions.data.filter((s) => belongs(s.metadata))
      for (const open of previous.filter((s) => s.status === 'open')) {
        if (open.metadata?.freeflowPriceId === price.priceId && open.url)
          return open.url
        await sdk.checkout.sessions.expire(open.id)
      }
      const session = await sdk.checkout.sessions.create(
        {
          mode: 'subscription',
          customer,
          client_reference_id: String(owner.teamId),
          line_items: [{ price: price.priceId, quantity: 1 }],
          metadata: {
            ...metadata,
            freeflowPriceId: price.priceId,
          },
          subscription_data: { metadata },
          success_url: checkoutReturnUrl(
            config.publicUrl,
            '/workspace/account',
            'success',
          ),
          cancel_url: checkoutReturnUrl(
            config.publicUrl,
            '/workspace/plans',
            'cancelled',
          ),
        },
        {
          idempotencyKey: createHash('sha256')
            .update(
              JSON.stringify([
                config.instance,
                owner.teamId,
                price.priceId,
                previous[0]?.id,
              ]),
            )
            .digest('hex'),
        },
      )
      if (!session.url) throw new Error('Checkout session has no URL')
      return session.url
    },
    async manage(customerId) {
      return (
        await sdk.billingPortal.sessions.create({
          customer: customerId,
          return_url: config.publicUrl + '/workspace/account',
        })
      ).url
    },
    event: (bytes, signature) =>
      sdk.webhooks.constructEvent(bytes, signature, config.webhookSecret),
  }
}
class BillingError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}
async function rawPayload(req: IncomingMessage) {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req) {
    const bytes = Buffer.from(chunk)
    total += bytes.length
    if (total > 1_000_000)
      throw new BillingError(413, 'Webhook body is too large')
    chunks.push(bytes)
  }
  return Buffer.concat(chunks, total)
}
function subscriptionEvent(
  event: Stripe.Event,
  config: StripeConfig,
): BillingEvent | null {
  if (
    event.type !== 'customer.subscription.created' &&
    event.type !== 'customer.subscription.updated' &&
    event.type !== 'customer.subscription.deleted'
  )
    return null
  const sub = event.data.object,
    teamId = Number(sub.metadata.freeflowTeamId)
  if (sub.metadata.freeflowInstance !== config.instance) return null
  if (!Number.isSafeInteger(teamId) || teamId < 1)
    throw new BillingError(400, 'Invalid subscription team')
  const price = config.prices.find((p) =>
    sub.items.data.some((item) => item.price.id === p.priceId),
  )
  const active =
    event.type !== 'customer.subscription.deleted' &&
    ['active', 'trialing'].includes(sub.status)
  if (active && !price)
    throw new BillingError(
      409,
      'Subscription price is not configured for this installation',
    )
  const plan = active && price ? price.plan : 'solo'
  return {
    id: event.id,
    created: event.created,
    teamId,
    customerId:
      typeof sub.customer === 'string' ? sub.customer : sub.customer.id,
    subscriptionId:
      event.type === 'customer.subscription.deleted' ? null : sub.id,
    plan,
    status: sub.status,
    seatLimit: planCatalog[plan],
  }
}
export function createBillingHandler(
  env: NodeJS.ProcessEnv = process.env,
  makeGateway: (config: StripeConfig) => Gateway = createStripeGateway,
): BillingHandler {
  const checkingOut = new Set<number>()
  let service: Gateway | undefined,
    cached: { expires: number; offers: PlanOffer[] } | undefined
  return async (req, res, hooks) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname
      .split('/')
      .pop()
    let config: BillingConfig
    try {
      config = billingConfig(env)
    } catch {
      sendJson(res, 503, {
        error: 'Billing configuration requires operator attention',
      })
      return
    }
    try {
      if (config.mode === 'stripe' && !service) service = makeGateway(config)
      if (path === 'plans') {
        if (req.method !== 'GET')
          throw new BillingError(405, 'Use GET for plan information')
        if (config.mode === 'local') {
          sendJson(res, 200, { mode: 'local', offers: offersLocal })
          return
        }
        if (!cached || cached.expires < Date.now()) {
          const offers = await Promise.all(
            config.prices.map(async (item) => {
              const p = await service!.price(item.priceId)
              if (
                !p.active ||
                p.currency !== item.currency ||
                p.interval !== item.interval ||
                p.amount === null
              )
                throw new BillingError(503, 'Configured price is unavailable')
              return {
                plan: item.plan,
                interval: item.interval,
                currency: p.currency,
                amount: p.amount,
                seats: planCatalog[item.plan],
              }
            }),
          )
          cached = { expires: Date.now() + 300000, offers }
        }
        sendJson(res, 200, { mode: 'stripe', offers: cached.offers })
        return
      }
      if (req.method !== 'POST')
        throw new BillingError(405, 'This billing action requires POST')
      if (path === 'webhook') {
        if (config.mode !== 'stripe')
          throw new BillingError(404, 'Stripe billing is disabled')
        const signature = req.headers['stripe-signature']
        if (typeof signature !== 'string')
          throw new BillingError(400, 'Stripe signature is required')
        const raw = await rawPayload(req)
        let event: Stripe.Event
        try {
          event = service!.event(raw, signature)
        } catch {
          throw new BillingError(
            400,
            'Invalid Stripe webhook signature or payload',
          )
        }
        const patch = subscriptionEvent(event, config)
        if (patch) hooks.applyEvent(patch)
        sendJson(res, 200, { received: true })
        return
      }
      if (!['checkout', 'manage', 'cancel'].includes(path ?? ''))
        throw new BillingError(404, 'Unknown billing action')
      const owner = hooks.getOwner(req)
      if (path === 'manage') {
        if (config.mode !== 'stripe' || !owner.customerId)
          throw new BillingError(409, 'No Stripe billing account is connected')
        sendJson(res, 200, {
          mode: 'stripe',
          url: await service!.manage(owner.customerId),
        })
        return
      }
      if (path === 'cancel') {
        if (config.mode !== 'local')
          throw new BillingError(
            409,
            'Manage your subscription in the billing portal',
          )
        localPlan(owner, 'solo', hooks)
        sendJson(res, 200, { mode: 'local', updated: true })
        return
      }
      let data: unknown
      try {
        data = await readJsonBody(req, 8192)
      } catch {
        throw new BillingError(400, 'Checkout requires a JSON plan selection')
      }
      const offers = config.mode === 'stripe' ? config.prices : offersLocal
      const offer =
        record(data) &&
        offers.find(
          (p) =>
            p.plan === data.plan &&
            p.interval === data.interval &&
            p.currency === data.currency,
        )
      if (!offer)
        throw new BillingError(
          400,
          'Choose an available plan, interval and currency',
        )
      if (config.mode === 'local') {
        localPlan(owner, offer.plan, hooks)
        sendJson(res, 200, { mode: 'local', updated: true })
        return
      }
      if (
        owner.subscriptionId &&
        !['canceled', 'incomplete_expired'].includes(owner.status)
      )
        throw new BillingError(
          409,
          'Manage the existing subscription in the billing portal',
        )
      if (!('priceId' in offer))
        throw new BillingError(503, 'Subscription price is unavailable')
      if (checkingOut.has(owner.teamId))
        throw new BillingError(
          409,
          'Checkout is already being prepared for this team',
        )
      checkingOut.add(owner.teamId)
      try {
        const url = await service!.checkout(
          owner,
          offer as PriceSelection,
          hooks.bindCustomer,
        )
        sendJson(res, 200, { mode: 'stripe', url })
      } finally {
        checkingOut.delete(owner.teamId)
      }
    } catch (error) {
      if (error instanceof BillingError) {
        sendJson(res, error.status, { error: error.message })
        return
      }
      if (error instanceof Stripe.errors.StripeError) {
        sendJson(res, 502, {
          error: 'Billing provider could not complete this request',
        })
        return
      }
      throw error
    }
  }
}

function checkoutReturnUrl(
  origin: string,
  pathname: string,
  status: string,
): string {
  const url = new URL(pathname, origin)
  url.searchParams.set('checkout', status)
  return url.href
}
function localPlan(
  owner: PortalBillingContext,
  plan: Plan,
  hooks: BillingHooks,
) {
  if (owner.subscriptionId)
    throw new BillingError(
      409,
      'An existing Stripe subscription must be managed through Stripe',
    )
  hooks.applyEvent({
    id: 'local-' + randomUUID(),
    teamId: owner.teamId,
    created: Math.floor(Date.now() / 1000),
    plan,
    status: 'active',
    seatLimit: planCatalog[plan],
    customerId: null,
    subscriptionId: null,
  })
}
