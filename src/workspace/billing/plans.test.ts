import { describe, expect, it } from 'vitest'
import { planCatalog, seatsFor } from './plans'

describe('billing plans', () => {
  it('returns seat limits for known plans and rejects unknown plans', () => {
    expect(planCatalog).toEqual({ solo: 1, pair: 2, team: 6 })
    expect(seatsFor('solo')).toBe(1)
    expect(seatsFor('pair')).toBe(2)
    expect(seatsFor('team')).toBe(6)
    expect(() => seatsFor('enterprise')).toThrow(/Unknown billing plan/)
  })
})
