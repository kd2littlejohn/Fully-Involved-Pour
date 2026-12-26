import { bottlePhotoUrl } from '../photoUpload/bottlePhotoUrl'
import { BottleReference } from '../../components/domain/BottleReference'
import { useState, type ReactNode } from 'react'
import type { Bottle, Pour } from '../../data/types'
import { parseDisplayDate } from '../../data/localDate'
import { Modal } from '../../components/ui/Modal'
import { Button } from '../../components/ui/Button'
import { Badge } from '../../components/ui/Badge'
import { ScoreRing } from '../../components/ui/ScoreRing'
import { OverflowMenu } from '../../components/ui/OverflowMenu'
import { PersonAvatar } from '../../components/ui/PersonAvatar'
import { useUserData } from '../../hooks/useUserData'
import { BUY_AGAIN_OPTIONS, FIP_MAX } from '../fip/scoring'
import { fipTier } from '../fip/tiers'
import { resolvePouredWith } from './pourPeople'
import { PourWizard } from './PourWizard'
import { TastingGradient } from './TastingGradient'
import styles from './PourStoryDetail.module.css'
import { NOT_RATED, ratingOf } from '../fip/rating'

const dateFormatter = new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' })

interface PourStoryDetailProps {
  pour: Pour
  bottle: Bottle
  onClose: () => void
}

export function PourStoryDetail({ pour, bottle, onClose }: PourStoryDetailProps) {
  const [editing, setEditing] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const { userDoc, deletePour } = useUserData()

  if (editing) {
    return <PourWizard bottleId={bottle.id} bottleName={bottle.name} existingPour={pour} onClose={onClose} onSaved={onClose} />
  }

  async function handleDelete() {
    setDeleting(true)
    await deletePour(pour.id)
    setDeleting(false)
    onClose()
  }

  const storyPhoto = pour.memoryPhoto?.url || pour.photoUrl
  const personal = bottlePhotoUrl(bottle)
  const rating = ratingOf(pour)
  const tier = rating === undefined ? undefined : fipTier(rating)
  const buyAgainLabel = BUY_AGAIN_OPTIONS.find((o) => o.value === pour.buyAgain)?.label
  const tastingTags = Array.from(new Set([...pour.fip.noseAromas, ...pour.fip.palateFlavors]))

  const pouredWith = resolvePouredWith(pour, userDoc.people)

  const servingLine = [pour.glass, pour.mood, typeof pour.ounces === 'number' ? `${pour.ounces} oz` : undefined].filter(Boolean).join(' · ')
  const settingLine = [pour.location, pour.occasion, pour.weather].filter(Boolean).join(' · ')

  // Quick Pour's optional note stands in as the summary until AXE writes one.
  const aiSummary = pour.aiSummary?.text
  const ownNotes = pour.notes?.trim()
  const summary = aiSummary || ownNotes

  const scores = [
    { label: 'Nose', value: pour.fip.nose, max: FIP_MAX.nose },
    { label: 'Palate', value: pour.fip.palate, max: FIP_MAX.palate },
    { label: 'Finish', value: pour.fip.finish, max: FIP_MAX.finish },
    { label: 'Complexity & Balance', value: pour.fip.complexity, max: FIP_MAX.complexity },
    { label: `Value / Buy Again${buyAgainLabel ? ` (${buyAgainLabel})` : ''}`, value: pour.fip.value, max: FIP_MAX.value },
    // Unrated, only a Buy Again answer says anything; the zeros don't.
  ].filter((_, i) => rating !== undefined || (i === 4 && pour.buyAgain))

  const senses = [
    { label: 'Nose', tags: pour.fip.noseAromas, notes: pour.fip.noseNotes },
    { label: 'Palate', tags: pour.fip.palateFlavors, notes: pour.fip.palateNotes },
    { label: 'Finish', tags: pour.fip.finishTags ?? [], notes: pour.fip.finishNotes },
  ].filter((sense) => sense.tags.length > 0 || sense.notes)

  // In order: identity and score, breakdown, summary, Nose/Palate/Finish,
  // how it was served; then the pour's extras, each only when filled in.
  return (
    <Modal
      title={bottle.name}
      labelledBy="pour-detail-title"
      onClose={onClose}
      actions={
        <OverflowMenu
          label="Pour actions"
          items={[
            { label: 'Edit', onClick: () => setEditing(true) },
            { label: 'Delete', tone: 'danger', onClick: () => setConfirmingDelete(true) },
          ]}
        />
      }
    >
      <div className={styles.header}>
        <ScoreRing score={rating} />
        <div className={styles.headerText}>
          <h2 id="pour-detail-title" className={styles.bottleName}>
            {bottle.name}
          </h2>
          <div className={styles.tierLabel}>{tier?.label ?? NOT_RATED}</div>
          <div className={styles.date}>{dateFormatter.format(parseDisplayDate(pour.date))}</div>
        </div>
      </div>

      {confirmingDelete ? (
        <div className={styles.confirm}>
          <span className={styles.confirmText}>Delete this Pour Story?</span>
          <Button variant="ghost" onClick={() => setConfirmingDelete(false)} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="secondary" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Deleting…' : 'Confirm Delete'}
          </Button>
        </div>
      ) : null}

      {scores.length > 0 ? (
      <dl className={`${styles.section} ${styles.scores}`} aria-label="Score breakdown">
        {scores.map((row) => (
          <div className={styles.scoreRow} key={row.label}>
            <dt className={styles.scoreLabel}>{row.label}</dt>
            <dd className={styles.scoreValue}>
              {row.value.toFixed(1)} <span className={styles.scoreMax}>/ {row.max}</span>
            </dd>
            <span className={styles.scoreTrack} aria-hidden="true">
              <span className={styles.scoreFill} style={{ width: `${Math.max(0, Math.min(100, (row.value / row.max) * 100))}%` }} />
            </span>
          </div>
        ))}
      </dl>
      ) : null}

      {summary ? (
        <div className={styles.section}>
          <p className={styles.summary}>{summary}</p>
          {aiSummary ? <p className={styles.aiSummaryCaption}>FIP summarized this from your tasting notes.</p> : null}
        </div>
      ) : null}

      {senses.length > 0 ? (
        <div className={`${styles.section} ${styles.senses}`}>
          <TastingGradient tags={tastingTags} />
          {senses.map((sense) => (
            <div key={sense.label}>
              <h3 className={styles.heading}>{sense.label}</h3>
              {sense.tags.length > 0 ? (
                <div className={styles.chips}>
                  {sense.tags.map((tag) => (
                    <Badge key={tag} tone="brass">
                      {tag}
                    </Badge>
                  ))}
                </div>
              ) : null}
              {sense.notes ? <p className={styles.notes}>{sense.notes}</p> : null}
            </div>
          ))}
        </div>
      ) : null}

      {servingLine ? <p className={`${styles.section} ${styles.serving}`}>{servingLine}</p> : null}

      {storyPhoto || personal ? (
        <div className={styles.section}>
          <img className={styles.memoryPhoto} src={storyPhoto || personal} alt="" style={storyPhoto ? undefined : { objectFit: 'contain' }} />
        </div>
      ) : <BottleReference bottle={bottle} className={styles.memoryPhoto} showSource />}

      {pouredWith.length > 0 ? (
        <Extra title="Poured With">
          <div className={styles.peopleRow}>
            {pouredWith.map((ref, index) => {
              const person = ref.personId ? userDoc.people.find((p) => p.id === ref.personId) : undefined
              return (
                <div className={styles.personChip} key={`${ref.personId ?? ref.name}-${index}`}>
                  <PersonAvatar name={ref.name} photoUrl={person?.photoUrl} size={40} />
                  <span className={styles.personName}>{ref.name}</span>
                </div>
              )
            })}
          </div>
        </Extra>
      ) : null}

      {settingLine ? (
        <Extra title="Setting">
          <p className={styles.notes}>{settingLine}</p>
        </Extra>
      ) : null}

      {pour.fip.complexityNotes ? (
        <Extra title="Complexity & Balance">
          <p className={styles.notes}>{pour.fip.complexityNotes}</p>
        </Extra>
      ) : null}

      {aiSummary && ownNotes ? (
        <Extra title="Your Notes">
          <p className={styles.notes}>{ownNotes}</p>
        </Extra>
      ) : null}

      {pour.memory ? (
        <Extra title="The Memory">
          <p className={styles.memory}>{pour.memory}</p>
        </Extra>
      ) : null}
    </Modal>
  )
}

function Extra({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={styles.section}>
      <h3 className={styles.heading}>{title}</h3>
      {children}
    </div>
  )
}
