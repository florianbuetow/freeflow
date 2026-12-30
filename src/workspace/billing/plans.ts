export const planCatalog = {
  solo: 1,
  pair: 2,
  team: 6,
} as const

export type Plan = keyof typeof planCatalog

export function seatsFor(plan: string): number {
  if (plan in planCatalog) {
    return planCatalog[plan as Plan]
  }
  throw new Error(`Unknown billing plan: ${plan}`)
}
