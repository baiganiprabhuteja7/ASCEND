import type {
  ActivityRecordRead,
  AnalyticsOverviewResponse,
  ApiErrorPayload,
  ChallengeCategory,
  ChallengeParticipationRead,
  ChallengeWithParticipationRead,
  ContributionRead,
  DashboardSummaryRead,
  GoalCreatePayload,
  GoalPlanRead,
  GoalPriority,
  GoalRead,
  GoalSortField,
  GoalStatus,
  GoalUpdatePayload,
  GoalWorkspaceRead,
  HealthResponse,
  JournalEntryRead,
  JournalEntryType,
  MilestoneCreatePayload,
  MilestoneRead,
  MilestoneUpdatePayload,
  OnboardingCompletePayload,
  PaginatedResponse,
  ParticipationStatus,
  PlanGeneratePayload,
  PlanGenerateResponse,
  PlannerResponse,
  PlannerScale,
  PortfolioSummaryRead,
  ProfileRead,
  ProfileUpdatePayload,
  SkillProficiency,
  SkillRead,
  SortDirection,
  TaskCreatePayload,
  TaskPriority,
  TaskRead,
  TaskReschedulePayload,
  TaskSortField,
  TaskStatus,
  TaskUpdatePayload,
  TaskView,
} from '@/types/api'

const REQUEST_TIMEOUT_MS = 15_000

export class ApiClientError extends Error {
  readonly status: number
  readonly code: string

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message)
    this.name = 'ApiClientError'
    this.status = status
    this.code = code
  }
}

async function rawSameOriginFetch<T>(fullPath: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController()
  const timeoutId = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  const callerSignal = init.signal
  const abortFromCaller = () => controller.abort(callerSignal?.reason)
  callerSignal?.addEventListener('abort', abortFromCaller, { once: true })

  try {
    const response = await fetch(fullPath, {
      ...init,
      signal: controller.signal,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    })

    if (!response.ok) {
      let payload: ApiErrorPayload | null = null
      try {
        payload = (await response.json()) as ApiErrorPayload
      } catch {
        payload = null
      }
      const message =
        payload?.error?.message ?? `Request failed (${response.status} ${response.statusText})`
      const code = payload?.error?.code ?? `HTTP_${response.status}`
      throw new ApiClientError(message, response.status, code)
    }

    if (response.status === 204) {
      return undefined as T
    }

    return (await response.json()) as T
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error
    }
    if (controller.signal.aborted && !callerSignal?.aborted) {
      throw new ApiClientError(
        'The request timed out. Check that the backend API is running and retry.',
        0,
        'TIMEOUT',
      )
    }
    if (error instanceof TypeError) {
      throw new ApiClientError(
        'Could not reach the Ascend server. Check your connection and retry.',
        0,
        'NETWORK_ERROR',
      )
    }
    throw error
  } finally {
    globalThis.clearTimeout(timeoutId)
    callerSignal?.removeEventListener('abort', abortFromCaller)
  }
}

export function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  return rawSameOriginFetch<T>(`/api/v1${path}`, init)
}

export function authFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  return rawSameOriginFetch<T>(`/api/auth${path}`, init)
}

export function fetchSystemHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return apiFetch<HealthResponse>('/health', { signal })
}

export function fetchProfile(signal?: AbortSignal): Promise<ProfileRead> {
  return apiFetch<ProfileRead>('/profile', { signal })
}

export function updateProfile(payload: ProfileUpdatePayload): Promise<ProfileRead> {
  return apiFetch<ProfileRead>('/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function completeOnboarding(payload: OnboardingCompletePayload): Promise<ProfileRead> {
  return apiFetch<ProfileRead>('/profile/onboarding', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

function buildQueryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      sp.set(key, String(value))
    }
  }
  const qs = sp.toString()
  return qs ? `?${qs}` : ''
}

export function fetchDashboardSummary(signal?: AbortSignal): Promise<DashboardSummaryRead> {
  return apiFetch<DashboardSummaryRead>('/dashboard/summary', { signal })
}

export interface GoalQueryParams {
  q?: string
  status?: GoalStatus
  category?: string
  priority?: GoalPriority
  include_archived?: boolean
  sort_by?: GoalSortField
  sort_dir?: SortDirection
  limit?: number
  offset?: number
}

export function fetchGoals(
  params: GoalQueryParams = {},
  signal?: AbortSignal,
): Promise<PaginatedResponse<GoalRead>> {
  return apiFetch<PaginatedResponse<GoalRead>>(
    `/goals${buildQueryString({ ...params })}`,
    { signal },
  )
}

export function createGoal(payload: GoalCreatePayload): Promise<GoalRead> {
  return apiFetch<GoalRead>('/goals', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchGoalWorkspace(goalId: string, signal?: AbortSignal): Promise<GoalWorkspaceRead> {
  return apiFetch<GoalWorkspaceRead>(`/goals/${goalId}/workspace`, { signal })
}

export function updateGoal(goalId: string, payload: GoalUpdatePayload): Promise<GoalRead> {
  return apiFetch<GoalRead>(`/goals/${goalId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function archiveGoal(goalId: string): Promise<GoalRead> {
  return apiFetch<GoalRead>(`/goals/${goalId}/archive`, { method: 'POST' })
}

export function restoreGoal(goalId: string): Promise<GoalRead> {
  return apiFetch<GoalRead>(`/goals/${goalId}/restore`, { method: 'POST' })
}

export function deleteGoal(goalId: string): Promise<void> {
  return apiFetch<void>(`/goals/${goalId}`, { method: 'DELETE' })
}

export function createMilestone(goalId: string, payload: MilestoneCreatePayload): Promise<MilestoneRead> {
  return apiFetch<MilestoneRead>(`/goals/${goalId}/milestones`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateMilestone(
  milestoneId: string,
  payload: MilestoneUpdatePayload,
): Promise<MilestoneRead> {
  return apiFetch<MilestoneRead>(`/milestones/${milestoneId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function reorderMilestones(goalId: string, milestoneIds: string[]): Promise<MilestoneRead[]> {
  return apiFetch<MilestoneRead[]>(`/goals/${goalId}/milestones/reorder`, {
    method: 'POST',
    body: JSON.stringify({ milestone_ids: milestoneIds }),
  })
}

export function archiveMilestone(milestoneId: string): Promise<MilestoneRead> {
  return apiFetch<MilestoneRead>(`/milestones/${milestoneId}/archive`, { method: 'POST' })
}

export function deleteMilestone(milestoneId: string): Promise<void> {
  return apiFetch<void>(`/milestones/${milestoneId}`, { method: 'DELETE' })
}

export interface TaskQueryParams {
  view?: TaskView
  goal_id?: string
  milestone_id?: string
  status?: TaskStatus
  priority?: TaskPriority
  origin?: 'manual' | 'rule_engine'
  q?: string
  sort_by?: TaskSortField
  sort_dir?: SortDirection
  limit?: number
  offset?: number
}

export function fetchTasks(
  params: TaskQueryParams = {},
  signal?: AbortSignal,
): Promise<PaginatedResponse<TaskRead>> {
  return apiFetch<PaginatedResponse<TaskRead>>(
    `/tasks${buildQueryString({ ...params })}`,
    { signal },
  )
}

export function createTask(payload: TaskCreatePayload): Promise<TaskRead> {
  return apiFetch<TaskRead>('/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateTask(taskId: string, payload: TaskUpdatePayload): Promise<TaskRead> {
  return apiFetch<TaskRead>(`/tasks/${taskId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function rescheduleTask(taskId: string, payload: TaskReschedulePayload): Promise<TaskRead> {
  return apiFetch<TaskRead>(`/tasks/${taskId}/reschedule`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function archiveTask(taskId: string): Promise<TaskRead> {
  return apiFetch<TaskRead>(`/tasks/${taskId}/archive`, { method: 'POST' })
}

export function restoreTask(taskId: string): Promise<TaskRead> {
  return apiFetch<TaskRead>(`/tasks/${taskId}/restore`, { method: 'POST' })
}

export function deleteTask(taskId: string): Promise<void> {
  return apiFetch<void>(`/tasks/${taskId}`, { method: 'DELETE' })
}

export function fetchActivity(
  params: { goal_id?: string; limit?: number; offset?: number } = {},
  signal?: AbortSignal,
): Promise<PaginatedResponse<ActivityRecordRead>> {
  return apiFetch<PaginatedResponse<ActivityRecordRead>>(
    `/activity${buildQueryString({ ...params })}`,
    { signal },
  )
}

// Phase 8 — Planning Engine & Planner
export function fetchGoalPlan(goalId: string, signal?: AbortSignal): Promise<GoalPlanRead> {
  return apiFetch<GoalPlanRead>(`/goals/${goalId}/plan`, { signal })
}

export function generateGoalPlan(
  goalId: string,
  payload: PlanGeneratePayload,
): Promise<PlanGenerateResponse> {
  return apiFetch<PlanGenerateResponse>(`/goals/${goalId}/plan/generate`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function fetchPlanner(
  params: { scale?: PlannerScale; date?: string } = {},
  signal?: AbortSignal,
): Promise<PlannerResponse> {
  return apiFetch<PlannerResponse>(`/planner${buildQueryString({ ...params })}`, { signal })
}

// Phase 9 — Analytics, Challenges, Skills, Portfolio, Journal, Account
export function fetchAnalyticsOverview(
  weeks = 8,
  signal?: AbortSignal,
): Promise<AnalyticsOverviewResponse> {
  return apiFetch<AnalyticsOverviewResponse>(
    `/analytics/overview${buildQueryString({ weeks })}`,
    { signal },
  )
}

export function fetchChallenges(
  category?: ChallengeCategory,
  signal?: AbortSignal,
): Promise<ChallengeWithParticipationRead[]> {
  return apiFetch<ChallengeWithParticipationRead[]>(
    `/challenges${buildQueryString({ category })}`,
    { signal },
  )
}

export function joinChallenge(
  challengeId: string,
  linkedGoalId?: string | null,
): Promise<ChallengeParticipationRead> {
  return apiFetch<ChallengeParticipationRead>(`/challenges/${challengeId}/join`, {
    method: 'POST',
    body: JSON.stringify({ linked_goal_id: linkedGoalId ?? null }),
  })
}

export function updateChallengeParticipation(
  participantId: string,
  payload: {
    completed_step_ids?: string[]
    reflection_notes?: string
    status?: ParticipationStatus
    linked_goal_id?: string | null
  },
): Promise<ChallengeParticipationRead> {
  return apiFetch<ChallengeParticipationRead>(`/challenges/participations/${participantId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function fetchSkills(signal?: AbortSignal): Promise<SkillRead[]> {
  return apiFetch<SkillRead[]>('/skills', { signal })
}

export function createSkill(payload: {
  name: string
  category?: string
  proficiency?: SkillProficiency
}): Promise<SkillRead> {
  return apiFetch<SkillRead>('/skills', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateSkill(
  skillId: string,
  payload: { name?: string; category?: string; proficiency?: SkillProficiency },
): Promise<SkillRead> {
  return apiFetch<SkillRead>(`/skills/${skillId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteSkill(skillId: string): Promise<void> {
  return apiFetch<void>(`/skills/${skillId}`, { method: 'DELETE' })
}

export function fetchGoalSkills(goalId: string, signal?: AbortSignal): Promise<SkillRead[]> {
  return apiFetch<SkillRead[]>(`/goals/${goalId}/skills`, { signal })
}

export function attachGoalSkill(goalId: string, skillId: string): Promise<void> {
  return apiFetch<void>(`/goals/${goalId}/skills`, {
    method: 'POST',
    body: JSON.stringify({ skill_id: skillId }),
  })
}

export function detachGoalSkill(goalId: string, skillId: string): Promise<void> {
  return apiFetch<void>(`/goals/${goalId}/skills/${skillId}`, { method: 'DELETE' })
}

export function fetchContributions(
  params: { goal_id?: string; category?: string } = {},
  signal?: AbortSignal,
): Promise<ContributionRead[]> {
  return apiFetch<ContributionRead[]>(`/contributions${buildQueryString({ ...params })}`, { signal })
}

export function createContribution(payload: {
  title: string
  description?: string
  category?: string
  impact_summary?: string
  evidence_url?: string | null
  occurred_on?: string | null
  goal_id?: string | null
  skill_id?: string | null
}): Promise<ContributionRead> {
  return apiFetch<ContributionRead>('/contributions', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateContribution(
  contributionId: string,
  payload: {
    title?: string
    description?: string
    category?: string
    impact_summary?: string
    evidence_url?: string | null
    occurred_on?: string | null
    goal_id?: string | null
    skill_id?: string | null
  },
): Promise<ContributionRead> {
  return apiFetch<ContributionRead>(`/contributions/${contributionId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteContribution(contributionId: string): Promise<void> {
  return apiFetch<void>(`/contributions/${contributionId}`, { method: 'DELETE' })
}

export function fetchPortfolioSummary(signal?: AbortSignal): Promise<PortfolioSummaryRead> {
  return apiFetch<PortfolioSummaryRead>('/portfolio/summary', { signal })
}

export function fetchJournalEntries(
  params: { entry_type?: JournalEntryType; goal_id?: string; q?: string; limit?: number; offset?: number } = {},
  signal?: AbortSignal,
): Promise<PaginatedResponse<JournalEntryRead>> {
  return apiFetch<PaginatedResponse<JournalEntryRead>>(
    `/journal${buildQueryString({ ...params })}`,
    { signal },
  )
}

export function createJournalEntry(payload: {
  entry_type?: JournalEntryType
  title: string
  content: string
  challenges_faced?: string
  lessons_learned?: string
  wins?: string
  entry_date?: string | null
  goal_id?: string | null
}): Promise<JournalEntryRead> {
  return apiFetch<JournalEntryRead>('/journal', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateJournalEntry(
  entryId: string,
  payload: {
    entry_type?: JournalEntryType
    title?: string
    content?: string
    challenges_faced?: string
    lessons_learned?: string
    wins?: string
    entry_date?: string | null
    goal_id?: string | null
  },
): Promise<JournalEntryRead> {
  return apiFetch<JournalEntryRead>(`/journal/${entryId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteJournalEntry(entryId: string): Promise<void> {
  return apiFetch<void>(`/journal/${entryId}`, { method: 'DELETE' })
}

export function exportUserData(): Promise<Record<string, unknown>> {
  return apiFetch<Record<string, unknown>>('/profile/export')
}

export function deleteAccount(): Promise<void> {
  return apiFetch<void>('/profile', { method: 'DELETE' })
}
