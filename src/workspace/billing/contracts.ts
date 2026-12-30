import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plan } from './plans.js'

export type { Plan } from './plans.js'
export type Interval = 'month' | 'year'
export interface PlanOffer {
  plan: Exclude<Plan, 'solo'>
  interval: Interval
  currency: string
  amount: number | null
  seats: number
}
export interface PortalBillingContext {
  teamId: number
  customerId: string | null
  subscriptionId: string | null
  ownerEmail: string
  plan: Plan
  status: string
  seatLimit: number
}
export interface BillingEvent {
  id: string
  teamId: number
  customerId: string | null
  subscriptionId: string | null
  plan: Plan
  status: string
  created: number
  seatLimit: number
}
export interface BillingHooks {
  bindCustomer: (teamId: number, customerId: string) => string
  getOwner: (request: IncomingMessage) => PortalBillingContext
  applyEvent: (event: BillingEvent) => { applied: boolean }
}
export type BillingHandler = (
  request: IncomingMessage,
  response: ServerResponse,
  hooks: BillingHooks,
) => Promise<void>
