import { createHash } from 'node:crypto'
import type { Interval, PlanOffer } from './contracts.js'
export interface PriceSelection {
  plan: PlanOffer['plan']
  interval: Interval
  currency: string
  priceId: string
}
export type BillingConfig =
  | { mode: 'local' }
  | {
      mode: 'stripe'
      secretKey: string
      webhookSecret: string
      publicUrl: string
      instance: string
      prices: PriceSelection[]
    }
const required = (env: NodeJS.ProcessEnv, key: string) => {
  const value = env[key]?.trim()
  if (!value) throw new Error(key + ' is required in Stripe mode')
  return value
}
export function billingConfig(env: NodeJS.ProcessEnv): BillingConfig {
  const mode = env.FREEFLOW_BILLING_MODE
  if (mode === undefined || mode === 'local') return { mode: 'local' }
  if (mode !== 'stripe') throw new Error('Unsupported FREEFLOW_BILLING_MODE')
  const url = new URL(required(env, 'FREEFLOW_PUBLIC_URL'))
  if (
    url.protocol !== 'https:' &&
    !(
      url.protocol === 'http:' &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
    )
  )
    throw new Error('FREEFLOW_PUBLIC_URL requires HTTPS or localhost')
  const prices: unknown = JSON.parse(required(env, 'FREEFLOW_STRIPE_PRICES'))
  if (!Array.isArray(prices) || prices.length === 0 || prices.length > 32)
    throw new Error('FREEFLOW_STRIPE_PRICES requires 1–32 offers')
  const options: PriceSelection[] = [],
    ids = new Set<string>(),
    keys = new Set<string>()
  for (const p of prices) {
    if (
      !p ||
      !['pair', 'team'].includes(p.plan) ||
      !['month', 'year'].includes(p.interval) ||
      typeof p.currency !== 'string' ||
      !/^[a-z]{3}$/.test(p.currency) ||
      typeof p.priceId !== 'string' ||
      !/^price_[A-Za-z0-9]+$/.test(p.priceId)
    )
      throw new Error('Invalid configured price offer')
    const key = [p.plan, p.interval, p.currency].join('/')
    if (keys.has(key) || ids.has(p.priceId))
      throw new Error('Configured price offers must be unique')
    keys.add(key)
    ids.add(p.priceId)
    options.push({
      plan: p.plan,
      interval: p.interval,
      currency: p.currency,
      priceId: p.priceId,
    })
  }
  return {
    mode: 'stripe',
    publicUrl: url.origin,
    instance: createHash('sha256')
      .update(url.origin)
      .digest('hex')
      .slice(0, 24),
    prices: options,
    secretKey: required(env, 'FREEFLOW_STRIPE_SECRET_KEY'),
    webhookSecret: required(env, 'FREEFLOW_STRIPE_WEBHOOK_SECRET'),
  }
}
