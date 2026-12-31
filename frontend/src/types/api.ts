export interface HealthResponse {
  status: 'ok' | 'degraded'
  service: string
  version: string
  environment: string
  database: 'connected' | 'unconfigured' | 'error'
}

export interface ProfileRead {
  id: string
  full_name: string
  email: string
  timezone: string
  theme: 'dark' | 'light'
  default_weekly_hours: number
  default_skill_level: string
  preferred_learning_style: string
  learning_interests: string[]
  growth_objectives: string
  default_constraints: string
  capacity_mode: 'per_goal' | 'global'
  onboarding_step: number
  onboarding_completed: boolean
  created_at: string
  updated_at: string
}

export interface ProfileUpdatePayload {
  full_name?: string
  timezone?: string
  theme?: 'dark' | 'light'
  default_weekly_hours?: number
  default_skill_level?: string
  preferred_learning_style?: string
  learning_interests?: string[]
  growth_objectives?: string
  default_constraints?: string
  capacity_mode?: 'per_goal' | 'global'
  onboarding_step?: number
}

export interface OnboardingCompletePayload {
  full_name?: string
  timezone: string
  learning_interests: string[]
  growth_objectives: string
  default_weekly_hours: number
  preferred_learning_style: string
  theme: 'dark' | 'light'
}

export interface ApiErrorPayload {
  error?: {
    code?: string
    message?: string
    details?: unknown
  }
}

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  limit: number
  offset: number
}

export type GoalPriority = 'low' | 'medium' | 'high' | 'critical'
export type GoalStatus = 'not_started' | 'in_progress' | 'completed' | 'archived'
export type GoalSortField = 'updated_at' | 'created_at' | 'target_date' | 'progress' | 'priority'
export type SortDirection = 'asc' | 'desc'

export interface GoalRead {
  id: string
  user_id: string
  title: string
  description: string
  category: string
  priority: GoalPriority
  status: GoalStatus
  skill_level: string
  target_date: string | null
  weekly_available_hours: number
  learning_preferences: string
  learning_constraints: string
  archived_at: string | null
  created_at: string
  updated_at: string
  total_tasks: number
  completed_tasks: number
  in_progress_tasks: number
  overdue_tasks: number
  progress_percent: number
  estimated_minutes_total: number
  completed_estimated_minutes: number
  actual_minutes_total: number
  milestone_count: number
}

export interface GoalCreatePayload {
  title: string
  description?: string
  category: string
  priority: GoalPriority
  skill_level: string
  target_date?: string | null
  weekly_available_hours: number
  learning_preferences: string
  learning_constraints?: string
}

export interface GoalUpdatePayload {
  title?: string
  description?: string
  category?: string
  priority?: GoalPriority
  skill_level?: string
  target_date?: string | null
  weekly_available_hours?: number
  learning_preferences?: string
  learning_constraints?: string
  status?: 'not_started' | 'in_progress' | 'completed'
}

export interface MilestoneRead {
  id: string
  goal_id: string
  user_id: string
  plan_revision_id: string | null
  title: string
  description: string
  sequence: number
  target_date: string | null
  origin: 'manual' | 'rule_engine'
  is_archived: boolean
  archived_at: string | null
  created_at: string
  updated_at: string
  total_tasks: number
  completed_tasks: number
  progress_percent: number
  estimated_minutes_total: number
}

export interface MilestoneCreatePayload {
  title: string
  description?: string
  sequence?: number | null
  target_date?: string | null
}

export interface MilestoneUpdatePayload {
  title?: string
  description?: string
  sequence?: number | null
  target_date?: string | null
}

export type TaskPriority = 'low' | 'medium' | 'high'
export type TaskStatus = 'todo' | 'in_progress' | 'completed' | 'archived'
export type TaskView = 'all' | 'today' | 'week' | 'upcoming' | 'overdue' | 'completed' | 'archived'
export type TaskSortField = 'scheduled_date' | 'due_date' | 'priority' | 'created_at' | 'updated_at'

export interface TaskRead {
  id: string
  goal_id: string
  user_id: string
  milestone_id: string | null
  plan_revision_id: string | null
  depends_on_task_id: string | null
  title: string
  description: string
  priority: TaskPriority
  status: TaskStatus
  origin: 'manual' | 'rule_engine'
  scheduled_date: string | null
  due_date: string | null
  estimated_minutes: number | null
  actual_minutes: number | null
  completion_criteria: string | null
  completed_at: string | null
  archived_at: string | null
  created_at: string
  updated_at: string
  goal_title: string
  milestone_title: string | null
  depends_on_title: string | null
  is_overdue: boolean
}

export interface TaskCreatePayload {
  goal_id: string
  milestone_id?: string | null
  depends_on_task_id?: string | null
  title: string
  description?: string
  priority: TaskPriority
  status?: 'todo' | 'in_progress'
  scheduled_date?: string | null
  due_date?: string | null
  estimated_minutes?: number | null
  completion_criteria?: string | null
}

export interface TaskUpdatePayload {
  goal_id?: string
  milestone_id?: string | null
  depends_on_task_id?: string | null
  title?: string
  description?: string
  priority?: TaskPriority
  status?: 'todo' | 'in_progress' | 'completed'
  scheduled_date?: string | null
  due_date?: string | null
  estimated_minutes?: number | null
  actual_minutes?: number | null
  completion_criteria?: string | null
}

export interface TaskReschedulePayload {
  mode?: 'explicit' | 'next_available_slot'
  scheduled_date?: string | null
  due_date?: string | null
}

export interface ActivityRecordRead {
  id: string
  event_type: string
  entity_type: string
  entity_id: string | null
  goal_id: string | null
  summary: string
  event_metadata: Record<string, unknown>
  occurred_at: string
}

export interface PlanRevisionSummary {
  id: string
  version: number
  mode: 'rule_engine' | 'manual'
  is_active: boolean
  summary: string
  created_at: string
}

export interface GoalWorkspaceRead {
  goal: GoalRead
  milestones: MilestoneRead[]
  tasks: TaskRead[]
  recent_activity: ActivityRecordRead[]
  active_plan_revision: PlanRevisionSummary | null
}

export interface DashboardStats {
  active_goals_count: number
  completed_goals_count: number
  archived_goals_count: number
  total_non_archived_tasks: number
  completed_tasks_count: number
  today_tasks_count: number
  overdue_tasks_count: number
  weekly_completed_tasks: number
  weekly_total_tasks: number
  weekly_available_minutes: number
  weekly_allocated_minutes: number
  overall_progress_percent: number
}

export interface DashboardDeadlineItem {
  entity_type: 'goal' | 'task'
  entity_id: string
  goal_id: string
  title: string
  subtitle: string
  due_date: string
  priority: string
  status: string
}

export interface DashboardSummaryRead {
  full_name: string
  timezone: string
  current_date: string
  greeting: string
  stats: DashboardStats
  active_goals: GoalRead[]
  completed_goals: GoalRead[]
  today_tasks: TaskRead[]
  overdue_tasks: TaskRead[]
  upcoming_deadlines: DashboardDeadlineItem[]
  recent_activity: ActivityRecordRead[]
}

// Phase 8 — Planning Engine & Calendar Planner
export type PlannerScale = 'day' | 'week' | 'month' | 'agenda'
export type CapacityMode = 'per_goal' | 'cross_goal'

export interface PlanGeneratePayload {
  confirm_replace?: boolean
  preview_only?: boolean
  allow_conflicts?: boolean
  capacity_mode_override?: CapacityMode | null
}

export interface PlanConflictItem {
  code: string
  severity: 'error' | 'warning'
  message: string
  week_start: string | null
  task_title: string | null
}

export interface PlannedMilestonePreview {
  id: string | null
  title: string
  description: string
  sequence: number
  target_date: string | null
  origin: 'manual' | 'rule_engine'
  action: 'create' | 'preserve'
}

export interface PlannedTaskPreview {
  id: string | null
  milestone_title: string | null
  title: string
  description: string
  priority: TaskPriority
  estimated_minutes: number
  scheduled_date: string | null
  due_date: string | null
  completion_criteria: string
  depends_on_title: string | null
  origin: 'manual' | 'rule_engine'
  action: 'create' | 'preserve' | 'archive' | 'unscheduled'
  reason: string
}

export interface WeekCapacityBreakdown {
  week_start: string
  week_end: string
  available_minutes: number
  preserved_minutes: number
  newly_allocated_minutes: number
  remaining_minutes: number
  is_overloaded: boolean
}

export interface PlanRevisionRead {
  id: string
  goal_id: string
  version: number
  mode: string
  is_active: boolean
  weekly_hours_snapshot: number
  target_date_snapshot: string | null
  rule_pack_key: string | null
  summary: string
  created_at: string
}

export interface PlanDiffSummary {
  preserved_completed_count: number
  preserved_manual_count: number
  archived_generated_count: number
  created_tasks_count: number
  unscheduled_tasks_count: number
}

export interface PlanGenerateResponse {
  goal_id: string
  preview_only: boolean
  rule_pack_key: string
  summary: string
  requires_confirmation: boolean
  revision: PlanRevisionRead | null
  conflicts: PlanConflictItem[]
  diff: PlanDiffSummary
  weekly_breakdown: WeekCapacityBreakdown[]
  milestones: PlannedMilestonePreview[]
  tasks: PlannedTaskPreview[]
}

export interface GoalPlanRead {
  goal_id: string
  active_revision: PlanRevisionRead | null
  revisions: PlanRevisionRead[]
  milestones: MilestoneRead[]
  tasks: TaskRead[]
  unassigned_tasks: TaskRead[]
  next_action: TaskRead | null
}

export interface PlannerDaySummary {
  date: string
  allocated_minutes: number
  task_count: number
  is_overloaded: boolean
}

export interface PlannerGoalWorkload {
  goal_id: string
  goal_title: string
  priority: GoalPriority
  task_count: number
  allocated_minutes: number
}

export interface PlannerResponse {
  scale: PlannerScale
  anchor_date: string
  range_start: string
  range_end: string
  week_start: string
  week_end: string
  timezone: string
  capacity_mode: CapacityMode
  weekly_available_minutes: number
  weekly_allocated_minutes: number
  weekly_remaining_minutes: number
  is_week_overloaded: boolean
  days: PlannerDaySummary[]
  scheduled_tasks: TaskRead[]
  overdue_tasks: TaskRead[]
  unscheduled_tasks: TaskRead[]
  milestones: MilestoneRead[]
  goal_distribution: PlannerGoalWorkload[]
}

// Phase 9 — Analytics, Challenges, Skills, Portfolio, Journal
export interface AnalyticsSummaryStats {
  total_active_goals: number
  completed_goals: number
  archived_goals: number
  total_milestones: number
  completed_milestones: number
  milestone_completion_rate: number
  total_tasks: number
  completed_tasks: number
  overdue_tasks: number
  task_completion_rate: number
  total_estimated_minutes: number
  completed_estimated_minutes: number
  total_actual_minutes: number
  weekly_capacity_minutes: number
  current_week_allocated_minutes: number
  capacity_utilization_percent: number
  active_days_last_30: number
  current_streak_days: number
  on_time_completion_rate: number
}

export interface GoalAnalyticsBreakdown {
  goal_id: string
  title: string
  category: string
  priority: string
  status: string
  target_date: string | null
  total_milestones: number
  completed_milestones: number
  total_tasks: number
  completed_tasks: number
  progress_percent: number
  estimated_minutes: number
  actual_minutes: number
  schedule_health: 'on_track' | 'at_risk' | 'overdue' | 'completed' | 'no_deadline'
}

export interface WeeklyTrendPoint {
  week_start: string
  week_end: string
  tasks_completed: number
  estimated_minutes_completed: number
  actual_minutes_logged: number
  activity_events: number
}

export interface AnalyticsOverviewResponse {
  weeks: number
  timezone: string
  summary: AnalyticsSummaryStats
  goals: GoalAnalyticsBreakdown[]
  weekly_trends: WeeklyTrendPoint[]
  methodology_notes: string[]
}

export type ChallengeCategory = 'learn' | 'make' | 'connect'
export type ParticipationStatus = 'active' | 'completed' | 'abandoned'

export interface ChallengeStepItem {
  id: string
  title: string
}

export interface ChallengeParticipationRead {
  id: string
  challenge_id: string
  linked_goal_id: string | null
  linked_goal_title: string | null
  status: ParticipationStatus
  completed_step_ids: string[]
  reflection_notes: string
  joined_at: string
  completed_at: string | null
  updated_at: string
}

export interface ChallengeWithParticipationRead {
  id: string
  slug: string
  category: ChallengeCategory
  title: string
  description: string
  difficulty: string
  duration_days: number
  steps: ChallengeStepItem[]
  active_participation: ChallengeParticipationRead | null
  history: ChallengeParticipationRead[]
}

export type SkillProficiency = 'exploring' | 'practicing' | 'proficient' | 'advanced'

export interface SkillRead {
  id: string
  user_id: string
  name: string
  category: string
  proficiency: SkillProficiency
  linked_goals_count: number
  contributions_count: number
  created_at: string
  updated_at: string
}

export interface ContributionRead {
  id: string
  user_id: string
  goal_id: string | null
  goal_title: string | null
  skill_id: string | null
  skill_name: string | null
  title: string
  description: string
  category: string
  impact_summary: string
  evidence_url: string | null
  occurred_on: string
  created_at: string
  updated_at: string
}

export interface CompletedGoalShowcase {
  id: string
  title: string
  category: string
  priority: string
  target_date: string | null
  updated_at: string
  linked_skills: string[]
}

export interface PortfolioSummaryRead {
  skills: SkillRead[]
  contributions: ContributionRead[]
  completed_goals: CompletedGoalShowcase[]
  total_skills: number
  total_contributions: number
  total_completed_goals: number
}

export type JournalEntryType = 'daily' | 'weekly' | 'milestone' | 'lesson'

export interface JournalEntryRead {
  id: string
  user_id: string
  goal_id: string | null
  goal_title: string | null
  entry_type: JournalEntryType
  title: string
  content: string
  challenges_faced: string
  lessons_learned: string
  wins: string
  entry_date: string
  created_at: string
  updated_at: string
}
