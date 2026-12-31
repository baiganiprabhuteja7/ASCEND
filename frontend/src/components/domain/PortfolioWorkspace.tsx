'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorBanner } from '@/components/ui/ErrorBanner'
import { SelectField, TextareaField } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { ToastBanner } from '@/components/ui/ToastBanner'
import {
  attachGoalSkill,
  createContribution,
  createSkill,
  deleteContribution,
  deleteSkill,
  fetchPortfolioSummary,
  updateContribution,
  updateSkill,
} from '@/lib/api/client'
import { formatDateLabel, getLocalTodayIso } from '@/lib/workspace'
import type {
  ContributionRead,
  GoalRead,
  PortfolioSummaryRead,
  ProfileRead,
  SkillProficiency,
  SkillRead,
} from '@/types/api'
import formStyles from './DomainForms.module.css'
import styles from './WorkspacePages.module.css'
import { WorkspaceShell } from './WorkspaceShell'

interface PortfolioWorkspaceProps {
  profile: ProfileRead
  initialPortfolio: PortfolioSummaryRead
  goals: GoalRead[]
}

const PROFICIENCIES: Array<{ value: SkillProficiency; label: string }> = [
  { value: 'exploring', label: 'Exploring' },
  { value: 'practicing', label: 'Practicing' },
  { value: 'proficient', label: 'Proficient' },
  { value: 'advanced', label: 'Advanced' },
]

export function PortfolioWorkspace({
  profile,
  initialPortfolio,
  goals,
}: PortfolioWorkspaceProps) {
  const [portfolio, setPortfolio] = useState<PortfolioSummaryRead>(initialPortfolio)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Skill Modal
  const [skillModalOpen, setSkillModalOpen] = useState(false)
  const [editingSkill, setEditingSkill] = useState<SkillRead | null>(null)
  const [skillName, setSkillName] = useState('')
  const [skillCat, setSkillCat] = useState('Engineering')
  const [skillProf, setSkillProf] = useState<SkillProficiency>('exploring')
  const [linkGoalId, setLinkGoalId] = useState('')
  const [savingSkill, setSavingSkill] = useState(false)

  // Contribution Modal
  const [contribModalOpen, setContribModalOpen] = useState(false)
  const [editingContrib, setEditingContrib] = useState<ContributionRead | null>(null)
  const [cTitle, setCTitle] = useState('')
  const [cDesc, setCDesc] = useState('')
  const [cCat, setCCat] = useState('project')
  const [cImpact, setCImpact] = useState('')
  const [cUrl, setCUrl] = useState('')
  const [cDate, setCDate] = useState(getLocalTodayIso(profile.timezone))
  const [cGoalId, setCGoalId] = useState('')
  const [cSkillId, setCSkillId] = useState('')
  const [savingContrib, setSavingContrib] = useState(false)

  async function reload() {
    try {
      const next = await fetchPortfolioSummary()
      setPortfolio(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh portfolio.')
    }
  }

  function openSkillModal(skill: SkillRead | null) {
    setEditingSkill(skill)
    setSkillName(skill?.name ?? '')
    setSkillCat(skill?.category ?? 'Engineering')
    setSkillProf(skill?.proficiency ?? 'exploring')
    setLinkGoalId('')
    setSkillModalOpen(true)
  }

  async function handleSaveSkill(e: FormEvent) {
    e.preventDefault()
    if (skillName.trim().length < 2) {
      setError('Skill name must be at least 2 characters.')
      return
    }
    setSavingSkill(true)
    setError('')
    try {
      let saved: SkillRead
      if (editingSkill) {
        saved = await updateSkill(editingSkill.id, {
          name: skillName.trim(),
          category: skillCat.trim() || 'general',
          proficiency: skillProf,
        })
        setNotice(`Updated skill "${saved.name}".`)
      } else {
        saved = await createSkill({
          name: skillName.trim(),
          category: skillCat.trim() || 'general',
          proficiency: skillProf,
        })
        setNotice(`Added skill "${saved.name}".`)
      }
      if (linkGoalId) {
        await attachGoalSkill(linkGoalId, saved.id)
      }
      setSkillModalOpen(false)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save skill.')
    } finally {
      setSavingSkill(false)
    }
  }

  function openContribModal(c: ContributionRead | null) {
    setEditingContrib(c)
    setCTitle(c?.title ?? '')
    setCDesc(c?.description ?? '')
    setCCat(c?.category ?? 'project')
    setCImpact(c?.impact_summary ?? '')
    setCUrl(c?.evidence_url ?? '')
    setCDate(c?.occurred_on ?? getLocalTodayIso(profile.timezone))
    setCGoalId(c?.goal_id ?? '')
    setCSkillId(c?.skill_id ?? '')
    setContribModalOpen(true)
  }

  async function handleSaveContrib(e: FormEvent) {
    e.preventDefault()
    if (cTitle.trim().length < 3) {
      setError('Contribution title must be at least 3 characters.')
      return
    }
    setSavingContrib(true)
    setError('')
    try {
      const payload = {
        title: cTitle.trim(),
        description: cDesc.trim(),
        category: cCat.trim() || 'project',
        impact_summary: cImpact.trim(),
        evidence_url: cUrl.trim() ? cUrl.trim() : null,
        occurred_on: cDate || null,
        goal_id: cGoalId || null,
        skill_id: cSkillId || null,
      }
      if (editingContrib) {
        await updateContribution(editingContrib.id, payload)
        setNotice(`Updated contribution "${payload.title}".`)
      } else {
        await createContribution(payload)
        setNotice(`Logged contribution "${payload.title}".`)
      }
      setContribModalOpen(false)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save contribution.')
    } finally {
      setSavingContrib(false)
    }
  }

  const activeGoals = goals.filter((g) => g.status !== 'archived')

  return (
    <WorkspaceShell title="Skills & Portfolio" activePath="/portfolio" profile={profile}>
      <div className={styles.page}>
        <header className={styles.header}>
          <div>
            <span className={styles.eyebrow}>Private Impact Portfolio</span>
            <h1 className={styles.title}>Skills & Impact Portfolio</h1>
            <p className={styles.subtitle}>
              Track verified skills, completed goals, and tangible contributions with evidence links.
            </p>
          </div>
          <div className={styles.headerActions}>
            <Button variant="secondary" onClick={() => openSkillModal(null)}>
              <Icon name="plus" size={14} />
              Add skill
            </Button>
            <Button onClick={() => openContribModal(null)}>
              <Icon name="plus" size={14} />
              Log contribution
            </Button>
          </div>
        </header>

        {notice ? <ToastBanner message={notice} onDismiss={() => setNotice('')} /> : null}
        {error ? <ErrorBanner message={error} onRetry={() => void reload()} /> : null}

        <div className={styles.kpiGrid}>
          <Card className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Skills Tracked</span>
            <span className={styles.kpiValue}>{portfolio.total_skills}</span>
          </Card>
          <Card className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Contributions Logged</span>
            <span className={styles.kpiValue}>{portfolio.total_contributions}</span>
          </Card>
          <Card className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Completed Goals</span>
            <span className={styles.kpiValue}>{portfolio.total_completed_goals}</span>
          </Card>
        </div>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Skills Matrix ({portfolio.skills.length})</h2>
          {portfolio.skills.length === 0 ? (
            <EmptyState
              icon="briefcase"
              title="No skills added yet"
              description="Add skills you are developing and link them to your goals."
              action={<Button onClick={() => openSkillModal(null)}>Add first skill</Button>}
            />
          ) : (
            <div className={styles.cardGrid}>
              {portfolio.skills.map((skill) => (
                <Card key={skill.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <strong>{skill.name}</strong>
                    <Badge tone="accent">{skill.proficiency}</Badge>
                  </div>
                  <p className={styles.subtitle} style={{ margin: '6px 0 10px' }}>
                    {skill.category} · {skill.linked_goals_count} linked goal(s) ·{' '}
                    {skill.contributions_count} contribution(s)
                  </p>
                  <div className={styles.headerActions}>
                    <Button variant="secondary" onClick={() => openSkillModal(skill)}>
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={async () => {
                        await deleteSkill(skill.id)
                        setNotice(`Deleted skill "${skill.name}".`)
                        await reload()
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Impact Contributions ({portfolio.contributions.length})</h2>
          {portfolio.contributions.length === 0 ? (
            <EmptyState
              icon="briefcase"
              title="No contributions logged yet"
              description="Record projects shipped, articles published, code reviews, or measurable outcomes."
              action={<Button onClick={() => openContribModal(null)}>Log first contribution</Button>}
            />
          ) : (
            <div className={styles.list}>
              {portfolio.contributions.map((c) => (
                <Card key={c.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <strong>{c.title}</strong>
                        <Badge>{c.category}</Badge>
                        {c.skill_name ? <Badge tone="accent">{c.skill_name}</Badge> : null}
                      </div>
                      <span className={styles.kpiMeta}>
                        {formatDateLabel(c.occurred_on)}
                        {c.goal_title ? ` · Goal: ${c.goal_title}` : ''}
                      </span>
                      {c.description ? <p className={styles.subtitle}>{c.description}</p> : null}
                      {c.impact_summary ? (
                        <p className={styles.subtitle}>
                          <strong>Impact:</strong> {c.impact_summary}
                        </p>
                      ) : null}
                      {c.evidence_url ? (
                        <a
                          href={c.evidence_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.breadcrumbLink}
                        >
                          View evidence →
                        </a>
                      ) : null}
                    </div>
                    <div className={styles.headerActions}>
                      <Button variant="secondary" onClick={() => openContribModal(c)}>
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={async () => {
                          await deleteContribution(c.id)
                          setNotice(`Deleted "${c.title}".`)
                          await reload()
                        }}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        {portfolio.completed_goals.length > 0 ? (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Completed Goals Showcase ({portfolio.completed_goals.length})</h2>
            <div className={styles.cardGrid}>
              {portfolio.completed_goals.map((cg) => (
                <Card key={cg.id}>
                  <Link href={`/goals/${cg.id}`} style={{ fontWeight: 600 }}>
                    {cg.title}
                  </Link>
                  <p className={styles.kpiMeta} style={{ marginTop: '4px' }}>
                    {cg.category} · Completed {formatDateLabel(cg.updated_at.slice(0, 10))}
                  </p>
                  {cg.linked_skills.length > 0 ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                      {cg.linked_skills.map((s) => (
                        <Badge key={s} tone="success">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </Card>
              ))}
            </div>
          </section>
        ) : null}

        {skillModalOpen ? (
          <Modal
            open
            compact
            title={editingSkill ? 'Edit skill' : 'Add skill'}
            onClose={() => setSkillModalOpen(false)}
          >
            <form className={formStyles.form} onSubmit={handleSaveSkill} noValidate>
              <Input
                label="Skill name"
                value={skillName}
                onChange={(e) => setSkillName(e.target.value)}
                required
              />
              <Input
                label="Category"
                value={skillCat}
                onChange={(e) => setSkillCat(e.target.value)}
              />
              <SelectField
                label="Proficiency"
                value={skillProf}
                onChange={(e) => setSkillProf(e.target.value as SkillProficiency)}
              >
                {PROFICIENCIES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </SelectField>
              {activeGoals.length > 0 ? (
                <SelectField
                  label="Link to goal (optional)"
                  value={linkGoalId}
                  onChange={(e) => setLinkGoalId(e.target.value)}
                >
                  <option value="">None</option>
                  {activeGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </SelectField>
              ) : null}
              <div className={formStyles.actions}>
                <Button variant="secondary" onClick={() => setSkillModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={savingSkill}>
                  {editingSkill ? 'Save skill' : 'Create skill'}
                </Button>
              </div>
            </form>
          </Modal>
        ) : null}

        {contribModalOpen ? (
          <Modal
            open
            title={editingContrib ? 'Edit contribution' : 'Log impact contribution'}
            onClose={() => setContribModalOpen(false)}
          >
            <form className={formStyles.form} onSubmit={handleSaveContrib} noValidate>
              <Input
                label="Title"
                value={cTitle}
                onChange={(e) => setCTitle(e.target.value)}
                required
              />
              <div className={formStyles.rowTwo}>
                <Input
                  label="Category"
                  value={cCat}
                  onChange={(e) => setCCat(e.target.value)}
                />
                <Input
                  label="Date"
                  type="date"
                  value={cDate}
                  onChange={(e) => setCDate(e.target.value)}
                />
              </div>
              <TextareaField
                label="Description"
                rows={3}
                value={cDesc}
                onChange={(e) => setCDesc(e.target.value)}
              />
              <Input
                label="Impact summary"
                value={cImpact}
                onChange={(e) => setCImpact(e.target.value)}
              />
              <Input
                label="Evidence URL (https://...)"
                value={cUrl}
                onChange={(e) => setCUrl(e.target.value)}
              />
              <div className={formStyles.rowTwo}>
                <SelectField
                  label="Linked goal (optional)"
                  value={cGoalId}
                  onChange={(e) => setCGoalId(e.target.value)}
                >
                  <option value="">None</option>
                  {activeGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </SelectField>
                <SelectField
                  label="Linked skill (optional)"
                  value={cSkillId}
                  onChange={(e) => setCSkillId(e.target.value)}
                >
                  <option value="">None</option>
                  {portfolio.skills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className={formStyles.actions}>
                <Button variant="secondary" onClick={() => setContribModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={savingContrib}>
                  {editingContrib ? 'Save contribution' : 'Log contribution'}
                </Button>
              </div>
            </form>
          </Modal>
        ) : null}
      </div>
    </WorkspaceShell>
  )
}
