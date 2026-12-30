export interface BenefitSummary {
  supportMonth: string
  usedMinutes: number
  introCallStatus: 'available' | 'requested' | 'scheduled' | 'completed'
  issueActionMode: 'manual' | 'github'
}

export interface SupportLedgerEntry {
  id: number
  teamId: number
  month: string
  minutes: number
  channel?: 'voice' | 'video' | 'email'
  note: string
  operatorId: number | null
  createdAt: number
}

export interface IntroCall {
  id: number
  teamId: number
  ticketId: number | null
  requestedBy: number | null
  status: 'requested' | 'scheduled' | 'completed'
  startsAt: number | null
  durationMinutes: number | null
  meetingUrl: string | null
  createdAt: number
  updatedAt: number
}

export interface PriorityFulfillment {
  ticketId: number
  teamId: number
  issueUrl: string
  status: 'manual' | 'verified' | 'prioritized'
  githubIssueId: number | null
  githubLabel: string | null
  performedBy: number | null
  updatedAt: number
}

export interface BenefitUser {
  id: number
  email: string
  name: string
}

export interface BenefitMember {
  role: 'owner' | 'member'
}
